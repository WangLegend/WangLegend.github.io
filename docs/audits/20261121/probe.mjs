// Read-only source audit; generated fixtures stay in the OS temporary directory.
import {readFile, readdir, writeFile, mkdir, mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {compile} from '../../../compiler/index.mjs';
import {buildContent} from '../../../scripts/build-content.mjs';

const observations = [];
for (const [name, source] of [
  ['published-empty-title', '---\nstatus: published\n---\nbody'],
  ['unknown-frontmatter-field', '---\ntitle: Demo\nprivateNote: AUDIT_SENTINEL\n---\nbody'],
  ['nonfinite-yaml-value', '---\nvars:\n  score: .nan\n---\nbody'],
  ['orphan-directive-close', ':::'],
  ['duplicate-directive-attribute', ':::details[Test]{open="true" open="false"}\nBody\n:::'],
  ['unclosed-frontmatter', '---\ntitle: Unclosed\nbody'],
  ['bound-link-url', '---\nvars:\n  path: /about\n---\n[go]({{vars.path}})'],
]) {
  const ir = compile(source, {documentId: 'audit/' + name});
  observations.push({name, valid: ir.valid, diagnostics: ir.diagnostics.map(d => d.code), frontmatterKeys: Object.keys(ir.frontmatter), blocks: ir.blocks, ...(name === 'nonfinite-yaml-value' ? {finiteBeforeSerialization: Number.isFinite(ir.frontmatter.vars.score), serializedScore: JSON.parse(JSON.stringify(ir)).frontmatter.vars.score} : {})});
}
const table = compile('| A | B |\n|---|---|\n| X | Y |');
const missingIds = [];
function inspect(value, path = 'blocks') {
  if (!value || typeof value !== 'object') return;
  if (value.type && !value.id) missingIds.push({path, type: value.type});
  for (const [key, child] of Object.entries(value)) inspect(child, path + '.' + key);
}
inspect(table.blocks);
observations.push({name: 'table-node-identifiers', missingIds});
const tempRoot = await mkdtemp(join(tmpdir(), 'luxun-audit-'));
await mkdir(join(tempRoot, 'content/posts'), {recursive: true});
await writeFile(join(tempRoot, 'content/posts/draft.md'), '---\ntitle: Draft\nstatus: draft\n---\nAUDIT_DRAFT_SENTINEL');
await buildContent(tempRoot);
const bundle = JSON.parse(await readFile(join(tempRoot, 'src/generated/content.json'), 'utf8'));
observations.push({name: 'draft-in-generated-bundle', count: bundle.length, statuses: bundle.map(doc => doc.frontmatter.status), publicEndpointSource: await readFile('src/pages/content.json.ts', 'utf8')});

const prototype = 'C:/Users/Wang/Documents/Codex/2026-11-20/new-chat/outputs/luxun-site';
const compatibility = [];
for (const world of ['spring','summer','autumn','winter']) {
  for (const file of (await readdir(join(prototype, 'content', world))).filter(name => name.endsWith('.md'))) {
    const source = await readFile(join(prototype, 'content', world, file), 'utf8');
    const documentId = `${world}/${file.slice(0,-3)}`;
    const ir = compile(source, {documentId});
    compatibility.push({documentId, valid: ir.valid, diagnosticCodes: ir.diagnostics.map(d => d.code), routeGeneratedByCurrentPostsPage: documentId.startsWith('posts/')});
  }
}
const files = ['compiler/index.mjs','scripts/build-content.mjs','src/components/ArticleBody.mjs','src/pages/content.json.ts','src/pages/index.astro','src/pages/posts/[...slug].astro','package.json','astro.config.mjs'];
const sourceHashes = [];
for (const path of files) sourceHashes.push({path, sha256: createHash('sha256').update(await readFile(path)).digest('hex')});
const report = {runTime: new Date().toISOString(), observations, prototypeCompatibility: compatibility, sourceHashes};
await writeFile(new URL('./probe-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({observations: observations.map(({name,valid,diagnostics,missingIds,count,serializedScore}) => ({name,valid,diagnostics,missingIds,count,serializedScore})), prototypeCompatibility: compatibility}, null, 2));
