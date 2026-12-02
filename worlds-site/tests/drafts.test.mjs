import test from 'node:test';
import assert from 'node:assert/strict';
import {storage} from '../src/storage.mjs';
import {writeDraft,readDrafts,removeDraft,migrateContentDraft} from '../src/adminDrafts.mjs';

test('two unnamed drafts in the same world survive independent restore and rename',t=>{
 t.after(()=>{removeDraft('qa-draft-a');removeDraft('qa-draft-b');removeDraft('qa-draft-c');});
 writeDraft('content:summer','qa-draft-a',{title:'',slug:'',body:'First unfinished note'});
 writeDraft('content:summer','qa-draft-b',{title:'',slug:'',body:'Second unfinished note'});
 writeDraft('content:autumn','qa-draft-c',{title:'Other world',body:'Separate'});
 assert.equal(readDrafts('content:summer').length,2);
 writeDraft('content:summer','qa-draft-a',{title:'Renamed',slug:'new-name',body:'First unfinished note'});
 assert.equal(readDrafts('content:summer').length,2);
 assert.equal(readDrafts('content:summer').find(x=>x.id==='qa-draft-a').value.slug,'new-name');
 removeDraft('qa-draft-a');
 assert.equal(readDrafts('content:summer')[0].value.body,'Second unfinished note');
 assert.equal(readDrafts('content:autumn')[0].value.body,'Separate');
});
test('legacy draft migration runs once and retains private editor fields',t=>{
 t.after(()=>{storage.removeItem('lx-admin-draft-winter');for(const r of readDrafts('content:winter'))removeDraft(r.id);});
 storage.setItem('lx-admin-draft-winter',JSON.stringify({world:'winter',note:'Private unfinished note',body:'Draft'}));
 migrateContentDraft('winter');migrateContentDraft('winter');
 const records=readDrafts('content:winter');assert.equal(records.length,1);assert.equal(records[0].value.note,'Private unfinished note');assert.equal(storage.getItem('lx-admin-draft-winter'),null);
});
