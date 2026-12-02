import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoute,resolveMovedRoute} from '../src/domain.mjs';
import {mkdtemp,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createKnowledgeStore} from '../server/knowledge.mjs';
import {createHash} from 'node:crypto';
test('world-specific functions move to their new owners',()=>{
 for(const path of ['/spring/tools','/spring/memberships','/spring/monitor','/winter/notes','/autumn/knowledge']) assert.notEqual(parseRoute(path).page,'404',path);
 assert.equal(resolveMovedRoute('/winter/memberships?lang=en'),'/spring/memberships?lang=en');
 assert.equal(resolveMovedRoute('/winter/monitor'),'/spring/monitor');
 assert.equal(resolveMovedRoute('/summer/notes'),'/winter/notes');
 assert.equal(resolveMovedRoute('/autumn/knowledge'),'/autumn/knowledge');
});
test('the approved winter opening remains unchanged before its functional links',async()=>{
 const source=await readFile(new URL('../src/Homes.jsx',import.meta.url),'utf8');
 const winter=source.slice(source.indexOf('function Winter'));
 const opening=winter.slice(0,winter.indexOf('<Link to="/winter/notes"'));
 const record=JSON.parse(await readFile(new URL('../docs/world-functions-migration.json',import.meta.url),'utf8'));
 assert.equal(createHash('sha256').update(opening).digest('hex'),record.winterOpeningSha256);
});
test('static knowledge export removes private bodies and replaces stale public versions',async()=>{
 const {exportKnowledge}=await import('../scripts/export-knowledge.mjs');
 const root=await mkdtemp(join(tmpdir(),'knowledge-export-'));const store=createKnowledgeStore(join(root,'data/knowledge'));
 store.write({slug:'secret',title:'目录可见',body:'PRIVATE_EXPORT_SENTINEL'});
 store.write({slug:'shared',title:'共享笔记',body:'PUBLIC_EXPORT_SENTINEL',visibility:'public'});
 await mkdir(join(root,'public'),{recursive:true});await exportKnowledge(root);
 let raw=await readFile(join(root,'public/knowledge.json'),'utf8'),data=JSON.parse(raw);
 assert.equal(data.catalog.length,2);assert.equal(data.documents.length,1);assert.ok(!raw.includes('PRIVATE_EXPORT_SENTINEL'));
 store.write({slug:'shared',title:'共享笔记',body:'PUBLIC_EXPORT_SENTINEL',visibility:'private'});
 await exportKnowledge(root);raw=await readFile(join(root,'public/knowledge.json'),'utf8');
 assert.ok(!raw.includes('PUBLIC_EXPORT_SENTINEL'));
});
