import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {parse} from 'yaml';
import {publicPath} from '../worlds-site/src/static.mjs';

const source = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
test('Pages workflow pins toolchain and gates upload on tests and dist validation', async () => {
  const workflow = parse(await source('.github/workflows/pages.yml'));
  const steps = workflow.jobs.build.steps;
  const setup = steps.find(step => step.uses === 'actions/setup-node@v4');
  assert.equal(String(setup.with['node-version']), '24');
  assert.equal(setup.with.cache, 'pnpm');
  const pkg = JSON.parse(await source('package.json'));
  assert.equal('pnpm@' + steps.find(step => step.uses === 'pnpm/action-setup@v4').with.version, pkg.packageManager);
  assert.ok(steps.some(step => step.uses === 'actions/configure-pages@v5' && step.id === 'pages'));
  const upload = steps.findIndex(step => step.uses === 'actions/upload-pages-artifact@v4');
  for (const run of ['pnpm test', 'pnpm build', 'pnpm run check:dist']) assert.ok(steps.findIndex(step => step.run === run) >= 0 && steps.findIndex(step => step.run === run) < upload);
  assert.ok(workflow.jobs.deploy.steps.some(step => step.uses === 'actions/deploy-pages@v4'));
  assert.equal(workflow.jobs.deploy.needs, 'build');
  assert.match(await source('scripts/build-site.mjs'), /writeFile\(resolve\(stage,'\.nojekyll'\)/);
});

test('Pages environment derives project, user-site and custom-domain paths', async t => {
  const workflow = parse(await source('.github/workflows/pages.yml'));
  const step = workflow.jobs.build.steps.find(step => step.name === 'Derive safe Pages origin and base');
  const script = step.run.split("<<'NODE'\n")[1].replace(/\nNODE\s*$/, '');
  const root = await mkdtemp(join(tmpdir(), 'pages-env-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const cases = [
    [{}, 'https://reader.github.io', '/demo/'],
    [{GITHUB_REPOSITORY:'reader/reader.github.io'}, 'https://reader.github.io', '/'],
    [{PAGES_ORIGIN:'https://reader.github.io', PAGES_BASE_PATH:'/demo'}, 'https://reader.github.io', '/demo/'],
    [{PAGES_ORIGIN:'https://example.com', PAGES_BASE_PATH:''}, 'https://example.com', '/'],
    [{SITE_OVERRIDE:'https://example.com'}, 'https://example.com', '/'],
    [{PAGES_ORIGIN:'https://example.com', BASE_OVERRIDE:'/preview/'}, 'https://example.com', '/preview/'],
  ];
  for (const [index, [overrides, site, base]] of cases.entries()) {
    const output = join(root, String(index));
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {env:{...process.env, GITHUB_REPOSITORY:'reader/demo', PAGES_ORIGIN:'', PAGES_BASE_PATH:'', SITE_OVERRIDE:'', BASE_OVERRIDE:'', ...overrides, GITHUB_ENV:output}});
    assert.equal(await readFile(output,'utf8'), `PUBLIC_SITE=${site}\nPUBLIC_BASE=${base}\n`);
  }
});

test('record collection uses local artwork and base-aware URLs without outbound navigation', async () => {
  const records = JSON.parse(await source('worlds-site/public/records.json'));
  assert.ok(Array.isArray(records) && records.length >= 12);
  for (const album of records) for (const field of ['cover','gatefold']) {
    if (field === 'gatefold' && !album[field]) continue;
    assert.match(album[field], /^\/media\/spring\/records\/[A-Za-z0-9_.-]+$/);
    assert.ok((await stat(new URL('../worlds-site/public' + album[field], import.meta.url))).isFile());
  }
  const jsx = await source('worlds-site/src/Records.jsx');
  assert.match(jsx, /fetch\(publicPath\(['"]\/records\.json['"]\)/);
  assert.match(jsx, /src=\{publicPath\(album\.cover\)\}/);
  assert.match(jsx, /src=\{publicPath\(selected\.gatefold\)\}/);
  assert.doesNotMatch(jsx, /<a\b|window\.open\s*\(|(?:window\.)?location\.(?:href|assign|replace)\s*[=(]/);
  const previous = globalThis.__LUXUN_STATIC__;
  try {
    for (const base of ['/', '/demo-site/']) {
      globalThis.__LUXUN_STATIC__ = {base};
      const checkedPaths = ['/records.json', records[0].cover, records.find(album => album.gatefold)?.gatefold].filter(Boolean);
      for (const path of checkedPaths) assert.equal(publicPath(path), base + path.slice(1));
    }
  } finally { globalThis.__LUXUN_STATIC__ = previous; }
});

test('private data stays ignored and public staging includes records and domain file', async () => {
  const ignore = await source('.gitignore');
  for (const rule of ['worlds-site/data/', '.generated/', '*.sqlite*', '.env*', 'node_modules/', 'backups/', 'dist/']) assert.ok(ignore.split(/\r?\n/).includes(rule), rule);
  const prepare = await source('scripts/prepare-site.mjs');
  assert.match(prepare, /for\(const name of \[[^\]]*'records\.json'[^\]]*'CNAME'\]/);
  assert.match(prepare, /cp\(join\(root,'worlds-site\/public',name\),join\(stage,name\)/);
  const secret = await source('worlds-site/src/AutumnSecret.jsx');
  assert.ok(secret.indexOf('const [open, setOpen]') < secret.indexOf('[open]'));
});
