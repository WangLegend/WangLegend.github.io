import {readdir, readFile, stat} from 'node:fs/promises';
import {resolve, join, posix} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parse as parseYaml} from 'yaml';

const worlds = ['spring', 'summer', 'autumn', 'winter'];
const sensitive = /^(?:account|tokenHash|password(?:Hash)?|auth|sessions?|friendRequests|renewals|monitoring|apiKey|secret|adminToken)$/i;
const normalize = text => text.replace(/\s+/g, ' ').trim();
async function walk(root, prefix = '') {
  const result = [];
  for (const file of await readdir(join(root, prefix), {withFileTypes: true})) {
    const name = posix.join(prefix, file.name);
    if (file.isSymbolicLink()) throw Error('Public output contains a symlink: ' + name);
    if (file.isDirectory()) result.push(...await walk(root, name));
    else result.push(name);
  }
  return result;
}
function checkObject(value, context = '') {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (sensitive.test(key)) throw Error('Private field in public JSON: ' + context + '.' + key);
    if (key === 'status' && child === 'draft') throw Error('Draft in public JSON');
    if (key === 'visibility' && child === 'private' && (value.body || value.ir || value.blocks)) throw Error('Private knowledge body in public JSON');
    checkObject(child, context + '.' + key);
  }
}
function strings(value) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(strings);
}
export async function privateSourceBodies(sourceRoot = process.cwd()) {
  const bodies = [];
  for (const [folder, knowledge] of [['content', false], ['worlds-site/content', false], ['worlds-site/data/knowledge', true]]) {
    const directory = join(sourceRoot, folder);
    let files;
    try { files = await walk(directory); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    for (const file of files.filter(file => file.endsWith('.md'))) {
      const source = await readFile(join(directory, file), 'utf8');
      const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
      if (!match) continue;
      const meta = parseYaml(match[1]);
      if (!meta || typeof meta !== 'object') throw Error('Invalid source metadata: ' + file);
      if ((knowledge ? meta.visibility !== 'public' : meta.status !== 'published') && normalize(match[2]).length >= 12) {
        bodies.push(match[2]);
        // Long paragraphs remain identifiable when Markdown headings and HTML tags change.
        for (const paragraph of match[2].split(/\r?\n\s*\r?\n/)) {
          const plain = paragraph.replace(/^#{1,6}\s+/gm, '').replace(/[*`_]/g, '');
          if (normalize(plain).length >= 40) bodies.push(plain);
        }
      }
    }
  }
  return bodies;
}
export async function checkDist({root = resolve('dist'), base = process.env.PUBLIC_BASE || '/', forbiddenStrings = []} = {}) {
  if (!/^\/(?:[A-Za-z0-9_.-]+\/)*$/.test(base)) throw Error('Invalid PUBLIC_BASE');
  const files = await walk(root);
  for (const required of ['.nojekyll', 'index.html', '404.html', 'site-data.json', 'records.json', 'spring/records/index.html', 'sitemap.xml', 'robots.txt', 'rss.xml', ...worlds.map(w => w + '/index.html'), ...worlds.map(w => 'rss/' + w + '.xml')]) {
    if (!files.includes(required)) throw Error('Missing public route: ' + required);
  }
  const records = JSON.parse(await readFile(join(root, 'records.json'), 'utf8'));
  if (!Array.isArray(records) || !records.length) throw Error('Invalid records.json: expected albums');
  checkObject(records, 'records.json');
  const recordFields = new Set(['slug','title','artist','year','mood','cover','featuredTrack','appleMusicUrl','accent','isNew','favorite','gatefold','vinyl','todo']);
  for (const album of records) {
    if (!album || typeof album !== 'object' || Array.isArray(album) || Object.keys(album).some(key => !recordFields.has(key))) throw Error('Unexpected public record field');
    for (const field of ['cover', 'gatefold']) {
      const value = album[field];
      if (field === 'gatefold' && (value === undefined || value === '')) continue;
      if (typeof value !== 'string' || !/^\/media\/spring\/records\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(value) || !files.includes(value.slice(1))) throw Error(`Missing or unsafe record ${field}: ${value}`);
    }
  }
  const data = JSON.parse(await readFile(join(root, 'site-data.json'), 'utf8'));
  if((data.subscriptions||[]).some(item=>typeof item.name!=='string'||Object.keys(item).some(key=>key!=='name')))throw Error('Only subscription names may be published');
  if (!Array.isArray(data.content) || !data.knowledge || !Array.isArray(data.knowledge.directory) || !Array.isArray(data.knowledge.documents)) throw Error('Invalid site-data shape');
  for (const item of data.content) {
    const meta = item.metadata || item;
    if (meta.status !== 'published') throw Error('Unpublished content in site-data');
    if (!worlds.includes(meta.world) || !['zh', 'en'].includes(meta.lang) || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(meta.slug)) throw Error('Invalid content route metadata');
    if (!files.includes(`${meta.world}/read/${meta.slug}/index.html`)) throw Error('Missing article route: ' + meta.slug);
  }
  for (const doc of data.knowledge.documents) if (doc.visibility !== 'public') throw Error('Nonpublic knowledge document');
  const needles = forbiddenStrings.filter(Boolean).map(normalize);
  for (const name of files) {
    if (/(?:^|\/)(?:\.env(?:\..*)?|\.git|server|data|backups?|auth)(?:\/|$)|\.(?:sqlite(?:-wal|-shm)?|db|bak|pem|key|md|map)$/i.test(name)) throw Error('Private/source file in public output: ' + name);
    if (!/\.(?:html|json|js|css|xml|txt|svg)$/i.test(name)) continue;
    const text = await readFile(join(root, name), 'utf8');
    let inspected = [text];
    if (name.endsWith('.json')) {
      const value = JSON.parse(text); checkObject(value, name); inspected.push(...strings(value));
    }
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:ghp_|github_pat_)[A-Za-z0-9_]{20,}/.test(text)) throw Error('Credential pattern in public output: ' + name);
    if (name.endsWith('.html')) inspected.push(text.replace(/<[^>]*>/g, ' ').replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>'));
    for (const value of inspected) if (needles.some(needle => normalize(value).includes(needle))) throw Error('Private body sentinel in public output: ' + name);
    if (!name.endsWith('.html')) continue;
    for (const match of text.matchAll(/\b(?:href|src|poster|action)\s*=\s*["']([^"']+)["']/gi)) {
      const url = match[1].replaceAll('&amp;', '&');
      if (!url.startsWith('/') || url.startsWith('//')) continue;
      if (!url.startsWith(base)) throw Error(`URL outside Pages base in ${name}: ${url}`);
      let pathname;
      try { pathname = decodeURIComponent(url.split(/[?#]/)[0].slice(base.length)); } catch { throw Error('Invalid public URL: ' + url); }
      if (pathname.split('/').includes('..')) throw Error('Unsafe public path');
      const target = join(root, pathname);
      let found = false;
      for (const candidate of [target, join(target, 'index.html')]) {
        try { if ((await stat(candidate)).isFile()) found = true; } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; }
      }
      if (!found) throw Error(`Broken public URL in ${name}: ${url}`);
    }
  }
  return {files: files.length, articles: data.content.length};
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { const result = await checkDist({root: resolve(process.argv[2] || 'dist'), forbiddenStrings: await privateSourceBodies()}); console.log(`Checked ${result.files} public files and ${result.articles} article routes.`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
