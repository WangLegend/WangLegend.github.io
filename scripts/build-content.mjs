import {readdir, readFile, mkdir, writeFile, rename} from 'node:fs/promises';
import {resolve, join, relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {compile} from '../compiler/index.mjs';
import {validateSchema} from '../compiler/schema.mjs';

export async function buildContent(root = process.cwd()) {
  const documents = [];
  for (const folder of ['content','worlds-site/content']) {
   const content=join(root,folder);
   let files;try {files=(await readdir(content,{recursive:true})).filter(file=>file.endsWith('.md')).sort();} catch(error){if(error.code==='ENOENT')continue;throw error;}
   for (const name of files) {
    const source = await readFile(join(content, name), 'utf8');
    const file = relative(root, join(content, name)).replaceAll('\\', '/');
    const localId=name.replaceAll('\\','/').slice(0,-3);
    const [world,...parts]=localId.split('/');
    const documentId=folder.startsWith('worlds-')?`${world}/read/${parts.join('/')}`:localId;
    const ir = compile(source, {documentId, file});
    if(folder.startsWith('worlds-')){
      if(!['spring','summer','autumn','winter'].includes(world)||parts.length!==1||!(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/).test(parts[0]))throw new Error(`Invalid world content path: ${file}`);
      ir.frontmatter.world=world;
    }
    ir.dependencies.push({path: file, sha256: createHash('sha256').update(source).digest('hex')});
    if(ir.valid){const issues=validateSchema(ir);if(issues.length)throw new Error(`${file}: invalid SiteIR: ${issues.join('; ')}`);}
    documents.push(ir);
   }
  }
  const errors = documents.flatMap(doc => doc.diagnostics).filter(d => d.severity === 'error');
  if (errors.length) throw new Error(errors.map(d => `${d.file}: ${d.code}: ${d.message}`).join('\n'));
  const directory = join(root, 'src/generated');
  await mkdir(directory, {recursive: true});
  const output = join(directory, 'content.json');
  const temporary = output + `.${process.pid}.tmp`;
  const published=documents.filter(doc=>doc.frontmatter.status==='published');
  await writeFile(temporary, JSON.stringify(published, null, 2) + '\n');
  await rename(temporary, output);
  return published;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log(`Compiled ${(await buildContent()).length} manuscript(s).`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
