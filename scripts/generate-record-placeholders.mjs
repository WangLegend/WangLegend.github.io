import {readFile, readdir, mkdir} from 'node:fs/promises';
import {resolve, dirname, join, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let sharp;
try { sharp = require('sharp'); } catch {
  const store = join(root, 'node_modules', '.pnpm');
  const candidates = (await readdir(store)).filter(name => name.startsWith('sharp@')).sort();
  if (!candidates.length) throw new Error('sharp is required to generate record placeholders.');
  sharp = require(join(store, candidates.at(-1), 'node_modules', 'sharp'));
}
const albums = JSON.parse(await readFile(join(root,'worlds-site/public/records.json'),'utf8'));
const output = join(root,'worlds-site/public/media/spring/records');
await mkdir(output,{recursive:true});
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function destination(path) {
  const target = resolve(root,'worlds-site/public',path.replace(/^\//,''));
  if (!target.startsWith(output+sep) || !target.endsWith('.webp')) throw new Error(`Unsafe cover path: ${path}`);
  return target;
}
for (const [i,album] of albums.entries()) {
  const color = /^#[\da-f]{6}$/i.test(album.accent) ? album.accent : '#83938a';
  const lines = album.title.split(' '), midpoint = Math.ceil(lines.length/2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${color}"/><g fill="#fffaf1" font-family="Arial, sans-serif"><text x="44" y="65" font-size="12" letter-spacing="4">SIDE A / ${String(i+1).padStart(2,'0')}</text><text x="42" y="280" font-size="42" font-weight="300">${escape(lines.slice(0,midpoint).join(' '))}</text><text x="42" y="335" font-size="42" font-weight="300">${escape(lines.slice(midpoint).join(' '))}</text><text x="44" y="513" font-size="17" letter-spacing="2">${escape(album.artist)}</text><text x="44" y="549" font-size="11" letter-spacing="3">${album.year} / PLACEHOLDER COLLECTION</text></g><path d="M44 102H556M44 470H556" stroke="#fffaf1" opacity=".35"/></svg>`;
  await sharp(Buffer.from(svg)).webp({quality:88}).toFile(destination(album.cover));
  if(album.gatefold) {
    const inner=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="${color}"/><rect x="600" width="600" height="600" fill="#fffaf1" opacity=".2"/><path d="M600 0V600" stroke="#fffaf1" opacity=".3"/><g fill="#fffaf1" font-family="Arial, sans-serif"><text x="60" y="90" font-size="13" letter-spacing="5">INSIDE / A MOMENT BETWEEN SIDES</text><text x="60" y="300" font-size="46">${escape(album.title)}</text><text x="660" y="510" font-size="20">${escape(album.artist)}</text><text x="660" y="545" font-size="12">FICTIONAL ARTWORK / REPLACE WITH YOUR COLLECTION</text></g></svg>`;
    await sharp(Buffer.from(inner)).webp({quality:88}).toFile(destination(album.gatefold));
  }
}
console.log(`Generated ${albums.length} record covers and ${albums.filter(a=>a.gatefold).length} gatefolds.`);
