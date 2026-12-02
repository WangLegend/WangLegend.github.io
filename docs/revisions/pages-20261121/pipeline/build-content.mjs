import {readdir, readFile, mkdir, writeFile, rename} from 'node:fs/promises';
import {resolve, join, relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {compile} from '../compiler/index.mjs';

export async function buildContent(root = process.cwd()) {
  const content = join(root, 'content');
  const files = (await readdir(content, {recursive: true})).filter(file => file.endsWith('.md')).sort();
  const documents = [];
  for (const name of files) {
    const source = await readFile(join(content, name), 'utf8');
    const file = relative(root, join(content, name)).replaceAll('\\', '/');
    const ir = compile(source, {documentId: name.replaceAll('\\', '/').slice(0, -3), file});
    ir.dependencies.push({path: file, sha256: createHash('sha256').update(source).digest('hex')});
    documents.push(ir);
  }
  const errors = documents.flatMap(doc => doc.diagnostics).filter(d => d.severity === 'error');
  if (errors.length) throw new Error(errors.map(d => `${d.file}: ${d.code}: ${d.message}`).join('\n'));
  const directory = join(root, 'src/generated');
  await mkdir(directory, {recursive: true});
  const output = join(directory, 'content.json');
  const temporary = output + `.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(documents, null, 2) + '\n');
  await rename(temporary, output);
  return documents;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log(`Compiled ${(await buildContent()).length} manuscript(s).`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
