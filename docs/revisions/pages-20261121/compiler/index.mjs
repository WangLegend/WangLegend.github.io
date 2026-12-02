import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkMath from 'remark-math';
import {parseDocument} from 'yaml';

// Text syntax lets Markdown handle escapes and code before variable resolution.
function bindings() {
  const data = this.data();
  (data.micromarkExtensions ||= []).push({text: {123: {name: 'binding', tokenize(effects, ok, nok) {
    let size = 0;
    return start;
    function start(code) { effects.enter('binding'); effects.consume(code); return second; }
    function second(code) {
      if (code !== 123) return nok(code);
      effects.consume(code); return body;
    }
    function body(code) {
      if (code === null || code === -4 || code === -5 || ++size > 512) return nok(code);
      if (code === 125) { effects.consume(code); return close; }
      effects.consume(code); return body;
    }
    function close(code) {
      if (code !== 125) return nok(code);
      effects.consume(code); effects.exit('binding'); return ok;
    }
  }}}});
  (data.fromMarkdownExtensions ||= []).push({enter: {binding(token) {
    this.enter({type: 'binding', value: ''}, token);
  }}, exit: {binding(token) {
    this.stack.at(-1).value = this.sliceSerialize(token); this.exit(token);
  }}});
}
const processor = unified().use(remarkParse).use(remarkFrontmatter, ['yaml'])
  .use(remarkGfm).use(remarkDirective).use(remarkMath).use(bindings);
const safeUrl = (url, image = false) => !/[\\\u0000-\u0020\u007f]/u.test(url)
  && !url.startsWith('//') && (!/^[a-z][a-z\d+.-]*:/i.test(url)
    || (image ? /^(https?):/i : /^(https?|mailto):/i).test(url));

export function compile(input, {documentId = 'untitled', file = documentId + '.md'} = {}) {
  const source = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const tree = processor.parse(source);
  const diagnostics = [];
  const diagnostic = (code, message, node) => diagnostics.push({severity: code.startsWith('W_') ? 'warning' : 'error', code, message, file, ...(node?.position ? {position: node.position} : {})});
  let frontmatter = {title: '', description: '', layout: 'article', tags: [], lang: 'zh', status: 'draft', vars: {}};
  if (tree.children[0]?.type === 'yaml') {
    const node = tree.children.shift();
    try {
      const doc = parseDocument(node.value, {uniqueKeys: true});
      if (doc.errors.length) throw new Error(doc.errors.map(e => e.message).join('; '));
      const value = doc.toJS({maxAliasCount: 32});
      if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('头部必须是对象');
      frontmatter = {...frontmatter, ...value, description: value.description ?? value.summary ?? ''};
      if (['title','description'].some(key => typeof frontmatter[key] !== 'string')
        || !Array.isArray(frontmatter.tags) || frontmatter.tags.some(tag => typeof tag !== 'string')
        || !frontmatter.vars || typeof frontmatter.vars !== 'object' || Array.isArray(frontmatter.vars)
        || !['draft','published'].includes(frontmatter.status)
        || ('date' in frontmatter && typeof frontmatter.date !== 'string')) {
        diagnostic('E_FRONTMATTER_SCHEMA', 'title/description/date 应为字符串，tags 为字符串数组，vars 为对象，status 为 draft/published', node);
      }
    } catch (error) { diagnostic('E_FRONTMATTER_VALUE', error.message, node); }
  }
  const env = {page: frontmatter, vars: frontmatter.vars};
  const lookup = (raw, node) => {
    const path = raw.slice(2, -2).trim();
    let value = env;
    if (!/^(page|vars)(\.[A-Za-z_][\w-]*)+$/.test(path)) value = undefined;
    else for (const key of path.split('.')) value = value && Object.hasOwn(value, key) && !['__proto__','constructor','prototype'].includes(key) ? value[key] : undefined;
    if (!['string', 'boolean', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) {
      diagnostic('E_BINDING_MISSING', `无法解析标量变量 ${path}`, node); return raw;
    }
    return String(value);
  };
  const slugs = new Map();
  const raw = node => source.slice(node.position.start.offset, node.position.end.offset);
  const literal = (node, code, message) => {
    diagnostic(code, message, node); return {type: 'literalBlock', value: raw(node), reason: code};
  };
  const children = node => (node.children || []).map(lower);
  const text = nodes => nodes.map(n => n.value ?? text(n.children || [])).join('');
  function lower(node) {
    switch (node.type) {
      case 'text': case 'inlineCode': return {type: node.type, value: node.value};
      case 'binding': return {type: 'text', value: lookup(node.value, node)};
      case 'paragraph': case 'strong': case 'emphasis': case 'delete': case 'blockquote': return {type: node.type, children: children(node)};
      case 'heading': {
        const inline = children(node);
        const base = text(inline).normalize('NFKC').toLowerCase().replace(/\s+/gu, '-').replace(/[^\p{L}\p{N}-]/gu, '') || 'section';
        const count = (slugs.get(base) || 0) + 1; slugs.set(base, count);
        return {type: 'heading', depth: node.depth, slug: base + (count > 1 ? `-${count}` : ''), children: inline};
      }
      case 'break': case 'thematicBreak': return {type: node.type};
      case 'code': return node.lang === 'mermaid' ? {type: 'mermaid', source: node.value, renderer: 'mermaid-v1'} : {type: 'code', lang: node.lang ?? null, meta: node.meta ?? null, value: node.value};
      case 'inlineMath': case 'math': {
        if (node.type === 'math') {
          const lines = raw(node).split('\n');
          if (lines.length < 2 || lines[0].trim() !== '$$' || lines.at(-1).trim() !== '$$') return literal(node, 'E_MATH_UNCLOSED', '显示公式需要独占行的 $$ 开闭符');
        }
        return {type: 'math', display: node.type === 'math', tex: node.value, renderer: 'tex-v1'};
      }
      case 'list': return {type: 'list', ordered: node.ordered, ...(node.ordered ? {start: node.start} : {}), spread: node.spread, items: children(node)};
      case 'listItem': return {type: 'listItem', checked: node.checked ?? null, children: children(node)};
      case 'table': return {type: 'table', align: node.align, header: node.children[0].children.map(children), rows: node.children.slice(1).map(row => row.children.map(children))};
      case 'link': case 'image': {
        if (!safeUrl(node.url, node.type === 'image')) { diagnostic('E_URL_UNSAFE', '链接地址不安全', node); return {type: 'text', value: raw(node)}; }
        return {type: node.type, url: node.url, ...(node.title ? {title: node.title} : {}), ...(node.type === 'image' ? {alt: node.alt ?? ''} : {children: children(node)})};
      }
      case 'html': return literal(node, 'W_HTML_LITERAL', 'HTML 作为原文显示');
      case 'containerDirective': {
        if (!['note','warning','tip','details'].includes(node.name)) return literal(node, 'E_DIRECTIVE_UNKNOWN', `暂不支持指令 ${node.name}`);
        const lines = raw(node).split('\n');
        const opening = lines[0].match(/^\s*(:{3,})/);
        const closing = lines.at(-1).match(/^\s*(:{3,})\s*$/);
        if (!opening || !closing || opening[1] !== closing[1] || lines.length < 2) return literal(node, 'E_DIRECTIVE_UNCLOSED', '指令需要显式且等长的关闭符');
        const attrs = node.attributes || {};
        if (Object.keys(attrs).some(key => node.name !== 'details' || key !== 'open') || ('open' in attrs && !['true','false'].includes(attrs.open))) return literal(node, 'E_DIRECTIVE_ATTRIBUTES', '指令属性无效');
        const label = node.children[0]?.data?.directiveLabel ? node.children[0] : null;
        if (node.name === 'details' && !label) return literal(node, 'E_DIRECTIVE_LABEL', '折叠块需要标题');
        const title = label ? children(label) : [];
        const body = node.children.filter(n => n !== label).map(lower);
        return node.name === 'details' ? {type: 'details', summary: title, open: attrs.open === 'true', children: body} : {type: 'callout', variant: node.name, title, children: body};
      }
      default: return literal(node, 'E_NODE_UNSUPPORTED', `暂不支持节点 ${node.type}`);
    }
  }
  const blocks = tree.children.map(lower);
  function identify(value, path) {
    if (!value || typeof value !== 'object') return;
    if (value.type) value.id = `${documentId}:${path}`;
    for (const [key, item] of Object.entries(value)) if (Array.isArray(item)) item.forEach((child, index) => identify(child, `${path}.${key}${index}`));
  }
  blocks.forEach((block, index) => identify(block, `b${index}`));
  return {schemaVersion: '1.0.0', documentId, valid: !diagnostics.some(d => d.severity === 'error'), frontmatter, blocks, footnotes: [], dependencies: [], diagnostics};
}
