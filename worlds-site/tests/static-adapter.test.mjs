import test from 'node:test';
import assert from 'node:assert/strict';
import {staticApi,staticMode,publicPath,routePath,publicMedia,publicIR} from '../src/static.mjs';

test('Pages transport preserves public reads, locks private notes and rejects mutations', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.__LUXUN_STATIC__ = {base:'/repo/',dataUrl:'/repo/site-data.json'};
  const requests = [];
  globalThis.fetch = async url => {requests.push(url); return {ok:true,json:async()=>({
    content:[{world:'winter',slug:'snow',status:'published',body:'Snow',ir:{blocks:[]}},{world:'winter',slug:'draft',status:'draft',body:'PRIVATE'}],
    knowledge:{directory:[{slug:'public',visibility:'public',title:'公开'},{slug:'private',title:'目录可见'}],documents:[{slug:'public',visibility:'public',body:'Public note'},{slug:'private',body:'NEVER SHOW'}]},subscriptions:[{name:'Server',amount:12345,endDate:'2026-12-01',account:'SECRET'}],friends:[]
  })};};
  try {
    assert.equal(staticMode(),true);
    assert.deepEqual(await staticApi('/api/session'),{admin:false,authenticated:false,setupRequired:false,staticMode:true});
    const list = await staticApi('/api/content?world=winter');
    assert.equal(list.length,1); assert.equal('body' in list[0],false); assert.equal('ir' in list[0],false);
    assert.equal((await staticApi('/api/content/winter/snow')).body,'Snow');
    assert.deepEqual(await staticApi('/api/content?world=spring'),[]);
    assert.deepEqual(await staticApi('/api/subscriptions'),[{name:'Server'}]);
    await assert.rejects(staticApi('/api/content/winter/draft'),/尚未发布/);
    assert.equal((await staticApi('/api/knowledge')).length,2);
    assert.equal((await staticApi('/api/knowledge/public')).body,'Public note');
    await assert.rejects(staticApi('/api/knowledge/private'),/私密/);
    for (const method of ['POST','PUT','DELETE','PATCH']) await assert.rejects(staticApi('/api/comments',{method,body:{}}),/只读/);
    await assert.rejects(staticApi('/api/comments?world=winter'),/只读/);
    await assert.rejects(staticApi('/api/admin/export'),/只读/);
    assert.deepEqual(requests,['/repo/site-data.json']);
  } finally {globalThis.fetch=previousFetch;delete globalThis.__LUXUN_STATIC__;}
});

test('base paths preserve external/hash URLs, IR literals and local mode', () => {
  assert.equal(staticMode(),false);assert.equal(publicPath('/winter'),'/winter');
  globalThis.__LUXUN_STATIC__={base:'/repo/'};
  try {
    for(const value of ['/winter/read/snow?lang=en','/media/snow.jpg'])assert.equal(publicPath(value),'/repo'+value);
    for(const value of ['https://example.com/x','//example.com/x','#section','/repo/winter'])assert.equal(publicPath(value),value);
    assert.equal(routePath('/repo/winter/read/snow?lang=en#note'),'/winter/read/snow?lang=en#note');
    assert.equal(routePath('/repository/winter'),'/repository/winter');
    assert.equal(routePath('/repo'),'/');
    assert.deepEqual(publicMedia({music:[{src:'/media/song.mp3'}]}),{music:[{src:'/repo/media/song.mp3'}]});
    assert.deepEqual(publicIR([{type:'text',value:'/literal'},{type:'image',url:'/media/a.jpg'}]),[{type:'text',value:'/literal'},{type:'image',url:'/repo/media/a.jpg'}]);
  } finally {delete globalThis.__LUXUN_STATIC__;}
});
