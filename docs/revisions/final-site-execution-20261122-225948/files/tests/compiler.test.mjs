import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compile} from '../compiler/index.mjs';

const options = {documentId: 'posts/one-manuscript', file: 'content/posts/one-manuscript.md'};
const compileText = source => compile(source, options);
const flatten = value => JSON.stringify(value);

test('empty manuscript produces valid empty IR', () => {
  const ir = compileText('');
  assert.equal(ir.schemaVersion, '1.0.0');
  assert.equal(ir.valid, true);
  assert.deepEqual(ir.blocks, []);
  assert.deepEqual(ir.diagnostics, []);
});
test('YAML metadata and variables resolve on the AST', () => {
  const ir = compileText('---\ntitle: 示例\nvars:\n  author: 陆循\n---\n# {{page.title}}\n\n作者：{{vars.author}}');
  assert.equal(ir.frontmatter.title, '示例');
  assert.equal(ir.blocks[0].children[0].value, '示例');
  assert.match(flatten(ir.blocks[1]), /陆循/);
  assert.equal(ir.valid, true);
});
test('legacy JSON frontmatter is accepted', () => {
  const ir = compileText('---\n{"title":"旧文","summary":"摘要"}\n---\n正文');
  assert.equal(ir.frontmatter.description, '摘要');
  assert.equal(ir.valid, true);
});
test('missing variable remains visible and emits an error', () => {
  const ir = compileText('作者 {{vars.missing}}');
  assert.equal(ir.valid, false);
  assert.equal(ir.diagnostics[0].code, 'E_BINDING_MISSING');
  assert.match(flatten(ir.blocks), /\{\{vars.missing\}\}/);
});
test('inserted Markdown is plain text and never parsed again', () => {
  const ir = compileText('---\nvars:\n  value: "**粗体** {{vars.other}}"\n---\n{{vars.value}}');
  assert.equal(ir.blocks[0].children[0].type, 'text');
  assert.equal(ir.blocks[0].children[0].value, '**粗体** {{vars.other}}');
  assert.equal(ir.valid, true);
});
test('escaped bindings and code remain literal', () => {
  const ir = compileText('\\{{vars.missing}} `{{vars.missing}}`\n\n```text\n{{vars.missing}}\n```');
  assert.equal(ir.valid, true);
  assert.match(flatten(ir.blocks), /vars.missing/);
});
test('nested callout inside details has typed children', () => {
  const ir = compileText('::::details[展开]{open="false"}\n:::tip[建议]\n先写一篇。\n:::\n::::');
  assert.equal(ir.valid, true);
  assert.equal(ir.blocks[0].type, 'details');
  assert.equal(ir.blocks[0].open, false);
  assert.equal(ir.blocks[0].children[0].type, 'callout');
  assert.equal(ir.blocks[0].children[0].variant, 'tip');
});
test('unclosed custom block is a literal recovery with an error', () => {
  const ir = compileText(':::note[提示]\n未闭合');
  assert.equal(ir.valid, false);
  assert.equal(ir.blocks[0].type, 'literalBlock');
  assert.equal(ir.diagnostics[0].code, 'E_DIRECTIVE_UNCLOSED');
});
test('unknown directive cannot silently execute its contents', () => {
  const ir = compileText(':::unknown\n{{vars.missing}}\n:::');
  assert.equal(ir.blocks[0].type, 'literalBlock');
  assert.deepEqual(ir.diagnostics.map(x => x.code), ['E_DIRECTIVE_UNKNOWN']);
});
test('inline math, display math, and Mermaid remain semantic nodes', () => {
  const ir = compileText('$x^2$\n\n$$\ny=x^2\n$$\n\n```mermaid\nflowchart LR\n A-->B\n```');
  assert.equal(ir.blocks[0].children[0].type, 'math');
  assert.equal(ir.blocks[0].children[0].display, false);
  assert.equal(ir.blocks[1].display, true);
  assert.equal(ir.blocks[2].type, 'mermaid');
  assert.equal(ir.valid, true);
});
test('invalid YAML duplicate keys is diagnosed', () => {
  const ir = compileText('---\ntitle: A\ntitle: B\n---\n正文');
  assert.equal(ir.valid, false);
  assert.equal(ir.diagnostics[0].code, 'E_FRONTMATTER_VALUE');
});
test('metadata consumed by the renderer is validated before publication', () => {
  for (const yaml of ['tags: wrong', 'title: [wrong]', 'vars: wrong', 'status: typo', 'date: [wrong]']) {
    const ir = compileText(`---\n${yaml}\n---\n正文`);
    assert.equal(ir.valid, false, yaml);
    assert.ok(ir.diagnostics.some(d => d.code === 'E_FRONTMATTER_SCHEMA'));
  }
});
test('unclosed display math is diagnosed rather than published silently', () => {
  const ir = compileText('$$\nx^2');
  assert.equal(ir.valid, false);
  assert.equal(ir.diagnostics[0].code, 'E_MATH_UNCLOSED');
});
test('raw HTML and unsafe links never become executable HTML', () => {
  const ir = compileText('<script>alert(1)</script>\n\n[链接](javascript:alert)');
  assert.equal(ir.blocks[0].type, 'literalBlock');
  assert.equal(ir.valid, false);
  assert.ok(ir.diagnostics.some(x => x.code === 'E_URL_UNSAFE'));
  assert.ok(!flatten(ir.blocks).includes('"type":"html"'));
});
test('CRLF and LF inputs produce identical canonical positions and IDs', () => {
  const source = '# 标题\n\n正文。\n';
  assert.deepEqual(compileText(source), compileText('\uFEFF' + source.replaceAll('\n', '\r\n')));
});
test('the actual demonstration post compiles with all example structures', async () => {
  const source = await readFile(new URL('../content/posts/one-manuscript.md', import.meta.url), 'utf8');
  const ir = compileText(source);
  assert.equal(ir.valid, true, flatten(ir.diagnostics));
  assert.equal(ir.frontmatter.title, '一篇手稿，如何成为网站里的文章');
  assert.match(flatten(ir.blocks), /陆循/);
  for (const type of ['heading', 'paragraph', 'callout', 'details', 'code', 'math', 'table']) {
    assert.match(flatten(ir.blocks), new RegExp(`"type":"${type}"`));
  }
  assert.ok(!flatten(ir.blocks).includes('"type":"binding"'));
});
