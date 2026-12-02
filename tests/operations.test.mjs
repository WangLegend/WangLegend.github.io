import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {backupSite, restoreSite} from '../scripts/backup-site.mjs';
import {checkDist} from '../scripts/check-dist.mjs';

test('full private backup preserves WAL SQLite, manuscripts and media; restore refuses existing data', async t => {
  const root = await mkdtemp(join(tmpdir(), 'site-backup-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const source = join(root, 'source'), snapshot = join(root, 'snapshot'), restored = join(root, 'restored');
  for (const directory of ['worlds-site/data', 'worlds-site/content/spring', 'worlds-site/public/media', 'node_modules']) await mkdir(join(source, directory), {recursive: true});
  await writeFile(join(source, 'worlds-site/content/spring/private.md'), 'private draft manuscript');
  await writeFile(join(source, 'worlds-site/public/media/photo.png'), Buffer.from([0, 255, 1, 42]));
  await writeFile(join(source, 'node_modules/ignored'), 'cache');
  const db = new DatabaseSync(join(source, 'worlds-site/data/site.sqlite'));
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE secrets(value TEXT); INSERT INTO secrets VALUES ('private account');");
  try { await backupSite(source, snapshot); } finally { db.close(); }
  await restoreSite(snapshot, restored);
  assert.equal(await readFile(join(restored, 'worlds-site/content/spring/private.md'), 'utf8'), 'private draft manuscript');
  assert.deepEqual(await readFile(join(restored, 'worlds-site/public/media/photo.png')), Buffer.from([0, 255, 1, 42]));
  assert.ok(!(await readdir(restored)).includes('node_modules'));
  const copy = new DatabaseSync(join(restored, 'worlds-site/data/site.sqlite'), {readOnly: true});
  try { assert.equal(copy.prepare('SELECT value FROM secrets').get().value, 'private account'); } finally { copy.close(); }
  await assert.rejects(restoreSite(snapshot, restored), /NEW/);
  await writeFile(join(snapshot, 'files/worlds-site/content/spring/private.md'), 'corrupt');
  await assert.rejects(restoreSite(snapshot, join(root, 'failed')), /hash mismatch/);
  assert.ok(!(await readdir(root)).some(name => name.startsWith('failed')));
});

test('restore rejects manifest traversal and backup failure leaves no final snapshot', async t => {
  const root = await mkdtemp(join(tmpdir(), 'site-backup-fail-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await mkdir(join(root, 'bad'));
  await writeFile(join(root, 'bad/broken.sqlite'), 'not a database');
  await assert.rejects(backupSite(join(root, 'bad'), join(root, 'snapshot')));
  assert.ok(!(await readdir(root)).some(name => name.startsWith('snapshot')));
  await mkdir(join(root, 'malicious'));
  await writeFile(join(root, 'malicious/manifest.json'), JSON.stringify({version: 1, files: [{path: '../escape', sha256: ''}]}));
  await assert.rejects(restoreSite(join(root, 'malicious'), join(root, 'new')), /Unsafe/);
  assert.ok(!(await readdir(root)).some(name => name.startsWith('new')));
});

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'site-dist-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const routes = ['.nojekyll', 'index.html', '404.html', 'spring/records/index.html', 'media/spring/records/cover.webp', 'sitemap.xml', 'rss.xml', 'robots.txt', '_astro/app.js'];
  for (const world of ['spring', 'summer', 'autumn', 'winter']) routes.push(`${world}/index.html`, `rss/${world}.xml`);
  for (const route of routes) {
    const path = join(root, route); await mkdir(join(path, '..'), {recursive: true}); await writeFile(path, 'public password discussion is legitimate');
  }
  const data = {content: [], knowledge: {directory: [{slug: 'private', visibility: 'private'}], documents: []}, friends: [], photos: [], updates: []};
  await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await writeFile(join(root, 'records.json'), JSON.stringify([{cover:'/media/spring/records/cover.webp'}]));
  return {root, data};
}
test('dist privacy guard rejects structured secrets and private bodies without word blacklist', async t => {
  const {root, data} = await fixture(t);
  await checkDist({root});
  data.tokenHash = 'secret';
  await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await assert.rejects(checkDist({root}), /Private field/);
  delete data.tokenHash;
  data.knowledge.documents.push({slug: 'private', visibility: 'private', body: 'hidden'});
  await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await assert.rejects(checkDist({root}), /Nonpublic/);
  data.knowledge.documents = [];
  await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await writeFile(join(root, '_astro/app.js'), 'const leaked="UNIQUE_PRIVATE_BODY_SENTINEL"');
  await assert.rejects(checkDist({root, forbiddenStrings: ['UNIQUE_PRIVATE_BODY_SENTINEL']}), /Private body sentinel/);
});
test('dist links must use the configured base and exist; drafts and databases fail', async t => {
  const {root, data} = await fixture(t);
  await writeFile(join(root, 'index.html'), '<a href="/repo/spring/">Spring</a><script src="/repo/_astro/app.js"></script>');
  await checkDist({root, base: '/repo/'});
  await writeFile(join(root, 'index.html'), '<a href="/spring/">Broken base</a>');
  await assert.rejects(checkDist({root, base: '/repo/'}), /outside Pages base/);
  await writeFile(join(root, 'index.html'), '<a href="/repo/missing/">Missing route</a>');
  await assert.rejects(checkDist({root, base: '/repo/'}), /Broken public URL/);
  await writeFile(join(root, 'index.html'), 'ok');
  data.content.push({status: 'draft'});
  await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await assert.rejects(checkDist({root}), /Unpublished/);
  data.content = []; await writeFile(join(root, 'site-data.json'), JSON.stringify(data));
  await writeFile(join(root, 'site.sqlite'), 'database');
  await assert.rejects(checkDist({root}), /Private\/source/);
});

test('record output rejects missing artwork, external covers and private fields while allowing todo', async t => {
  const {root} = await fixture(t);
  const cover = '/media/spring/records/cover.webp';
  for (const album of [{cover, gatefold:'/media/spring/records/missing.webp'}, {cover:'https://example.com/cover.webp'}, {cover, account:'private'}]) {
    await writeFile(join(root,'records.json'), JSON.stringify([album]));
    await assert.rejects(checkDist({root}), /record|Private field/);
  }
  await writeFile(join(root,'records.json'), JSON.stringify([{cover, todo:'Replace placeholder'}]));
  await checkDist({root});
});
