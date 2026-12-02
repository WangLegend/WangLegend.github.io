import {readFile, writeFile, readdir, mkdir, rename, unlink} from 'node:fs/promises';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {parseArgs} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const curated = ['mood', 'featuredTrack', 'isNew', 'favorite', 'vinyl', 'gatefold', 'accent'];
const own = (object, key) => Object.hasOwn(object, key);

export function parseAppleMusicAlbumUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`Invalid Apple Music album URL: ${value}`); }
  const match = url.pathname.match(/^\/([a-z]{2})\/album\/(?:[^/]+\/)?([1-9]\d*)\/?$/i);
  const trackId = url.searchParams.get('i');
  if (url.protocol !== 'https:' || url.hostname !== 'music.apple.com' || url.port ||
      url.username || url.password || !match || (trackId !== null && !/^[1-9]\d*$/.test(trackId))) {
    throw new Error(`Invalid Apple Music album URL: ${value}`);
  }
  return {country: match[1].toLowerCase(), albumId: match[2], trackId: trackId ?? null};
}

export function upgradeArtworkUrl(url, size = 600) {
  return String(url ?? '').replace(/\d+x\d+bb(?=\.|\/|\?|$)/g, `${size}x${size}bb`);
}

export function slugifyRecord({title = '', artist = '', albumId}) {
  if (!/^[1-9]\d*$/.test(String(albumId))) throw new Error('A numeric albumId is required for a portable slug.');
  const ascii = `${title} ${artist}`.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/, '');
  return ascii ? `${ascii}-${albumId}` : `album-${albumId}`;
}

function xmlText(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
      if (code.startsWith('#')) {
        const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : entity;
      }
      return {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}[code.toLowerCase()];
    });
}

/** Accept rendered links and JSON-escaped links embedded in public playlist HTML. */
export function extractPlaylistAlbumEntries(html) {
  const text = xmlText(String(html).replace(/\\u(002f|003a|0026|003f|003d)/gi,
    (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\\//g, '/'));
  const albums = new Map();
  for (const [value] of text.matchAll(/https:\/\/music\.apple\.com\/[^\s<>"'\\]+/gi)) {
    let parsed;
    try { parsed = parseAppleMusicAlbumUrl(value); } catch { continue; }
    const {albumId, trackId} = parsed;
    if (!albums.has(albumId)) albums.set(albumId, {url: value});
    else if (trackId && !parseAppleMusicAlbumUrl(albums.get(albumId).url).trackId) {
      const url = new URL(albums.get(albumId).url);
      url.searchParams.set('i', trackId);
      albums.get(albumId).url = url.href;
    }
  }
  return [...albums.values()];
}

/** Read scalar track fields without resolving DTDs or external XML entities. */
export function parseLibraryXml(xml) {
  const stack = [], albums = new Map();
  const tokens = String(xml).replace(/<!--[\s\S]*?-->/g, '').matchAll(
    /<(dict|array)\s*>|<\/(dict|array)\s*>|<key\s*>([\s\S]*?)<\/key\s*>|<(string|integer|date)\s*>([\s\S]*?)<\/\4\s*>|<(true|false|string|dict|array)\s*\/>/g);
  let sawDict = false;
  for (const token of tokens) {
    if (token[1]) {
      sawDict ||= token[1] === 'dict';
      const parent = stack.at(-1);
      if (parent) parent.key = undefined;
      stack.push({type: token[1], values: {}, key: undefined});
    } else if (token[2]) {
      const frame = stack.pop();
      if (!frame || frame.type !== token[2]) throw new Error('Malformed plist XML containers.');
      const {Album: album, Artist: artist, Year: year} = frame.values;
      if (typeof album === 'string' && album.trim() && typeof artist === 'string' && artist.trim()) {
        const item = {album: album.trim(), artist: artist.trim(), year: Number(year) || null};
        const key = JSON.stringify([item.artist.toLowerCase(), item.album.toLowerCase()]);
        if (!albums.has(key)) albums.set(key, item);
      }
    } else {
      const frame = stack.at(-1);
      if (!frame || frame.type !== 'dict') continue;
      if (token[3] !== undefined) frame.key = xmlText(token[3]);
      else if (frame.key !== undefined) {
        frame.values[frame.key] = token[5] !== undefined ? xmlText(token[5]) : token[6] === 'string' ? '' : token[6] === 'true';
        frame.key = undefined;
      }
    }
  }
  if (!sawDict || stack.length) throw new Error('Expected a complete Apple plist XML library.');
  return [...albums.values()];
}

function albumIdOf(record) {
  try { return parseAppleMusicAlbumUrl(record.appleMusicUrl).albumId; } catch { return null; }
}

/** Direct entry fields are explicit; CLI overrides separates source values from fetched defaults. */
export function mergeRecords(existing, incoming, {replacePlaceholders = false} = {}) {
  if (!Array.isArray(existing) || !Array.isArray(incoming)) throw new Error('Records must be arrays.');
  const result = existing.filter(record => !(replacePlaceholders && own(record, 'todo'))).map(record => ({...record}));
  for (const entry of incoming) {
    const {overrides, todo: _todo, ...metadata} = entry;
    const explicit = overrides ?? metadata;
    const id = albumIdOf(metadata);
    const index = result.findIndex(record => (id && albumIdOf(record) === id) ||
      (metadata.slug && record.slug === metadata.slug));
    const previous = index < 0 ? {} : result[index];
    const merged = {...previous, ...metadata};
    for (const key of curated) {
      if (own(explicit, key)) merged[key] = explicit[key];
      else if (own(previous, key)) merged[key] = previous[key];
    }
    delete merged.todo;
    if (index < 0) result.push(merged);
    else result[index] = merged;
  }
  return result;
}

async function loadSharp() {
  try { return (await import('sharp')).default; } catch {
    const require = createRequire(import.meta.url);
    const store = join(root, 'node_modules', '.pnpm');
    let candidates;
    try { candidates = (await readdir(store)).filter(name => name.startsWith('sharp@')).sort(); }
    catch { throw new Error('sharp is unavailable. Install the project dependencies in a local checkout first.'); }
    if (!candidates.length) throw new Error('sharp is required for local WebP conversion.');
    return require(join(store, candidates.at(-1), 'node_modules', 'sharp'));
  }
}

function validateSource(source) {
  if (typeof source === 'string') source = {url: source};
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('Each source must be an album URL or object.');
  parseAppleMusicAlbumUrl(source.url);
  for (const key of ['mood', 'featuredTrack', 'gatefold']) {
    if (own(source, key) && typeof source[key] !== 'string') throw new Error(`${key} must be a string.`);
  }
  for (const key of ['isNew', 'favorite']) {
    if (own(source, key) && typeof source[key] !== 'boolean') throw new Error(`${key} must be a boolean.`);
  }
  for (const key of ['vinyl', 'accent']) {
    if (own(source, key) && !(key === 'vinyl' && source[key] === '') && !/^#[\da-f]{6}$/i.test(source[key])) {
      throw new Error(`${key} must be a six-digit hex color.`);
    }
  }
  return source;
}

function publicAlbumUrl(value, country, albumId) {
  if (value) {
    const url = new URL(value);
    if (['music.apple.com', 'itunes.apple.com'].includes(url.hostname)) {
      url.protocol = 'https:';
      url.hostname = 'music.apple.com';
      // Older iTunes links sometimes use /id123 rather than /123.
      url.pathname = url.pathname.replace(/\/id(\d+)\/?$/, '/$1');
      url.search = '';
      url.hash = '';
      if (parseAppleMusicAlbumUrl(url.href).albumId === String(albumId)) return url.href;
    }
  }
  return `https://music.apple.com/${country}/album/${albumId}`;
}

export async function main(args = process.argv.slice(2)) {
  const {values} = parseArgs({args, options: {
    url: {type: 'string'}, from: {type: 'string'}, 'library-xml': {type: 'string'},
    'playlist-url': {type: 'string'}, moods: {type: 'string'},
    mood: {type: 'string'}, favorite: {type: 'boolean'}, new: {type: 'boolean'},
    vinyl: {type: 'string'}, accent: {type: 'string'}, 'featured-track': {type: 'string'},
    'replace-placeholders': {type: 'boolean'}, 'dry-run': {type: 'boolean'},
    limit: {type: 'string'}, help: {type: 'boolean'},
  }});
  if (values.help) {
    console.log('node scripts/import-apple-music.mjs (--playlist-url URL | --url URL | --from FILE | --library-xml FILE) [--moods 雨天,午后,深夜] [--mood TEXT] [--favorite] [--new] [--vinyl #rrggbb] [--accent #rrggbb] [--limit N] [--replace-placeholders] [--dry-run]');
    return;
  }
  if (['url', 'from', 'library-xml', 'playlist-url'].filter(key => values[key] !== undefined).length !== 1) {
    throw new Error('Choose exactly one of --playlist-url, --url, --from, or --library-xml.');
  }
  if (values.limit !== undefined && (!/^[1-9]\d*$/.test(values.limit) || !Number.isSafeInteger(Number(values.limit)))) {
    throw new Error('--limit must be a positive integer.');
  }
  const playlistMode = values['playlist-url'] !== undefined;
  const limit = values.limit ? Number(values.limit) : playlistMode ? 18 : undefined;
  const moods = [...new Set((values.moods ?? '雨天,午后,深夜').split(',').map(mood => mood.trim()).filter(Boolean))];
  if (values.moods !== undefined && !playlistMode) throw new Error('--moods requires --playlist-url.');
  if (playlistMode && !moods.length) throw new Error('--moods must include at least one mood.');
  const defaults = {};
  for (const [flag, field] of Object.entries({mood: 'mood', favorite: 'favorite', new: 'isNew', vinyl: 'vinyl', accent: 'accent', 'featured-track': 'featuredTrack'})) {
    if (own(values, flag)) defaults[field] = values[flag];
  }
  // A single request queue spaces both search and lookup calls by at least 250 ms.
  let lastRequest = 0;
  async function appleJson(url) {
    await delay(Math.max(0, 250 - (Date.now() - lastRequest)));
    lastRequest = Date.now();
    const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error(`Apple API HTTP ${response.status}: ${url}`);
    const data = await response.json();
    if (!Array.isArray(data.results)) throw new Error('Apple API returned no results array.');
    return data.results;
  }
  let sources;
  if (playlistMode) {
    let url;
    try { url = new URL(values['playlist-url']); } catch { throw new Error('Invalid public Apple Music playlist URL.'); }
    if (url.protocol !== 'https:' || url.hostname !== 'music.apple.com' || url.port || url.username || url.password ||
        !/^\/[a-z]{2}\/playlist\/(?:[^/]+\/)?pl\.[a-z0-9-]+\/?$/i.test(url.pathname)) {
      throw new Error('Invalid public Apple Music playlist URL.');
    }
    const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error(`Playlist HTTP ${response.status}: ${url}`);
    sources = extractPlaylistAlbumEntries(await response.text());
    if (!sources.length) throw new Error('No album links found in the public playlist HTML. Check that the playlist is public; use --from if Apple only serves it dynamically.');
  } else if (values.url) sources = [{url: values.url}];
  else if (values.from) {
    const text = (await readFile(resolve(values.from), 'utf8')).replace(/^\uFEFF/, '');
    sources = /\.txt$/i.test(values.from) ? text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#')) : JSON.parse(text);
    if (!Array.isArray(sources)) throw new Error('The manifest must be a JSON array or TXT URL list.');
  } else {
    const buffer = await readFile(resolve(values['library-xml']));
    const encoding = buffer[0] === 0xff && buffer[1] === 0xfe ? 'utf-16le' : buffer[0] === 0xfe && buffer[1] === 0xff ? 'utf-16be' : 'utf-8';
    const albums = parseLibraryXml(new TextDecoder(encoding).decode(buffer));
    sources = [];
    const normalize = text => String(text ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
    for (const album of albums.slice(0, values.limit ? Number(values.limit) : undefined)) {
      const query = new URLSearchParams({term: `${album.artist} ${album.album}`, entity: 'album', country: 'cn', limit: '5'});
      const results = await appleJson(`https://itunes.apple.com/search?${query}`);
      const matches = results.filter(item => normalize(item.collectionName) === normalize(album.album) && normalize(item.artistName) === normalize(album.artist));
      const selected = matches.find(item => Number(String(item.releaseDate).slice(0, 4)) === album.year) ?? matches[0];
      if (!selected?.collectionId) throw new Error(`No exact CN catalog match for ${album.artist} / ${album.album}. Add its URL to a manifest manually.`);
      sources.push({url: publicAlbumUrl(selected.collectionViewUrl, 'cn', selected.collectionId)});
    }
  }
  sources = sources.slice(0, limit)
    .map(source => validateSource({...defaults, ...(typeof source === 'string' ? {url: source} : source)}));
  if (!sources.length) throw new Error('No albums found in the input.');
  const recordsPath = join(root, 'worlds-site', 'public', 'records.json');
  const existing = JSON.parse(await readFile(recordsPath, 'utf8'));
  if (!Array.isArray(existing)) throw new Error('records.json must contain an array.');
  const incoming = [], covers = [];
  const retained = existing.filter(item => !(values['replace-placeholders'] && own(item, 'todo')));
  const starter = Object.fromEntries(['isNew', 'favorite', 'vinyl'].map(key => [key, !retained.some(item => Boolean(item[key]))]));
  let added = 0;
  const sharp = values['dry-run'] ? null : await loadSharp();
  for (const source of sources) {
    const {country, albumId, trackId} = parseAppleMusicAlbumUrl(source.url);
    const results = await appleJson(`https://itunes.apple.com/lookup?id=${albumId}&entity=song&country=${country}`);
    const album = results.find(item => String(item.collectionId) === albumId && item.wrapperType === 'collection');
    if (!album?.collectionName || !album?.artistName) throw new Error(`Album ${albumId} is unavailable in ${country}.`);
    const tracks = results.filter(item => item.wrapperType === 'track' && item.kind === 'song');
    const track = trackId ? tracks.find(item => String(item.trackId) === trackId) : tracks[0];
    const slug = slugifyRecord({title: album.collectionName, artist: album.artistName, albumId});
    const overrides = Object.fromEntries(curated.filter(key => own(source, key)).map(key => [key, source[key]]));
    const record = {
      slug, title: album.collectionName, artist: album.artistName,
      year: Number(String(album.releaseDate ?? '').slice(0, 4)) || null,
      appleMusicUrl: publicAlbumUrl(album.collectionViewUrl, country, albumId),
      featuredTrack: track?.trackName ?? '', cover: `/media/spring/records/${slug}.webp`,
      mood: '未分类', isNew: false, favorite: false, vinyl: '', gatefold: '', accent: '#83938a', overrides,
    };
    const previous = existing.find(item => !(values['replace-placeholders'] && own(item, 'todo')) &&
      (albumIdOf(item) === albumId || item.slug === slug));
    if (playlistMode && !previous) {
      record.mood = moods[added % moods.length];
      if (starter.isNew) record.isNew = added < 2;
      if (starter.favorite) record.favorite = added < 3;
      added++;
    }
    if (!values['dry-run']) {
      const artwork = upgradeArtworkUrl(album.artworkUrl100);
      if (!artwork) throw new Error(`No artwork available for album ${albumId}.`);
      const response = await fetch(artwork, {signal: AbortSignal.timeout(30000)});
      if (!response.ok) throw new Error(`Cover HTTP ${response.status}: ${artwork}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!own(overrides, 'accent') && !own(previous ?? {}, 'accent')) {
        const {dominant} = await sharp(buffer).stats();
        record.accent = '#' + ['r', 'g', 'b'].map(key => dominant[key].toString(16).padStart(2, '0')).join('');
      }
      covers.push({slug, buffer: await sharp(buffer).resize(600, 600, {fit: 'cover'}).webp({quality: 88}).toBuffer()});
    }
    if (playlistMode && !previous && starter.vinyl && added <= 3 && !own(overrides, 'vinyl')) {
      record.vinyl = `${overrides.accent ?? record.accent}88`;
    }
    incoming.push(record);
  }
  const merged = mergeRecords(existing, incoming, {replacePlaceholders: values['replace-placeholders']});
  console.log(JSON.stringify({dryRun: Boolean(values['dry-run']), sources: sources.length, before: existing.length, after: merged.length,
    albums: incoming.map(({title, artist, slug}) => ({title, artist, slug})),
    note: values['dry-run'] ? 'No files written, no images downloaded; cover-derived accents are deferred.' : 'Local metadata and WebP covers ready.'}, null, 2));
  if (values['dry-run']) return;
  const output = join(root, 'worlds-site', 'public', 'media', 'spring', 'records');
  await mkdir(output, {recursive: true});
  for (const cover of covers) await writeFile(join(output, `${cover.slug}.webp`), cover.buffer);
  // Replace the catalog only after all lookups and conversions have succeeded.
  const temporary = `${recordsPath}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(merged, null, 2) + '\n', {flag: 'wx'});
  await rename(temporary, recordsPath);
  if (values['replace-placeholders']) {
    // Only removed placeholders' local WebP assets are candidates, after catalog commit.
    const referenced = new Set();
    const visit = value => {
      if (typeof value === 'string') referenced.add(value);
      else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    };
    visit(merged);
    const candidates = new Set(existing.filter(item => own(item, 'todo')).flatMap(item => [item.cover, item.gatefold]));
    for (const asset of candidates) {
      if (typeof asset !== 'string' || referenced.has(asset) ||
          !/^\/media\/spring\/records\/[a-z0-9_-]+\.webp$/i.test(asset)) continue;
      try { await unlink(join(output, asset.split('/').at(-1))); }
      catch (error) {
        if (error.code !== 'ENOENT') console.warn(`Could not remove unused placeholder cover ${asset}: ${error.message}`);
      }
    }
  }
  console.log(`Saved ${merged.length} records to ${recordsPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(`Apple Music import failed: ${error.message}`); process.exitCode = 1; });
}
