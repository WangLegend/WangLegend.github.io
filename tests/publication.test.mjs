import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildContent} from '../scripts/build-content.mjs';
import {prepareSite} from '../scripts/prepare-site.mjs';
test('public manifest excludes drafts and unknown metadata, keeps world routes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'publication-'));
 await mkdir(join(root,'content/posts'),{recursive:true});
 await mkdir(join(root,'worlds-site/content/autumn'),{recursive:true});
 await writeFile(join(root,'content/posts/draft.md'),'---\ntitle: Hidden\nstatus: draft\n---\nDRAFT_SENTINEL');
 await writeFile(join(root,'worlds-site/content/autumn/hello.en.md'),'---\ntitle: Hello\nstatus: published\nlang: en\naccount: SECRET_SENTINEL\n---\nVisible');
 const docs=await buildContent(root);
 assert.equal(docs.length,1);assert.equal(docs[0].documentId,'autumn/read/hello.en');
 const json=await readFile(join(root,'src/generated/content.json'),'utf8');
 assert.ok(!json.includes('SENTINEL'));assert.equal(docs[0].frontmatter.world,'autumn');
});
test('knowledge export persists public directory for CI and removes retracted bodies',async()=>{
 const root=await mkdtemp(join(tmpdir(),'knowledge-publication-'));
 const folder=join(root,'worlds-site/data/knowledge');await mkdir(folder,{recursive:true});
 const source=(visibility,body)=>`---\n${JSON.stringify({title:'Note',visibility})}\n---\n${body}`;
 await writeFile(join(folder,'note.md'),source('public','PUBLIC_BODY_SENTINEL'));
 assert.equal((await prepareSite(root)).knowledge.documents.length,1);
 await writeFile(join(folder,'note.md'),source('private','PRIVATE_BODY_SENTINEL'));
 const data=await prepareSite(root);assert.equal(data.knowledge.documents.length,0);assert.equal(data.knowledge.directory.length,1);
 for(const path of ['publication/knowledge.json','src/generated/site-data.json','.generated/public/site-data.json','.generated/public/knowledge.json']){
  const text=await readFile(join(root,path),'utf8');assert.ok(!text.includes('BODY_SENTINEL'));
 }
 const {rename}=await import('node:fs/promises');await rename(folder,folder+'-local-only');
 assert.equal((await prepareSite(root)).knowledge.directory.length,1);
});

test('publication strips all subscription fields other than names',async()=>{
 const root=await mkdtemp(join(tmpdir(),'public-subscriptions-'));await mkdir(join(root,'publication'),{recursive:true});
 await writeFile(join(root,'publication/public-data.json'),JSON.stringify({subscriptions:[{name:'Server',amount:987654,endDate:'2026-12-01',account:'SUBSCRIPTION_SECRET_SENTINEL'}]}));
 const result=await prepareSite(root);assert.deepEqual(result.subscriptions,[{name:'Server'}]);
 const raw=await readFile(join(root,'.generated/public/site-data.json'),'utf8');assert.ok(!raw.includes('987654'));assert.ok(!raw.includes('2026-12-01'));assert.ok(!raw.includes('SENTINEL'));
});

test('local build exports only subscription names from SQLite and CI reuses the safe manifest',async()=>{
 const {DatabaseSync}=await import('node:sqlite');const {rename}=await import('node:fs/promises');
 const root=await mkdtemp(join(tmpdir(),'sqlite-public-names-'));await mkdir(join(root,'worlds-site/data'),{recursive:true});
 const file=join(root,'worlds-site/data/site.sqlite'),db=new DatabaseSync(file);db.exec('CREATE TABLE kv(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
 db.prepare('INSERT INTO kv VALUES (?,?)').run('state',JSON.stringify({subscriptions:[{name:'Private server',amount:789654,endDate:'2027-01-01',account:'NEVER_EXPORT_ACCOUNT'}]}));db.close();
 assert.deepEqual((await prepareSite(root)).subscriptions,[{name:'Private server'}]);
 const text=await readFile(join(root,'publication/subscriptions.json'),'utf8');assert.ok(!text.includes('789654'));assert.ok(!text.includes('2027-01-01'));assert.ok(!text.includes('NEVER_EXPORT'));
 await rename(file,file+'.local-only');assert.deepEqual((await prepareSite(root)).subscriptions,[{name:'Private server'}]);
});
