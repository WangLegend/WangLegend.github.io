import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {compile} from '../compiler/index.mjs';
import {ArticleBody} from '../src/components/ArticleBody.mjs';
import {validateSchema, siteIRSchema} from '../compiler/schema.mjs';

const meta = data => `---\n${JSON.stringify(data)}\n---\n`;
test('all active world manuscripts compile and retired guides stay outside active sources', async () => {
  const root = new URL('../worlds-site/content/', import.meta.url);
  const files = (await readdir(root, {recursive: true})).filter(p => p.endsWith('.md'));
  const normalized=files.map(file=>file.replaceAll('\\','/'));
  for(const world of ['spring','summer','autumn','winter'])for(const name of ['site-guide.md','site-guide-en.md'])assert.ok(!normalized.includes(`${world}/${name}`));
  assert.ok(normalized.includes("autumn/tailscale-deskflow-global-proxy.md"));
  for (const file of files) {
    const source = await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8');
    const ir = compile(source, {documentId: file});
    assert.equal(ir.valid, true, `${file}: ${JSON.stringify(ir.diagnostics)}`);
    const html = renderToStaticMarkup(React.createElement(ArticleBody, {blocks: ir.blocks}));
    if (source.includes('[^local]')) {
      assert.match(html, /role="doc-noteref"/);
      assert.match(html, /role="doc-endnotes"/);
      assert.match(html, /role="doc-backlink"/);
    }
  }
});
test('only public metadata leaves compiler and page bindings cannot see unknown fields', () => {
  const ir = compile(meta({title: 'Public', account: 'secret-account', password: 'secret-password', vars: {unused: 'secret-var'}}) + 'Body');
  assert.equal(ir.valid, true);
  assert.doesNotMatch(JSON.stringify(ir), /secret-|"vars"|"account"|"password"/);
  assert.equal(compile(meta({account: 'secret-account'}) + '{{page.account}}').valid, false);
});
test('URLs resolve bindings before checking schemes', () => {
  const ir = compile(meta({vars: {url: 'https://example.com/a', bad: 'javascript:alert(1)'}}) + '[safe]({{vars.url}})\n\n[bad]({{vars.bad}})');
  assert.equal(ir.blocks[0].children[0].url, 'https://example.com/a');
  assert.equal(ir.valid, false);
  assert.ok(ir.diagnostics.some(d => d.code === 'E_URL_UNSAFE'));
});
test('malformed frontmatter and directive fences cannot silently publish', () => {
  for (const source of ['---\ntitle: broken\nbody', ':::','::::',':::note\nx\n::::', ':::details[Title]{open="true" open="false"}\nx\n:::']) {
    assert.equal(compile(source).valid, false, source);
  }
});
test('public metadata rejects bad types, nonfinite values, and empty published titles', () => {
  for (const data of [{title:'',status:'published'}, {layout:[]}, {lang:[]}, {world:{}}, {kind:[]}, {category:[]}, {tags:['ok',2]}, {vars:{bad: Infinity}}]) {
    // YAML is used for Infinity, because JSON would silently replace it with null.
    const source = data.vars ? '---\nvars: {bad: .inf}\n---\nBody' : meta(data) + 'Body';
    assert.equal(compile(source).valid, false, JSON.stringify(data));
  }
});
test('every semantic node including table cells has a unique stable id', () => {
  const ir = compile('| A | B |\n| - | - |\n| **one** | two |');
  const ids = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (value.type) { assert.equal(typeof value.id, 'string', JSON.stringify(value)); ids.push(value.id); }
    for (const child of Object.values(value)) if (child && typeof child === 'object') visit(child);
  };
  visit(ir.blocks);
  assert.equal(ids.length, new Set(ids).size);
});
test('source size and nesting are bounded without throwing', () => {
  assert.equal(compile('x'.repeat(1024 * 1024 + 1)).valid, false);
  assert.equal(compile('> '.repeat(100) + 'deep').valid, false);
});
test('duplicate bare directive attributes cannot be overwritten by a valid value', () => {
  assert.equal(compile(':::details[Title]{open open="true"}\nx\n:::').valid, false);
});
test('variable expansion has a cumulative public-output budget', () => {
  const source = meta({vars:{long:'x'.repeat(60000)}}) + '{{vars.long}}\n\n'.repeat(100);
  const ir = compile(source);
  assert.equal(ir.valid, false);
  assert.ok(JSON.stringify(ir).length < 3 * 1024 * 1024);
});
test('schema validates compiler output and rejects injected public fields or node shapes', () => {
  assert.equal(siteIRSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  const ir = compile('Text');
  assert.deepEqual(validateSchema(ir), []);
  ir.frontmatter.password = 'private';
  assert.ok(validateSchema(ir).length);
  delete ir.frontmatter.password;
  ir.blocks[0].children[0].value = Infinity;
  assert.ok(validateSchema(ir).length);
  const huge = compile('x'.repeat(1024 * 1024 + 1));
  assert.deepEqual(validateSchema(huge), []);
});
test('repeated footnote references render unique anchors and all return links', () => {
  const ir = compile('A[^one] and B[^one].\n\n[^one]: Definition');
  assert.equal(ir.valid, true);
  assert.deepEqual(validateSchema(ir), []);
  const html = renderToStaticMarkup(React.createElement(ArticleBody,{blocks:ir.blocks}));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal([...html.matchAll(/role="doc-backlink"/g)].length, 2);
  for (const target of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target[1]));
});
