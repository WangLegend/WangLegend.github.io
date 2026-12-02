import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseRoute} from '../src/domain.mjs';
import {createApp} from '../server/index.mjs';
const retired=JSON.parse(await readFile(new URL('../../tests/fixtures/retired-pages.json',import.meta.url),'utf8'));
test('all 29 retired pages resolve to 404, including trailing slash, language and fragment',()=>{
 assert.equal(retired.length,29);
 for(const path of retired)for(const suffix of ['', '/', '?lang=en', '/?lang=en#old'])assert.equal(parseRoute(path+suffix).page,'404',path+suffix);
});
test('retired HTTP GET and HEAD reject old HTML before the SPA fallback, without redirects',async t=>{
 const root=await mkdtemp(join(tmpdir(),'retired-pages-'));
 const dirs=Object.fromEntries(['data','content','public','dist'].map(n=>[n,join(root,n)]));
 for(const p of Object.values(dirs))await mkdir(p,{recursive:true});
 await writeFile(join(dirs.dist,'index.html'),'SPA');
 for(const p of retired){await mkdir(join(dirs.dist,p),{recursive:true});await writeFile(join(dirs.dist,p,'index.html'),'OLD HTML');}
 const app=createApp({dataDir:dirs.data,contentDir:dirs.content,publicDir:dirs.public,distDir:dirs.dist});
 await new Promise(done=>app.listen(0,'127.0.0.1',done));
 t.after(async()=>{await new Promise(done=>app.close(done));await rm(root,{recursive:true,force:true});});
 const origin=`http://127.0.0.1:${app.address().port}`;
 for(const p of retired)for(const suffix of ['','/?lang=en','/index.html'])for(const method of ['GET','HEAD']){
  const r=await fetch(origin+p+suffix,{method,redirect:'manual'});assert.equal(r.status,404,method+' '+p+suffix);assert.equal(r.headers.get('location'),null);await r.body?.cancel();
 }
 for(const p of ['/spring/archive','/summer/archive','/autumn/projects','/winter/archive','/autumn/admin','/spring/tools','/winter/notes'])assert.equal((await fetch(origin+p)).status,200,p);
 assert.equal((await fetch(origin+'/api/session')).status,200);
});
test('real manuscripts remain routable in every world',()=>{
 for(const w of ['spring','summer','autumn','winter'])assert.equal(parseRoute('/'+w+'/read/real-manuscript?lang=en').page,'read');
 for(const p of ['/autumn/about','/autumn/guide','/autumn/credits','/autumn/admin','/spring/memberships','/spring/monitor','/summer/photos','/winter/notes'])assert.notEqual(parseRoute(p).page,'404',p);
});
