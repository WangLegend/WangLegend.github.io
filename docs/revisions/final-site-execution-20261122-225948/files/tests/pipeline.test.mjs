import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {compile} from '../compiler/index.mjs';

test('content build publishes JSON and preserves previous output on author errors', async () => {
  const {buildContent} = await import('../scripts/build-content.mjs');
  const root = await mkdtemp(join(tmpdir(), 'site-content-'));
  await mkdir(join(root, 'content/posts'), {recursive: true});
  await writeFile(join(root, 'content/posts/example.md'), '---\ntitle: Example\nstatus: published\n---\nHello');
  const result = await buildContent(root);
  assert.equal(result.length, 1);
  const output = join(root, 'src/generated/content.json');
  const good = await readFile(output, 'utf8');
  await writeFile(join(root, 'content/posts/broken.md'), '{{vars.missing}}');
  await assert.rejects(buildContent(root), /E_BINDING_MISSING/);
  assert.equal(await readFile(output, 'utf8'), good);
});

test('React renders the actual post from IR including native details and KaTeX', async () => {
  const {ArticleBody} = await import('../src/components/ArticleBody.mjs');
  const md = await readFile(new URL('../content/posts/one-manuscript.md', import.meta.url), 'utf8');
  const ir = compile(md, {documentId: 'posts/one-manuscript'});
  const html = renderToStaticMarkup(React.createElement(ArticleBody, {blocks: ir.blocks}));
  for (const pattern of [/陆循/, /<details>/, /<summary>/, /class="katex/, /<table>/, /callout--tip/]) assert.match(html, pattern);
  assert.ok(!html.includes('<details open'));
  assert.match(renderToStaticMarkup(React.createElement(ArticleBody, {blocks: compile('<script>alert(1)</script>').blocks})), /&lt;script&gt;/);
});

test('the actual post IR matches the reviewed JSON snapshot', async () => {
  const md = await readFile(new URL('../content/posts/one-manuscript.md', import.meta.url), 'utf8');
  const expected = JSON.parse(await readFile(new URL('./fixtures/one-manuscript.json', import.meta.url), 'utf8'));
  assert.deepEqual(compile(md, {documentId: 'posts/one-manuscript', file: 'content/posts/one-manuscript.md'}), expected);
});
