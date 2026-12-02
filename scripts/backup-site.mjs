import {mkdir, readdir, readFile, writeFile, copyFile, rename, rm, lstat} from 'node:fs/promises';
import {resolve, join, relative, dirname, isAbsolute, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash, randomUUID} from 'node:crypto';

const excluded = new Set(['node_modules', '.git', '.astro', '.generated', '.pnpm-store', 'dist', '.cache', 'backups', '.maintenance', '.frontend-check']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (root, path) => path === root || path.startsWith(root + sep);
async function filesAt(root, folder = root) {
  const files = [];
  for (const entry of await readdir(folder, {withFileTypes: true})) {
    if (excluded.has(entry.name)) continue;
    const path = join(folder, entry.name);
    if (entry.isSymbolicLink()) throw Error('Backup refuses symbolic links: ' + relative(root, path));
    if (entry.isDirectory()) files.push(...await filesAt(root, path));
    else if (entry.isFile() && !/\.(?:sqlite|db)-(?:wal|shm|journal)$/.test(entry.name)) files.push(path);
  }
  return files.sort();
}
async function absent(path) {
  try { await lstat(path); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
  throw Error('Destination must be a NEW, nonexistent directory');
}
export async function backupSite(source, destination) {
  source = resolve(source); destination = resolve(destination);
  if (inside(source, destination) || inside(destination, source)) throw Error('Backup destination must be outside source');
  await absent(destination);
  const staging = destination + '.stage-' + randomUUID();
  await mkdir(staging, {recursive: true});
  try {
    const entries = [];
    for (const file of await filesAt(source)) {
      const name = relative(source, file).replaceAll('\\', '/');
      const target = join(staging, 'files', name);
      await mkdir(dirname(target), {recursive: true});
      if (/\.(?:sqlite|db)$/.test(file)) {
        const {DatabaseSync, backup} = await import('node:sqlite');
        const db = new DatabaseSync(file, {readOnly: true});
        try { await backup(db, target); } finally { db.close(); }
      } else await copyFile(file, target);
      entries.push({path: name, sha256: hash(await readFile(target))});
    }
    await writeFile(join(staging, 'manifest.json'), JSON.stringify({version: 1, createdAt: new Date().toISOString(), files: entries}, null, 2) + '\n');
    await rename(staging, destination);
    return {files: entries.length, destination};
  } catch (error) { await rm(staging, {recursive: true, force: true}); throw error; }
}
export async function restoreSite(snapshot, destination) {
  snapshot = resolve(snapshot); destination = resolve(destination);
  if (inside(snapshot, destination) || inside(destination, snapshot)) throw Error('Restore destination must be outside snapshot');
  await absent(destination);
  const manifest = JSON.parse(await readFile(join(snapshot, 'manifest.json'), 'utf8'));
  if (manifest.version !== 1 || !Array.isArray(manifest.files)) throw Error('Invalid backup manifest');
  const staging = destination + '.stage-' + randomUUID();
  await mkdir(staging, {recursive: true});
  try {
    const seen = new Set();
    for (const entry of manifest.files) {
      if (typeof entry.path !== 'string' || !entry.path || entry.path.includes('\\') || isAbsolute(entry.path) || entry.path.split('/').some(p => !p || p === '.' || p === '..' || p.includes(':')) || seen.has(entry.path)) throw Error('Unsafe backup path');
      seen.add(entry.path);
      const source = join(snapshot, 'files', entry.path);
      // Check every segment: a modified snapshot must not escape through a symlink.
      let current = join(snapshot, 'files');
      for (const segment of ['', ...entry.path.split('/')]) {
        if (segment) current = join(current, segment);
        if ((await lstat(current)).isSymbolicLink()) throw Error('Unsafe backup symlink');
      }
      const bytes = await readFile(source);
      if (hash(bytes) !== entry.sha256) throw Error('Backup hash mismatch: ' + entry.path);
      const target = join(staging, entry.path);
      await mkdir(dirname(target), {recursive: true});
      await writeFile(target, bytes);
    }
    await rename(staging, destination);
    return {files: seen.size, destination};
  } catch (error) { await rm(staging, {recursive: true, force: true}); throw error; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [command, source, destination] = process.argv.slice(2);
  if (!['create', 'restore'].includes(command) || !source || !destination) {
    console.error('Usage: node scripts/backup-site.mjs create|restore SOURCE NEW_DESTINATION'); process.exitCode = 1;
  } else {
    try { const result = await (command === 'create' ? backupSite : restoreSite)(source, destination); console.log(`${command}: verified ${result.files} files.`); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
