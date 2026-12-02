import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaintenanceServer} from '../maintenance/server.mjs';
import {once} from 'node:events';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

test('maintenance HTTP requires its local token and rejects foreign origins',async t=>{
 const {server,token}=createMaintenanceServer(process.cwd());
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(origin+'/health')).status,200);
 assert.equal((await fetch(origin+'/api/status')).status,403);
 assert.equal((await fetch(origin+'/api/status',{headers:{'x-maintenance-token':token,origin:'https://foreign.example'}})).status,403);
 const response=await fetch(origin+'/api/status',{headers:{'x-maintenance-token':token,origin}});
 assert.equal(response.status,200);assert.equal((await response.json()).identity,'luxun-maintenance-v1');
 const file=await fetch(origin+'/api/post?path=worlds-site/data/site.sqlite',{headers:{'x-maintenance-token':token}});
 assert.equal(file.status,400);
 const page=await fetch(origin+'/');assert.match(await page.text(),/LuXun/);
 assert.equal((await fetch(origin+'/',{headers:{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate'}})).status,200);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
test('input preview can load article images only from the public media directory',async t=>{
 const root=await mkdtemp(join(tmpdir(),'maintain-media-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'worlds-site/public/media'),{recursive:true});
 await writeFile(join(root,'worlds-site/public/media/example.svg'),'<svg xmlns="http://www.w3.org/2000/svg"/>');
 const app=createMaintenanceServer(root);app.server.listen(0,'127.0.0.1');await once(app.server,'listening');t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port,response=await fetch(origin+'/media/example.svg');
 assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/image\/svg/);
 assert.equal((await fetch(origin+'/worlds-site/data/site.sqlite')).status,404);
});
