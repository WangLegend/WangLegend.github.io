import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAppleMusicAlbumUrl, extractPlaylistAlbumEntries, parseLibraryXml, upgradeArtworkUrl, slugifyRecord, mergeRecords}
  from '../scripts/import-apple-music.mjs';

test('parses CN and US album URLs, optional slug and track ID', () => {
  assert.deepEqual(parseAppleMusicAlbumUrl('https://music.apple.com/cn/album/example/1440857781?i=1440857782'),
    {country: 'cn', albumId: '1440857781', trackId: '1440857782'});
  assert.deepEqual(parseAppleMusicAlbumUrl('https://music.apple.com/us/album/1474815798'),
    {country: 'us', albumId: '1474815798', trackId: null});
  assert.deepEqual(parseAppleMusicAlbumUrl('https://music.apple.com/us/album/abbey-road/1474815798/'),
    {country: 'us', albumId: '1474815798', trackId: null});
  assert.deepEqual(parseAppleMusicAlbumUrl('https://music.apple.com/cn/album/1440857781?i=1440857782'),
    {country: 'cn', albumId: '1440857781', trackId: '1440857782'});
});

test('rejects invalid or deceptive URLs', () => {
  for (const url of ['oops', 'http://music.apple.com/cn/album/123', 'https://evil.example/cn/album/123',
    'https://music.apple.com.evil.example/cn/album/123', 'https://music.apple.com/cn/playlist/123',
    'https://music.apple.com/cn/album/id123', 'https://music.apple.com/cn/album/123?i=oops',
    'https://music.apple.com/cn/album/123?i=', 'https://music.apple.com/cn/album/slug/123/extra',
    'https://user@music.apple.com/cn/album/123', 'https://music.apple.com:8443/cn/album/123']) {
    assert.throws(() => parseAppleMusicAlbumUrl(url), /Invalid Apple Music/);
  }
});

test('extracts playlist albums in first-seen order and keeps the first playlist song per album', () => {
  const html = `<a href="https://music.apple.com/cn/album/first/123?i=124">Song</a>
    <a href="https://music.apple.com/us/album/second/456?i=457&amp;l=en">Next</a>
    <a href="https://music.apple.com/us/album/first/123?i=125">Another song</a>
    <a href="https://music.apple.com/cn/album/456">Album duplicate</a>`;
  const entries = extractPlaylistAlbumEntries(html);
  assert.deepEqual(entries, [
    {url: 'https://music.apple.com/cn/album/first/123?i=124'},
    {url: 'https://music.apple.com/us/album/second/456?i=457&l=en'},
  ]);
  assert.equal(parseAppleMusicAlbumUrl(entries[0].url).trackId, '124');
});

test('a plain album link does not hide the first later track ID or reorder albums', () => {
  const entries = extractPlaylistAlbumEntries(`
    <a href="https://music.apple.com/cn/album/123">Album first</a>
    <a href="https://music.apple.com/cn/album/456?i=457">Second album</a>
    <a href="https://music.apple.com/us/album/title/123?i=126">First song</a>
    <a href="https://music.apple.com/cn/album/title/123?i=127">Later song</a>`);
  assert.deepEqual(entries, [
    {url: 'https://music.apple.com/cn/album/123?i=126'},
    {url: 'https://music.apple.com/cn/album/456?i=457'},
  ]);
});

test('extracts JSON slash escapes, unicode escapes, and HTML entities offline', () => {
  const html = String.raw`<script>{"url":"https:\/\/music.apple.com\/cn\/album\/rain\/123?i=124"}</script>
    <script>{"url":"https\u003a\u002f\u002fmusic.apple.com\u002fus\u002falbum\u002f456\u003fi\u003d457\u0026l=en"}</script>
    <a href="https:&#47;&#47;music.apple.com/cn/album/789?i=790">Song</a>`;
  assert.deepEqual(extractPlaylistAlbumEntries(html).map(entry => parseAppleMusicAlbumUrl(entry.url)), [
    {country: 'cn', albumId: '123', trackId: '124'},
    {country: 'us', albumId: '456', trackId: '457'},
    {country: 'cn', albumId: '789', trackId: '790'},
  ]);
});

test('ignores non-album, malformed, and deceptive playlist links', () => {
  const html = `<a href="https://music.apple.com/cn/playlist/example/pl.123">Playlist</a>
    <a href="https://music.apple.com.evil.example/cn/album/123">Fake host</a>
    <a href="https://music.apple.com/cn/album/123?i=bad">Bad track</a>
    <a href="https://music.apple.com/cn/album/123/extra">Bad path</a>
    <a href="http://music.apple.com/cn/album/123">HTTP</a>`;
  assert.deepEqual(extractPlaylistAlbumEntries(html), []);
  assert.deepEqual(extractPlaylistAlbumEntries(''), []);
});

const library = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Tracks</key><dict>
<key>1</key><dict><key>Name</key><string>First</string><key>Album</key><string>Rain &amp; Sun</string>
<key>Artist</key><string>A &lt; B</string><key>Year</key><integer>2020</integer></dict>
<key>2</key><dict><key>Album</key><string>Rain &amp; Sun</string><key>Artist</key><string>A &lt; B</string><key>Year</key><integer>2020</integer></dict>
<key>3</key><dict><key>Album</key><string>&#x591C;&#26202;</string><key>Artist</key><string>歌手</string><key>Year</key><integer>2024</integer></dict>
<key>4</key><dict><key>Album</key><string>Missing artist</string></dict>
<key>5</key><dict><key>Album</key><string/><key>Artist</key><string>Skip empty</string></dict>
</dict><key>Playlists</key><array><dict><key>Name</key><string>Only a playlist</string></dict></array></dict></plist>`;

test('extracts and deduplicates track album/artist pairs and decodes XML entities', () => {
  assert.deepEqual(parseLibraryXml(library), [
    {album: 'Rain & Sun', artist: 'A < B', year: 2020},
    {album: '夜晚', artist: '歌手', year: 2024},
  ]);
});

test('does not merge different artists with the same album name', () => {
  const xml = '<plist><dict><key>Tracks</key><dict>' + ['A', 'B'].map((artist, i) =>
    `<key>${i}</key><dict><key>Album</key><string>Shared</string><key>Artist</key><string>${artist}</string></dict>`).join('') + '</dict></dict></plist>';
  assert.equal(parseLibraryXml(xml).length, 2);
  assert.equal(parseLibraryXml(xml)[0].year, null);
});

test('rejects incomplete XML containers', () => {
  assert.throws(() => parseLibraryXml('<plist><dict>'), /complete/);
  assert.throws(() => parseLibraryXml('<dict></array>'), /Malformed/);
  assert.throws(() => parseLibraryXml('not XML'), /complete/);
});

test('upgrades artwork without changing the host or file extension', () => {
  assert.equal(upgradeArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/example/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/example/600x600bb.jpg');
  assert.equal(upgradeArtworkUrl('https://example.com/100x100bb.png?x=1', 1000),
    'https://example.com/1000x1000bb.png?x=1');
  assert.equal(upgradeArtworkUrl(undefined), '');
});

test('generates safe ASCII slugs and CJK fallback with stable album identity', () => {
  assert.equal(slugifyRecord({title: 'Café / Rain', artist: 'A & B', albumId: '123'}), 'cafe-rain-a-b-123');
  assert.equal(slugifyRecord({title: '夜晚', artist: '歌手', albumId: '456'}), 'album-456');
  assert.match(slugifyRecord({title: '../CON', artist: 'A', albumId: '123'}), /^[a-z0-9-]+$/);
  assert.throws(() => slugifyRecord({title: 'X', albumId: '../evil'}), /numeric/);
});

const existingRecord = {
  slug: 'owner-slug', title: 'Old title', artist: 'Old artist', year: 2000,
  appleMusicUrl: 'https://music.apple.com/cn/album/old/123?i=124',
  mood: '雨天', featuredTrack: 'Owner song', isNew: true, favorite: true,
  vinyl: '#abcdef', gatefold: '/media/owner-inner.webp', accent: '#123456',
};

test('updates metadata by album ID across storefronts, preserving curated values', () => {
  const input = structuredClone([existingRecord]);
  const incoming = [{slug: 'fresh-123', title: 'Fresh title', year: 2024,
    appleMusicUrl: 'https://music.apple.com/us/album/123', cover: '/media/new.webp'}];
  const result = mergeRecords(input, incoming);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'Fresh title');
  assert.equal(result[0].year, 2024);
  assert.equal(result[0].cover, '/media/new.webp');
  for (const field of ['mood', 'featuredTrack', 'isNew', 'favorite', 'vinyl', 'gatefold', 'accent']) {
    assert.equal(result[0][field], existingRecord[field]);
  }
  assert.deepEqual(input, [existingRecord]);
});

test('explicit source overrides include false and empty string', () => {
  const result = mergeRecords([existingRecord], [{slug: 'owner-slug', mood: '散步', favorite: false, gatefold: '', vinyl: ''}]);
  assert.equal(result[0].mood, '散步');
  assert.equal(result[0].favorite, false);
  assert.equal(result[0].gatefold, '');
  assert.equal(result[0].vinyl, '');
});

test('CLI fetched defaults do not overwrite owner fields; source overrides do', () => {
  const fetched = {slug: 'owner-slug', mood: '未分类', favorite: false, featuredTrack: 'API first song', accent: '#eeeeee',
    overrides: {favorite: false, featuredTrack: 'Chosen song'}};
  const [result] = mergeRecords([existingRecord], [fetched]);
  assert.equal(result.mood, '雨天');
  assert.equal(result.accent, '#123456');
  assert.equal(result.favorite, false);
  assert.equal(result.featuredTrack, 'Chosen song');
  assert.equal(Object.hasOwn(result, 'overrides'), false);
});

test('placeholder removal is opt-in and real imported entries lose todo', () => {
  const placeholder = {...existingRecord, todo: 'Replace me'};
  const unrelated = {slug: 'another-placeholder', todo: ''};
  const incoming = [{slug: 'real-123', appleMusicUrl: 'https://music.apple.com/us/album/123', title: 'Real', todo: 'Not retained'}];
  const kept = mergeRecords([placeholder, unrelated], incoming);
  assert.equal(kept.length, 2);
  assert.equal(Object.hasOwn(kept[0], 'todo'), false);
  assert.equal(Object.hasOwn(kept[1], 'todo'), true);
  const replaced = mergeRecords([placeholder, unrelated], incoming, {replacePlaceholders: true});
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].title, 'Real');
  assert.equal(Object.hasOwn(replaced[0], 'todo'), false);
});

test('new imports merge idempotently and keep unmatched real albums', () => {
  const incoming = [{slug: 'new-456', title: 'New', appleMusicUrl: 'https://music.apple.com/cn/album/456'}];
  const once = mergeRecords([existingRecord], incoming);
  assert.equal(once.length, 2);
  assert.deepEqual(mergeRecords(once, incoming), once);
});
