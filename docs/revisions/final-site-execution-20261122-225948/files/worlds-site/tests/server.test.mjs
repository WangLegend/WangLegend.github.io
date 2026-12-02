import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {rename} from 'node:fs/promises';

async function fixture(t,options={}) {
 const {createApp}=await import('../server/index.mjs');
 const dir=await mkdtemp(path.join(tmpdir(),'luxun-test-'));
 const app=createApp({dataDir:path.join(dir,'data'),contentDir:path.join(dir,'content'),publicDir:path.join(dir,'public'),distDir:path.join(dir,'dist'),...options});
 await new Promise(r=>app.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${app.address().port}`; let cookie='';
 t.after(async()=>{await new Promise(r=>app.close(r)); await rm(dir,{recursive:true,force:true});});
 async function req(url,method='GET',body,extra={}){const res=await fetch(base+url,{method,headers:{...(body?{'content-type':'application/json',origin:base}:{}),...(cookie?{cookie}:{}),...extra},body:body?JSON.stringify(body):undefined}); if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]; const raw=await res.text(); let data;try{data=res.headers.get('content-type')?.includes('application/json')?JSON.parse(raw):raw}catch{data=raw}return {status:res.status,data,headers:res.headers};}
 return {dir,app,req,base,setup:()=>req('/api/setup','POST',{password:'strong-test-password'})};
}
test('knowledge catalog is public, bodies default private and explicit public entries are readable',async t=>{
 const f=await fixture(t); await f.setup();
 assert.equal((await f.req('/api/admin/knowledge/first','PUT',{title:'知识目录',body:'PRIVATE_SENTINEL',category:'工具',tags:['笔记'],links:[]})).status,200);
 assert.equal((await f.req('/api/admin/knowledge/open','PUT',{title:'公开笔记',body:'PUBLIC_SENTINEL',visibility:'public'})).status,200);
 assert.equal((await f.req('/api/admin/knowledge/first')).data.visibility,'private');
 const backup=(await f.req('/api/admin/export')).data;
 assert.equal(backup.knowledge.length,2);
 await f.req('/api/logout','POST',{});
 const catalog=await f.req('/api/knowledge');
 assert.equal(catalog.status,200); assert.equal(catalog.data.length,2);
 assert.equal(JSON.stringify(catalog.data).includes('SENTINEL'),false);
 assert.equal((await f.req('/api/knowledge/first')).status,401);
 assert.equal((await f.req('/api/knowledge/open')).data.body,'PUBLIC_SENTINEL');
 assert.equal((await f.req('/api/admin/knowledge')).status,401);
 assert.equal((await f.req('/api/content?world=autumn')).data.length,0);
 assert.equal((await f.req('/rss/autumn.xml')).data.includes('SENTINEL'),false);
 await f.req('/api/login','POST',{password:'strong-test-password'});
 const bad=structuredClone(backup);bad.knowledge[0].slug='../escape';
 assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup:bad})).status,400);
 assert.equal((await f.req('/api/admin/knowledge/first')).data.body,'PRIVATE_SENTINEL');
 await f.req('/api/admin/knowledge/first','DELETE',{});
 assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup})).status,200);
 assert.equal((await f.req('/api/admin/knowledge/first')).data.body,'PRIVATE_SENTINEL');
 const legacy=structuredClone(backup);delete legacy.knowledge;
 assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup:legacy})).status,200);
 assert.equal((await f.req('/api/admin/knowledge/first')).data.body,'PRIVATE_SENTINEL');
 await f.req('/api/admin/knowledge/open','PUT',{title:'公开笔记',body:'PUBLIC_SENTINEL',visibility:'private'});
 const snapshot=await f.req('/knowledge.json');assert.equal(snapshot.status,200);
 assert.equal(JSON.stringify(snapshot.data).includes('SENTINEL'),false);
});
test('first setup authenticates local admin and locks setup',async t=>{const f=await fixture(t);assert.deepEqual((await f.req('/api/session')).data,{admin:false,setupRequired:true});assert.equal((await f.setup()).status,201);assert.equal((await f.req('/api/session')).data.admin,true);assert.equal((await f.setup()).status,409);assert.equal((await f.req('/api/logout','POST',{})).status,200);assert.equal((await f.req('/api/admin/export')).status,401);assert.equal((await f.req('/api/login','POST',{password:'wrong'})).status,401);assert.equal((await f.req('/api/login','POST',{password:'strong-test-password'})).status,200);});
test('comments isolate worlds, protect ownership and strip secrets',async t=>{const f=await fixture(t);const first=await f.req('/api/comments','POST',{world:'spring',name:'Reader',body:'Hello'});assert.equal(first.status,201);assert.ok(first.data.authorToken);let id=first.data.comment.id;assert.equal((await f.req('/api/comments?world=summer')).data.length,0);assert.equal((await f.req('/api/comments','POST',{world:'summer',name:'Other',body:'Cross',parentId:id})).status,400);assert.equal((await f.req('/api/comments/'+id,'PATCH',{body:'hijack'})).status,403);assert.equal((await f.req('/api/comments/'+id,'PATCH',{body:'updated'},{'x-author-token':first.data.authorToken})).status,200);const visible=(await f.req('/api/comments?world=spring')).data;assert.equal(visible[0].body,'updated');assert.equal(JSON.stringify(visible).includes('authorToken'),false);await f.setup();assert.equal((await f.req('/api/admin/comments/'+id,'DELETE',{})).status,200);});
test('content drafts stay private and RSS escapes public titles',async t=>{const f=await fixture(t);await f.setup();assert.equal((await f.req('/api/admin/content/summer/hello','PUT',{title:'A & <B>',body:'# Hello',status:'published',lang:'zh'})).status,200);await f.req('/api/admin/content/summer/draft','PUT',{title:'Secret',body:'secret',status:'draft'});assert.equal((await f.req('/api/admin/content/invalid/hello','PUT',{title:'Bad',body:''})).status,400);await f.req('/api/logout','POST',{});assert.equal((await f.req('/api/content?world=summer&lang=zh')).data.length,1);assert.equal((await f.req('/api/content/summer/draft')).status,404);assert.equal((await f.req('/api/content/summer/hello')).data.body,'# Hello');assert.match((await f.req('/rss/summer.xml')).data,/A &amp; &lt;B&gt;/);assert.equal((await f.req('/api/admin/content/summer/x','PUT',{title:'x',body:''})).status,401);});
test('subscription privacy, renewals, requests, monitoring and atomic backup restore',async t=>{const f=await fixture(t);await f.setup();const sub=await f.req('/api/admin/subscriptions','POST',{name:'Domain',plan:'annual',amount:100,currency:'CNY',account:'private@example.com',note:'private',endDate:'2027-01-01'});assert.equal(sub.status,201);await f.req('/api/admin/subscriptions/'+sub.data.id+'/renew','POST',{endDate:'2028-01-01',amount:110});const pub=(await f.req('/api/subscriptions')).data;assert.equal(pub[0].account,undefined);assert.equal(pub[0].note,undefined);const request=await f.req('/api/friend-requests','POST',{name:'Example',url:'https://example.org',description:'Site'});assert.equal(request.status,201);assert.equal((await f.req('/api/admin/friend-requests/'+request.data.id,'PATCH',{status:'approved'})).status,200);assert.equal((await f.req('/api/friends')).data.length,12);assert.deepEqual((await f.req('/api/admin/monitoring')).data.hosts,[]);assert.equal((await f.req('/api/admin/monitoring','PUT',{hosts:[{name:'Server',url:'https://example.org',status:'manual'}],note:'Manual only'})).status,200);const backup=(await f.req('/api/admin/export')).data;assert.equal(backup.version,1);assert.equal(backup.data.renewals.length,1);assert.equal(JSON.stringify(backup).includes('password'),false);const bad=structuredClone(backup);bad.content.push({world:'summer',slug:'../escape',title:'Bad',body:''});assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup:bad})).status,400);assert.deepEqual((await f.req('/api/admin/export')).data,backup);assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup})).status,200);});
test('origin enforcement, static range and private storage denial',async t=>{const f=await fixture(t);assert.equal((await f.req('/api/setup','POST',{password:'strong-test-password'},{origin:'https://evil.example'})).status,403);await mkdir(path.join(f.dir,'public','media'),{recursive:true});await writeFile(path.join(f.dir,'public','media','sound.mp3'),'0123456789');let r=await f.req('/media/sound.mp3','GET',undefined,{range:'bytes=2-5'});assert.equal(r.status,206);assert.equal(r.data,'2345');assert.equal(r.headers.get('content-range'),'bytes 2-5/10');assert.equal((await f.req('/data/site.sqlite')).status,404);});
test('reference seeds use verified original websites',async t=>{const f=await fixture(t);const links=(await f.req('/api/friends')).data;assert.equal(links.length,11);assert.ok(links.some(x=>x.url==='https://www.drleaves.icu/'));assert.ok(links.some(x=>x.url==='https://sakuraovo.site/'));assert.ok(links.every(x=>x.relation==='reference'));});
test('rate limits anonymous comments and login attempts',async t=>{const f=await fixture(t);for(let n=0;n<12;n++)assert.equal((await f.req('/api/comments','POST',{world:'spring',name:'Reader',body:'hello '+n})).status,201);assert.equal((await f.req('/api/comments','POST',{world:'winter',name:'Reader',body:'extra'})).status,429);for(let n=0;n<8;n++)assert.equal((await f.req('/api/login','POST',{password:'bad'})).status,401);assert.equal((await f.req('/api/login','POST',{password:'bad'})).status,429);});
test('rejects cyclic comment trees during import without changing state',async t=>{const f=await fixture(t);await f.setup();const a=(await f.req('/api/comments','POST',{world:'spring',name:'a',body:'a'})).data.comment;const b=(await f.req('/api/comments','POST',{world:'spring',name:'b',body:'b',parentId:a.id})).data.comment;const backup=(await f.req('/api/admin/export')).data;const changed=structuredClone(backup);changed.data.comments[0].parentId=b.id;assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup:changed})).status,400);assert.deepEqual((await f.req('/api/admin/export')).data,backup);});
test('setup accepts eight UTF8 characters and rejects shorter passwords',async t=>{const f=await fixture(t);assert.equal((await f.req('/api/setup','POST',{password:'短密码'})).status,400);assert.equal((await f.req('/api/setup','POST',{password:'八个汉字密码测试'})).status,201);const logout=await f.req('/api/logout','POST',{});assert.match(logout.headers.get('set-cookie'),/Max-Age=0/);assert.equal((await f.req('/api/login','POST',{password:'八个汉字密码测试'})).status,200);});
test('app entry reexports server factory',async()=>{assert.equal(typeof (await import('../server/app.mjs')).createApp,'function');});
test('public comment lists require an explicit world',async t=>{const f=await fixture(t);assert.equal((await f.req('/api/comments')).status,400);await f.setup();assert.equal((await f.req('/api/admin/comments')).status,200);});
test('configured HTTPS origin is exact and enables Secure cookies',async t=>{const f=await fixture(t,{publicOrigin:'https://site.example'});assert.equal((await f.setup()).status,403);const setup=await f.req('/api/setup','POST',{password:'test-password'},{origin:'https://site.example'});assert.equal(setup.status,201);assert.match(setup.headers.get('set-cookie'),/; Secure/);assert.equal((await f.req('/api/logout','POST',{}, {origin:'https://site.example.evil'})).status,403);});

test('UTF8 request bodies survive network chunk boundaries',async t=>{const f=await fixture(t);const bytes=Buffer.from(JSON.stringify({world:'spring',name:'路过',body:'中文评论'}));const split=bytes.indexOf(Buffer.from('中文'))+1;const reply=await new Promise((resolve,reject)=>{const req=http.request(f.base+'/api/comments',{method:'POST',headers:{origin:f.base,'content-type':'application/json'}},res=>{let out='';res.on('data',c=>out+=c);res.on('end',()=>resolve(JSON.parse(out)));});req.on('error',reject);req.write(bytes.subarray(0,split));setTimeout(()=>req.end(bytes.subarray(split)),15);});assert.equal(reply.comment.body,'中文评论');});
test('reapproving a request never duplicates a friend',async t=>{const f=await fixture(t);await f.setup();const r=(await f.req('/api/friend-requests','POST',{name:'Site',url:'https://example.org'})).data;for(const status of ['approved','rejected','approved'])await f.req('/api/admin/friend-requests/'+r.id,'PATCH',{status});assert.equal((await f.req('/api/friends')).data.length,12);});
test('failed first import rename rolls back transaction and next restore succeeds',async t=>{const f=await fixture(t);await f.setup();const backup=(await f.req('/api/admin/export')).data;await rename(path.join(f.dir,'content'),path.join(f.dir,'missing'));assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup})).status,500);await rename(path.join(f.dir,'missing'),path.join(f.dir,'content'));assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup})).status,200);});


test('RSS links resolve to the actual world-local reader route',async t=>{const f=await fixture(t);await f.setup();await f.req('/api/admin/content/spring/guide','PUT',{title:'Guide',body:'# Guide',status:'published'});assert.ok((await f.req('/rss/spring.xml')).data.includes(f.base+'/spring/read/guide'));});
test('private manual monitoring fields persist without pretending to be collected',async t=>{const f=await fixture(t);await f.setup();const fields={name:'My VPS',cpu:12,memory:22,disk:33,network:44,uptime:55,latency:66,expiresAt:'2027-01-01',cost:77};const r=await f.req('/api/admin/monitoring','PUT',{hosts:[fields]});assert.equal(r.data.collectorConfigured,false);for(const k of Object.keys(fields))assert.equal(r.data.hosts[0][k],fields[k]);await f.req('/api/logout','POST',{});assert.equal((await f.req('/api/admin/monitoring')).status,401);});
test('one-line notes do not require a title and content metadata round trips',async t=>{const f=await fixture(t);await f.setup();const r=await f.req('/api/admin/content/summer/short','PUT',{body:'今天也记一句。',kind:'note',category:'日常',series:'日记',revisionStatus:'持续更新',updatedAt:'2026-11-21',revisionNote:'补记',status:'published'});assert.equal(r.status,200);assert.equal(r.data.title,'今天也记一句。');assert.equal(r.data.series,'日记');assert.equal((await f.req('/api/content/summer/short')).data.revisionNote,'补记');});
test('export over 5 MiB can be restored through authenticated import',async t=>{const f=await fixture(t);await f.setup();for(let i=0;i<11;i++)assert.equal((await f.req('/api/admin/content/autumn/large'+i,'PUT',{title:'Large '+i,body:'x'.repeat(500000)})).status,200);const b=(await f.req('/api/admin/export')).data;assert.ok(Buffer.byteLength(JSON.stringify(b))>5*1024*1024);assert.equal((await f.req('/api/admin/import','POST',{confirm:true,backup:b})).status,200);assert.deepEqual((await f.req('/api/admin/export')).data,b);});

test('public subscription API returns only names while owner records remain authenticated',async t=>{
 const f=await fixture(t);await f.setup();await f.req('/api/admin/subscriptions','POST',{name:'Server renewal',amount:12345,currency:'CNY',startDate:'2026-01-01',endDate:'2026-12-01',account:'PRIVATE_ACCOUNT',note:'PRIVATE_NOTE'});
 await f.req('/api/logout','POST',{});
 assert.deepEqual((await f.req('/api/subscriptions')).data,[{name:'Server renewal'}]);
 assert.equal((await f.req('/api/admin/subscriptions')).status,401);
 await f.req('/api/login','POST',{password:'strong-test-password'});
 assert.equal((await f.req('/api/admin/subscriptions')).data[0].amount,12345);
 assert.equal((await f.req('/api/session')).data.admin,true);
});
