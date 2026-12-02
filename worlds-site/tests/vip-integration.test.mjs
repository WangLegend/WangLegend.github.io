import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createApp} from '../server/index.mjs';

test('local spring VIP Manager displays full amounts but manages through the autumn session',async t=>{
 if(!existsSync(new URL('../../integrations/vip-manager/dist/index.html',import.meta.url))){t.skip('local vip-manager build not present in CI');return;}
 const dir=await mkdtemp(path.join(tmpdir(),'luxun-vip-integration-'));
 for(const folder of ['data','content','public','dist'])await mkdir(path.join(dir,folder));
 const server=createApp({dataDir:path.join(dir,'data'),contentDir:path.join(dir,'content'),publicDir:path.join(dir,'public'),distDir:path.join(dir,'dist')});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:100});});
 let cookie='';
 const request=async(endpoint,body,extra={})=>{const response=await fetch(origin+endpoint,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json','X-Requested-With':'membership-dashboard'}),...(cookie?{Cookie:cookie}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});return {response,status:response.status,data:await response.json()};};
 const shell=await fetch(origin+'/spring/vip-manager/');
 if(existsSync(new URL('../../integrations/vip-manager/dist/index.html',import.meta.url))){assert.equal(shell.status,200);assert.equal(shell.headers.get('x-frame-options'),'SAMEORIGIN');assert.match(await shell.text(),/src="\/spring\/vip-manager\//);}
 else{assert.equal(shell.status,503);}
 const guest=await request('/api/vip-manager/dashboard');assert.equal(guest.status,200);assert.equal(guest.data.canManage,false);
 assert.equal((await request('/api/vip-manager/subscriptions',undefined,{'X-Site-Admin':'true',Cookie:'membership_session=forged'})).status,401);
 const setup=await request('/api/setup',{password:'isolated-test-only-password'});assert.equal(setup.status,201);cookie=setup.response.headers.get('set-cookie').split(';')[0];
 const session=await request('/api/vip-manager/auth/session');assert.equal(session.status,200);assert.equal(session.data.user.username,'site-owner');
 const empty=await request('/api/vip-manager/dashboard');assert.equal(empty.status,200);assert.equal(empty.data.canManage,true);assert.deepEqual(empty.data.items,[]);
 const item={id:randomUUID(),name:'Only a test subscription',plan:'private plan',category:'其他服务',amount:29,currency:'CNY',cycle:'monthly',customDays:30,startDate:'2026-11-01',endDate:'2026-12-01',reminderDays:3,autoRenew:false,note:'PRIVATE-NOTE-DO-NOT-EXPORT',color:'#269979',version:0,purchaseDate:'2026-11-01',fxRateToCny:1,fxRateDate:'2026-11-01',fxRateSource:'manual'};
 assert.equal((await request('/api/vip-manager/subscriptions',{action:'create',item})).status,201);
 const dashboard=await request('/api/vip-manager/dashboard');assert.equal(dashboard.data.items[0].note,item.note);
 assert.equal((await request('/api/vip-manager/subscriptions',{action:'delete',id:item.id,version:0},{Origin:'https://untrusted.example'})).status,403);
 const privateCookie=cookie;cookie='';assert.deepEqual((await request('/api/subscriptions')).data,[{name:item.name}]);
 const visible=await request('/api/vip-manager/dashboard');assert.equal(visible.data.items[0].amount,29);assert.equal(visible.data.items[0].endDate,item.endDate);assert.equal(visible.data.canManage,false);
 assert.equal((await request('/api/vip-manager/auth/login',{username:'site-owner',password:'ignored'})).status,401);
 cookie=privateCookie;assert.equal((await request('/api/vip-manager/auth/logout',{})).status,200);assert.equal((await request('/api/vip-manager/subscriptions')).status,401);
});
