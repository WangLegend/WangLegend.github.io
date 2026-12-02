import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseWorld,parseRoute,orderFriends,searchEntries} from '../src/domain.mjs';
test('random root excludes previous world without changing explicit deep links',()=>{
  for(const previous of ['spring','summer','autumn','winter']) for(const r of [0,.3,.8,.999]) assert.notEqual(chooseWorld(previous,()=>r),previous);
  assert.deepEqual(parseRoute('/autumn/read/hello?lang=en'),{world:'autumn',page:'read',slug:'hello',lang:'en'});
});
test('invalid routes stay not found, never silently cross world boundaries',()=>{
  assert.equal(parseRoute('/summer/friends').page,'404');
  assert.equal(parseRoute('/autumn/read/a/extra').page,'404');
  assert.equal(parseRoute('/winter/monitor').world,'winter');
});
test('friend ordering switches at ten and does not mutate source',()=>{
  const a=Array.from({length:10},(_,i)=>({id:String(i),createdAt:i}));
  assert.deepEqual(orderFriends(a.slice(0,9),()=>0).map(x=>x.id),a.slice(0,9).map(x=>x.id));
  assert.notDeepEqual(orderFriends(a,()=>0).map(x=>x.id),a.map(x=>x.id));
  assert.equal(a[0].id,'0');
});
test('search respects world, relevance and draft visibility',()=>{
  const rows=[{title:'Fluid',summary:'',world:'spring',status:'published'},{title:'Fluid test',world:'autumn',status:'published'},{title:'Fluid secret',world:'autumn',status:'draft'}];
  assert.deepEqual(searchEntries(rows,'Fluid','autumn').map(x=>x.title),['Fluid test']);
});

test('small friend lists sort ISO timestamps in insertion order',()=>{
 assert.deepEqual(orderFriends([{id:'later',createdAt:'2026-11-20T12:00:00Z'},{id:'earlier',createdAt:'2026-11-19T12:00:00Z'}]).map(x=>x.id),['earlier','later']);
});
test('retired guide articles are no longer readable in any world',()=>{
 for(const w of ['spring','summer','autumn','winter']) assert.equal(parseRoute(`/${w}/read/site-guide`).page,'404');
});
