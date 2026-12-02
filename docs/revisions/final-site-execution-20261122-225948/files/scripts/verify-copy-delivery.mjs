import assert from 'node:assert/strict';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compile} from '../compiler/index.mjs';
const md=await readFile('docs/个站页面文案总表_20261122.md','utf8'),inventory=JSON.parse(await readFile('docs/audits/copy-20261122/inventory.json','utf8'));
for(const [file,hash] of Object.entries(inventory.fileHashes))assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),hash,'source changed since extraction: '+file);
const rows=[...md.matchAll(/^\| (COPY-[A-Z0-9-]+) \|/gm)].map(m=>m[1]);
assert.equal(new Set(rows).size,rows.length,'copy IDs must be unique');
for(const entry of inventory.entries)assert.equal(rows.filter(id=>id===entry.id).length,1,'missing source entry '+entry.id);
let articles=0;
for(const folder of ['content','worlds-site/content'])for(const file of await readdir(folder,{recursive:true})){if(!file.endsWith('.md'))continue;const source=await readFile(folder+'/'+file,'utf8'),ir=compile(source,{documentId:folder+'/'+file});if(ir.frontmatter.status!=='published')continue;articles++;const body=source.replace(/^\uFEFF/,'').replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'').trimEnd();assert.ok(md.includes(body),'missing complete article body: '+file);assert.ok(md.includes(ir.frontmatter.title));assert.ok(md.includes(ir.frontmatter.description));}
const runtime=JSON.parse(await readFile('docs/audits/copy-20261122/runtime.json','utf8'));assert.equal(runtime.pages.length,47);assert.deepEqual(runtime.errors,[]);for(const p of runtime.pages)assert.deepEqual(p.duplicateIds,[],p.route);
const publicData=JSON.parse(await readFile('docs/audits/copy-20261122/public-data.json','utf8'));assert.deepEqual(publicData.keyFindings,[]);assert.equal(publicData.session.setupRequired,true);for(const f of publicData.friends){assert.ok(md.includes(f.name));assert.ok(md.includes(f.description));}
const browser=JSON.parse(await readFile('docs/audits/copy-20261122/browser-verification.json','utf8'));assert.equal(browser.autumnMoments.length,6);assert.ok(browser.autumnMoments.every(x=>x.loaded));assert.equal(new Set(browser.autumnMoments.map(x=>x.src)).size,5,'two byte-identical robot files share a derivative');assert.equal(browser.staticGalleryImages.length,6);assert.ok(browser.staticGalleryImages.every(x=>x.loaded));
const result={checkedAt:new Date().toISOString(),sourceFiles:Object.keys(inventory.fileHashes).length,sourceCopyEntries:inventory.entries.length,totalEditableCopyRows:rows.length,completePublishedManuscripts:articles,runtimePages:runtime.pages.length,duplicateDomIds:0,staticDuplicateFindings:inventory.findings.length,sourceHashesCurrent:true,publicDataKeysUnique:true};
await writeFile('docs/audits/copy-20261122/delivery-check.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
