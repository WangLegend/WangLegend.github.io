import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkMath from 'remark-math';
import {parseDocument} from 'yaml';
import {publicMetadataSchema, validateSchema} from './schema.mjs';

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
  const empty = (code, message) => ({schemaVersion: '1.0.0', documentId, valid: false, frontmatter: {title:'',description:'',layout:'article',tags:[],lang:'zh',status:'draft'}, blocks: [], footnotes: [], dependencies: [], diagnostics: [{severity: 'error', code, message, file}]});
  if (typeof input !== 'string' || Buffer.byteLength(input) > 1024 * 1024) return empty('E_RESOURCE_LIMIT', '手稿必须为不超过 1 MiB 的 UTF-8 文本');
  const source = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let tree;
  try { tree = processor.parse(source); } catch { return empty('E_RESOURCE_LIMIT', '手稿语法超出解析限制'); }
  let nodeCount = 0;
  function bounded(node, depth = 0) {
    return ++nodeCount <= 20000 && depth <= 64 && (typeof node.value!=='string'||node.value.length<=65536) && (!node.children || node.children.every(child => bounded(child, depth + 1)));
  }
  if (!bounded(tree)) return empty('E_RESOURCE_LIMIT', '手稿最多 20000 个节点及 64 层嵌套');
  const diagnostics = [];
  const diagnostic = (code, message, node) => diagnostics.push({severity: code.startsWith('W_') ? 'warning' : 'error', code, message, file, ...(node?.position ? {position: node.position} : {})});
  let frontmatter = {title: '', description: '', layout: 'article', tags: [], lang: 'zh', status: 'draft'};
  let variables = {};
  if (source.startsWith('---\n') && tree.children[0]?.type !== 'yaml') diagnostic('E_FRONTMATTER_UNCLOSED', '头部需要独占行的 --- 关闭符');
  if (tree.children[0]?.type === 'yaml') {
    const node = tree.children.shift();
    try {
      const doc = parseDocument(node.value, {uniqueKeys: true});
      if (doc.errors.length) throw new Error(doc.errors.map(e => e.message).join('; '));
      const value = doc.toJS({maxAliasCount: 32});
      if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('头部必须是对象');
      for (const key of Object.keys(publicMetadataSchema.properties)) if (Object.hasOwn(value, key)) frontmatter[key] = value[key];
      if (!Object.hasOwn(value, 'description') && Object.hasOwn(value, 'summary')) frontmatter.description = value.summary;
      variables = value.vars ?? {};
      const seen = new Set();
      function safeVariables(item, depth = 0) {
        if (depth > 16) return false;
        if (item === null || ['string','boolean'].includes(typeof item)) return true;
        if (typeof item === 'number') return Number.isFinite(item);
        if (!item || typeof item !== 'object' || seen.has(item)) return false;
        seen.add(item);
        const valid = Object.values(item).every(child => safeVariables(child, depth + 1));
        seen.delete(item); return valid;
      }
      if (validateSchema(frontmatter, publicMetadataSchema).length || !variables || typeof variables !== 'object' || Array.isArray(variables) || !safeVariables(variables)
        || (frontmatter.status === 'published' && (typeof frontmatter.title !== 'string' || !frontmatter.title.trim()))) {
        diagnostic('E_FRONTMATTER_SCHEMA', '公开头部字段类型或枚举无效；published 文章必须有标题；vars 必须是有限 JSON 值对象', node);
        // Invalid structured values are never serialized into the public result.
        frontmatter = {title: '', description: '', layout: 'article', tags: [], lang: 'zh', status: 'draft'};
        variables = {};
      }
    } catch { diagnostic('E_FRONTMATTER_VALUE', '头部不是有效的唯一键 YAML/JSON 对象', node); }
  }
  const env = {page: frontmatter, vars: variables};
  let expandedBytes=0;
  const lookup = (raw, node) => {
    const path = raw.slice(2, -2).trim();
    let value = env;
    if (!/^(page|vars)(\.[A-Za-z_][\w-]*)+$/.test(path)) value = undefined;
    else for (const key of path.split('.')) value = value && Object.hasOwn(value, key) && !['__proto__','constructor','prototype'].includes(key) ? value[key] : undefined;
    if (!['string', 'boolean', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) {
      diagnostic('E_BINDING_MISSING', `无法解析标量变量 ${path}`, node); return raw;
    }
    const output=String(value);expandedBytes+=Buffer.byteLength(output);
    if(expandedBytes>1024*1024){diagnostic('E_RESOURCE_LIMIT','变量展开总量超过 1 MiB',node);return raw;}
    return output;
  };
  const slugs = new Map();
  // Check fences independently: the tolerant Markdown parser accepts orphan
  // closers and silently collapses duplicate directive attributes.
  const ignored = [];
  function excluded(node) {
    if (['code','yaml','math','html'].includes(node.type)) ignored.push([node.position.start.line, node.position.end.line]);
    else node.children?.forEach(excluded);
  }
  excluded(tree);
  const fences = [];
  source.split('\n').forEach((line, i) => {
    if (ignored.some(([start,end]) => i + 1 >= start && i + 1 <= end)) return;
    const match = line.match(/^\s*(:{3,})(.*)$/);
    if (!match) return;
    if (!match[2].trim()) {
      if (fences.pop() !== match[1]) diagnostic('E_DIRECTIVE_FENCE', '孤立或长度不匹配的指令关闭符');
    } else {
      fences.push(match[1]);
      const attrs = match[2].match(/\{([^}]*)\}\s*$/)?.[1] || '';
      const keys = [...attrs.matchAll(/(?:^|\s)([\w-]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s]+))?(?=\s|$)/g)].map(m => m[1]);
      if (new Set(keys).size !== keys.length) diagnostic('E_DIRECTIVE_ATTRIBUTES', '指令属性不允许重复');
    }
  });
  // Unclosed supported containers retain their existing literal-recovery diagnostic.
  const definitions = new Map();
  function collect(node) {
    if (node.type === 'footnoteDefinition') {
      if (definitions.has(node.identifier)) diagnostic('E_FOOTNOTE_DUPLICATE', '脚注定义重复', node);
      else definitions.set(node.identifier, node);
    }
    node.children?.forEach(collect);
  }
  collect(tree);
  const notes = new Map();
  const notePrefix = `fn-${encodeURIComponent(documentId).replaceAll('%','_')}-`;
  const raw = node => source.slice(node.position.start.offset, node.position.end.offset);
  const literal = (node, code, message) => {
    diagnostic(code, message, node); return {type: 'literalBlock', value: raw(node), reason: code};
  };
  const children = node => (node.children || []).map(lower).filter(Boolean);
  const text = nodes => nodes.map(n => n.value ?? text(n.children || [])).join('');
  function lower(node) {
    switch (node.type) {
      case 'text': case 'inlineCode': return {type: node.type, value: node.value};
      case 'binding': return {type: 'text', value: lookup(node.value, node)};
      case 'footnoteDefinition': return null;
      case 'footnoteReference': {
        if (!definitions.has(node.identifier)) return literal(node, 'E_FOOTNOTE_MISSING', '脚注没有对应定义');
        if (!notes.has(node.identifier)) notes.set(node.identifier, {number: notes.size + 1, references: []});
        const note = notes.get(node.identifier);
        const referenceId = `${notePrefix}${note.number}-ref-${note.references.length + 1}`;
        note.references.push(referenceId);
        return {type: 'footnoteReference', number: note.number, target: `${notePrefix}${note.number}`, referenceId};
      }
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
        const url = node.url.replace(/\{\{[^{}]*\}\}/g, binding => lookup(binding, node));
        if (/[{}]/.test(url) || !safeUrl(url, node.type === 'image')) { diagnostic('E_URL_UNSAFE', '链接地址不安全', node); return {type: 'text', value: raw(node)}; }
        return {type: node.type, url, ...(node.title ? {title: node.title} : {}), ...(node.type === 'image' ? {alt: node.alt ?? ''} : {children: children(node)})};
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
        const body = node.children.filter(n => n !== label).map(lower).filter(Boolean);
        return node.name === 'details' ? {type: 'details', summary: title, open: attrs.open === 'true', children: body} : {type: 'callout', variant: node.name, title, children: body};
      }
      default: return literal(node, 'E_NODE_UNSUPPORTED', `暂不支持节点 ${node.type}`);
    }
  }
  const blocks = tree.children.map(lower).filter(Boolean);
  const footnotes = [];
  for (const [identifier, note] of notes) footnotes.push({type: 'footnoteDefinition', number: note.number, target: `${notePrefix}${note.number}`, references: note.references, children: children(definitions.get(identifier))});
  if (footnotes.length) blocks.push({type: 'footnotes', items: footnotes});
  function identify(value, path) {
    if (!value || typeof value !== 'object') return;
    if (value.type) value.id = `${documentId}:${path}`;
    for (const [key, item] of Object.entries(value)) if (item && typeof item === 'object') identify(item, `${path}.${key}`);
  }
  blocks.forEach((block, index) => identify(block, `b${index}`));
  return {schemaVersion: '1.0.0', documentId, valid: !diagnostics.some(d => d.severity === 'error'), frontmatter, blocks, footnotes, dependencies: [], diagnostics};
}
