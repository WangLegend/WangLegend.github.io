import React from 'react';
import katex from 'katex';
const h = React.createElement;
const render = nodes => nodes.map((node, index) => h(Node, {node, key: node.id || index}));
function Node({node: n}) {
  switch (n.type) {
    case 'text': return n.value;
    case 'paragraph': return h('p', null, render(n.children));
    case 'heading': return h(`h${n.depth}`, {id: n.slug}, render(n.children));
    case 'strong': return h('strong', null, render(n.children));
    case 'emphasis': return h('em', null, render(n.children));
    case 'delete': return h('del', null, render(n.children));
    case 'inlineCode': return h('code', null, n.value);
    case 'footnoteReference': return h('sup', null, h('a', {id:n.referenceId, href:`#${n.target}`, role:'doc-noteref', 'aria-label':`脚注 ${n.number}`}, n.number));
    case 'footnotes': return h('section', {role:'doc-endnotes', 'aria-label':'脚注'}, h('ol', null, render(n.items)));
    case 'footnoteDefinition': return h('li', {id:n.target}, render(n.children), n.references.map((id,index) => h('a', {key:id,href:`#${id}`,role:'doc-backlink','aria-label':`返回脚注 ${n.number} 的引用 ${index + 1}`}, `↩${index ? index + 1 : ''}`)));
    case 'code': return h('pre', null, h('code', {'data-language': n.lang}, n.value));
    case 'literalBlock': return h('pre', {className: 'literal'}, n.value);
    case 'mermaid': return h('figure', null, h('figcaption', null, 'Mermaid 源码'), h('pre', null, n.source));
    case 'math': return h(n.display ? 'div' : 'span', {className: n.display ? 'formula' : undefined,
      dangerouslySetInnerHTML: {__html: katex.renderToString(n.tex, {displayMode: n.display, throwOnError: false, trust: false, strict: 'warn'})}});
    case 'callout': return h('aside', {className: `callout callout--${n.variant}`}, n.title.length ? h('p', {className: 'callout-title'}, render(n.title)) : null, render(n.children));
    case 'details': return h('details', {open: n.open}, h('summary', null, render(n.summary)), render(n.children));
    case 'blockquote': return h('blockquote', null, render(n.children));
    case 'list': return h(n.ordered ? 'ol' : 'ul', n.ordered ? {start: n.start} : null, render(n.items));
    case 'listItem': return h('li', null, n.checked !== null ? h('input', {type: 'checkbox', checked: n.checked, readOnly: true, disabled: true}) : null, render(n.children));
    case 'table': return h('div', {className: 'table-scroll'}, h('table', null,
      h('thead', null, h('tr', null, n.header.map((cell, i) => h('th', {key: i, style: {textAlign: n.align[i] || undefined}}, render(cell))))),
      h('tbody', null, n.rows.map((row, i) => h('tr', {key: i}, row.map((cell, j) => h('td', {key: j, style: {textAlign: n.align[j] || undefined}}, render(cell))))))));
    case 'link': return h('a', {href: n.url, title: n.title}, render(n.children));
    case 'image': return h('img', {src: n.url, alt: n.alt, title: n.title, loading: 'lazy'});
    case 'break': return h('br');
    case 'thematicBreak': return h('hr');
    default: throw new Error(`Unsupported SiteIR node: ${n.type}`);
  }
}
export function ArticleBody({blocks}) { return h(React.Fragment, null, render(blocks)); }
