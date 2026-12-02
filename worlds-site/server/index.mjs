import {publicSubscriptions} from '../src/subscriptionPolicy.mjs';
import {worlds as WORLDS,isRetiredPage} from '../../src/route-policy.mjs';
import {createVipBridge,vipSchedule,vipFrontend} from './vip-manager.mjs';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createKnowledgeStore,validateKnowledge,knowledgeMetadata} from './knowledge.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const RESTORE_LIMIT=256*1024*1024;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const hash=s=>createHash('sha256').update(s).digest('hex');
const clean=(value,max=1000)=>typeof value==='string'?value.trim().slice(0,max):'';
const id=()=>randomUUID();
const stamp=()=>new Date().toISOString();
const world=w=>{if(!WORLDS.includes(w))fail(400,'Invalid world');return w;};
const slug=s=>{if(typeof s!=='string'||!(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/).test(s))fail(400,'Invalid slug');return s;};
const safeUrl=(value,optional=false)=>{if(optional&&!value)return '';try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw 0;return u.href;}catch{fail(400,'A valid HTTP(S) URL is required');}};
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));

function contentItem(input,w,s){
 if(!input||typeof input!=='object')fail(400,'Invalid content');
 const title=clean(input.title,300)||(input.kind==='note'?clean(input.body,60):'');if(!title)fail(400,'Title required');
 if(typeof input.body!=='string'||input.body.length>500000)fail(400,'Invalid Markdown body');
 if(input.status&&!['draft','published'].includes(input.status))fail(400,'Invalid status');
 if(input.lang&&!['zh','en'].includes(input.lang))fail(400,'Invalid language');
 return {category:clean(input.category,100),series:clean(input.series,100),revisionStatus:clean(input.revisionStatus,100),updatedAt:clean(input.updatedAt,40),revisionNote:clean(input.revisionNote,2000),world:world(w),slug:slug(s),title,summary:clean(input.summary,1000),tags:Array.isArray(input.tags)?input.tags.map(t=>clean(t,60)).filter(Boolean).slice(0,20):[],status:input.status||'draft',kind:clean(input.kind,60)||'article',date:clean(input.date,40)||stamp().slice(0,10),lang:input.lang||'zh',body:input.body};
}
function friendItem(b,old={}){const v={...old,...b};if(!clean(v.name,100))fail(400,'Name required');return {id:old.id||id(),name:clean(v.name,100),url:safeUrl(v.url),description:clean(v.description,1000),avatar:safeUrl(v.avatar,true),relation:clean(v.relation,100)||'reference'};}
function subscriptionItem(b,old={}){const v={...old,...b};if(!clean(v.name,200))fail(400,'Name required');if(v.amount!==undefined&&(!Number.isFinite(Number(v.amount))||Number(v.amount)<0))fail(400,'Invalid amount');return {id:old.id||id(),name:clean(v.name,200),plan:clean(v.plan,100),amount:Number(v.amount||0),currency:clean(v.currency,10)||'CNY',startDate:clean(v.startDate,40),endDate:clean(v.endDate,40),category:clean(v.category,80),status:clean(v.status,40)||'active',note:clean(v.note,5000),account:clean(v.account,300)};}
function monitoringItem(v){if(!v||!Array.isArray(v.hosts)||v.hosts.length>100)fail(400,'Invalid hosts');return {configured:v.hosts.length>0,collectorConfigured:false,hosts:v.hosts.map(h=>({id:clean(h.id,100)||id(),name:clean(h.name,100),url:safeUrl(h.url,true),status:clean(h.status,80)||'unknown',note:clean(h.note,2000),...Object.fromEntries(['cpu','memory','disk','network','uptime','latency','cost'].map(k=>[k,h[k]==null?null:(Number.isFinite(Number(h[k]))&&Number(h[k])>=0?Number(h[k]):null)])),expiresAt:clean(h.expiresAt,40)})),note:clean(v.note,5000)};}
const SEEDS=[['GX404','https://gx404.com/'],['Divergence','https://www.drleaves.icu/'],['鸢尾花 Iris','https://sakuraovo.site/'],['Miao’s Blog','https://nyachen.cn/'],['Suffine Hub','https://www.sufine.top/'],['江木源','https://johnmuyuan.com/'],['Traveritas','https://traveritas.is-a.dev/'],['ivean','https://www.ivean.com/'],['StackTao','https://stacktao.cn/'],['Kallka','https://my-website-kallka.vercel.app/'],['life journal','https://blog.eigentime.org/']];
function emptyState(){return {comments:[],friends:SEEDS.map(([name,url])=>({id:id(),name,url,description:'单向参考链接，未声明互链关系。',avatar:'',relation:'reference'})),friendRequests:[],subscriptions:[],renewals:[],monitoring:{configured:false,collectorConfigured:false,hosts:[],note:''}};}
function publicComment(c){return pick(c,['id','world','parentId','name','body','createdAt','updatedAt']);}
function xml(s){return String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));}

export function createApp(options={}){
 const configuredOrigin=options.publicOrigin||process.env.PUBLIC_ORIGIN||'';
 const trustedOrigin=configuredOrigin?new URL(configuredOrigin).origin:'';
 const secureCookie=trustedOrigin.startsWith('https://')?'; Secure':'';
 const dataDir=path.resolve(options.dataDir||path.join(ROOT,'data'));
 const contentDir=path.resolve(options.contentDir||path.join(ROOT,'content'));
 const publicDir=path.resolve(options.publicDir||path.join(ROOT,'public'));
 const distDir=path.resolve(options.distDir||path.join(ROOT,'dist'));
 fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(contentDir,{recursive:true});
 const db=new DatabaseSync(path.join(dataDir,'site.sqlite'));
  const knowledge=createKnowledgeStore(options.knowledgeDir||path.join(dataDir,'knowledge'));
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
 const get=k=>{const row=db.prepare('SELECT value FROM kv WHERE key=?').get(k);return row?JSON.parse(row.value):null;};
 const put=(k,v)=>db.prepare('INSERT INTO kv(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,JSON.stringify(v));
 let state=get('state')||emptyState();put('state',state);
 const save=()=>put('state',state);
 const sessions=new Map(), limits=new Map();
 const vip=createVipBridge({dataDir});
 if(fs.existsSync(path.join(dataDir,'vip-manager.sqlite')))void vip.start(trustedOrigin||'http://127.0.0.1:'+String(process.env.PORT||4313)).catch(error=>console.error('Subscription service startup:',error.message));
 function throttle(key,max,period){const now=Date.now();const history=(limits.get(key)||[]).filter(t=>t>now-period);if(history.length>=max)fail(429,'Too many requests; try again later');history.push(now);limits.set(key,history);if(limits.size>10000)for(const [k,v] of limits)if(v.at(-1)<now-3600000)limits.delete(k);}
 function listContent(all=false){const out=[];for(const w of WORLDS){const dir=path.join(contentDir,w);if(!fs.existsSync(dir))continue;for(const name of fs.readdirSync(dir)){if(!name.endsWith('.md'))continue;try{const raw=fs.readFileSync(path.join(dir,name),'utf8');const match=raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);if(!match)continue;const item=contentItem({...JSON.parse(match[1]),body:match[2]},w,name.slice(0,-3));if(all||item.status==='published')out.push(item);}catch{ /* A malformed document is omitted, never executed. */ }}}return out.sort((a,b)=>b.date.localeCompare(a.date));}
 function writeContent(item,dir=contentDir){const folder=path.join(dir,item.world);fs.mkdirSync(folder,{recursive:true});const {body,world:w,slug:s,...meta}=item;const dest=path.join(folder,s+'.md');const temp=dest+'.tmp-'+id();try{fs.writeFileSync(temp,'---\n'+JSON.stringify(meta,null,2)+'\n---\n'+body);fs.renameSync(temp,dest);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
 function validateBackup(b){
  if(!b||b.version!==1||!b.data||!Array.isArray(b.content))fail(400,'Invalid backup version');
  for(const k of ['comments','friends','friendRequests','subscriptions','renewals'])if(!Array.isArray(b.data[k])||b.data[k].length>100000)fail(400,'Invalid backup data');
  const content=b.content.map(c=>contentItem(c,c.world,c.slug));const unique=new Set();for(const c of content){const key=c.world+'/'+c.slug;if(unique.has(key))fail(400,'Duplicate document');unique.add(key);}
  const checkedId=v=>{if(typeof v!=='string'||!(/^[a-zA-Z0-9_-]{1,100}$/).test(v))fail(400,'Invalid record ID');return v;};
  const comments=b.data.comments.map(c=>{if(!clean(c.name,100)||!clean(c.body,5000)||typeof c.tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(c.tokenHash))fail(400,'Invalid comment');return {id:checkedId(c.id),world:world(c.world),parentId:c.parentId?checkedId(c.parentId):null,name:clean(c.name,100),body:clean(c.body,5000),tokenHash:c.tokenHash,createdAt:clean(c.createdAt,40),updatedAt:clean(c.updatedAt,40)};});
  for(const c of comments)if(c.parentId&&!comments.some(p=>p.id===c.parentId&&p.world===c.world&&p.id!==c.id))fail(400,'Invalid comment parent');
  const commentMap=new Map(comments.map(c=>[c.id,c]));const complete=new Set();for(const c of comments){let current=c;const chain=new Set();while(current&&!complete.has(current.id)){if(chain.has(current.id))fail(400,'Cyclic comment tree');chain.add(current.id);current=commentMap.get(current.parentId);}for(const key of chain)complete.add(key);}
  const friends=b.data.friends.map(c=>({...friendItem(c),id:checkedId(c.id)}));
  const subscriptions=b.data.subscriptions.map(c=>({...subscriptionItem(c),id:checkedId(c.id)}));
  const friendRequests=b.data.friendRequests.map(c=>{if(!['pending','approved','rejected'].includes(c.status))fail(400,'Invalid request');return {...friendItem(c),id:checkedId(c.id),status:c.status,createdAt:clean(c.createdAt,40)};});
  const renewals=b.data.renewals.map(r=>{if(!subscriptions.some(s=>s.id===r.subscriptionId)||!Number.isFinite(r.amount)||r.amount<0)fail(400,'Invalid renewal');return {id:checkedId(r.id),subscriptionId:r.subscriptionId,amount:r.amount,endDate:clean(r.endDate,40),createdAt:clean(r.createdAt,40)};});
  for(const array of [comments,friends,subscriptions,friendRequests,renewals])if(new Set(array.map(r=>r.id)).size!==array.length)fail(400,'Duplicate record ID');
  const entries=b.knowledge===undefined?knowledge.list():b.knowledge;if(!Array.isArray(entries)||entries.length>10000)fail(400,'Invalid knowledge backup');const checkedKnowledge=entries.map(validateKnowledge);if(new Set(checkedKnowledge.map(entry=>entry.slug)).size!==checkedKnowledge.length)fail(400,'Duplicate knowledge slug');
  return {content,knowledge:checkedKnowledge,data:{comments,friends,subscriptions,friendRequests,renewals,monitoring:monitoringItem(b.data.monitoring)}};
 }
 const server=http.createServer(async(req,res)=>{
  const send=(status,value,headers={})=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers});res.end(typeof value==='string'&&headers['content-type']?value:JSON.stringify(value));};
  try{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
   const host=req.headers.host||'';if(!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host))fail(403,'Local host required');
   const u=new URL(req.url,'http://'+host);let p;try{p=decodeURIComponent(u.pathname);}catch{fail(400,'Invalid path');}if(p.includes('\\')||p.includes('\0')||p.split('/').some(x=>x==='..'||x==='.'||x.startsWith('.')))fail(400,'Invalid path');
   const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('luxun_session='))?.slice(14);const session=cookie&&sessions.get(cookie);const admin=!!(session&&session>Date.now());if(cookie&&!admin)sessions.delete(cookie);
   if(p.startsWith('/api/vip-manager/'))return await vip.handle(req,res,{admin,origin:trustedOrigin||'http://'+host,logout:()=>{if(cookie)sessions.delete(cookie);res.setHeader('set-cookie','luxun_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+secureCookie);}});
   if(p==='/spring/vip-manager'||p.startsWith('/spring/vip-manager/')){
    if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed');
    const relative=p.slice('/spring/vip-manager'.length).replace(/^\//,'')||'index.html';
    const candidate=path.resolve(vipFrontend,relative);if(!candidate.startsWith(vipFrontend+path.sep))fail(400,'Invalid path');
    if(!fs.existsSync(candidate)||!fs.statSync(candidate).isFile())fail(503,'Subscription dashboard needs a local build');
    const ext=path.extname(candidate),type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.jpg':'image/jpeg','.woff2':'font/woff2'}[ext]||'application/octet-stream';
    res.setHeader('X-Frame-Options','SAMEORIGIN');res.writeHead(200,{'content-type':type,'cache-control':'no-cache'});if(req.method==='HEAD')res.end();else fs.createReadStream(candidate).pipe(res);return;
   }
   const mutation=!['GET','HEAD','OPTIONS'].includes(req.method);let body={};
   if(mutation){if(req.headers.origin!==(trustedOrigin||'http://'+host))fail(403,'Same-origin request required');if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON content type required');const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>(admin&&p==='/api/admin/import'?RESTORE_LIMIT:5*1024*1024))fail(413,'Body too large');chunks.push(chunk);}const raw=Buffer.concat(chunks).toString('utf8');try{body=JSON.parse(raw||'{}');}catch{fail(400,'Invalid JSON');}if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'JSON object required');}
   const mustAdmin=()=>{if(!admin)fail(401,'Administrator login required');};
   const startSession=()=>{const token=randomBytes(32).toString('hex');sessions.set(token,Date.now()+12*3600000);res.setHeader('set-cookie',`luxun_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secureCookie}`);};
   if(p==='/api/session'&&req.method==='GET')return send(200,{admin,setupRequired:!get('auth')});
   if(p==='/api/setup'&&req.method==='POST'){
    if(get('auth'))fail(409,'Administrator already configured');if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))fail(403,'Local setup only');if(typeof body.password!=='string'||Array.from(body.password).length<8||body.password.length>200)fail(400,'Use a password between 8 and 200 characters');const salt=randomBytes(16).toString('hex');put('auth',{salt,digest:scryptSync(body.password,salt,64).toString('hex')});startSession();return send(201,{admin:true});
   }
   if(p==='/api/login'&&req.method==='POST'){throttle('login:'+req.socket.remoteAddress,8,15*60000);const auth=get('auth');if(!auth||typeof body.password!=='string'||body.password.length>200)fail(401,'Invalid password');if(!timingSafeEqual(scryptSync(body.password,auth.salt,64),Buffer.from(auth.digest,'hex')))fail(401,'Invalid password');startSession();return send(200,{admin:true});}
   if(p==='/api/logout'&&req.method==='POST'){if(cookie)sessions.delete(cookie);res.setHeader('set-cookie','luxun_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+secureCookie);return send(200,{admin:false});}
   if(p.startsWith('/api/admin/'))mustAdmin();
   if((p==='/api/knowledge'||p==='/api/admin/knowledge')&&req.method==='GET')return send(200,knowledge.list().map(knowledgeMetadata));
   if(p==='/knowledge.json'&&req.method==='GET'){const entries=knowledge.list();return send(200,{version:1,catalog:entries.map(knowledgeMetadata),documents:entries.filter(entry=>entry.visibility==='public')});}
   const knowledgeMatch=p.match(/^\/api\/(admin\/)?knowledge\/([^/]+)$/);
   if(knowledgeMatch){const key=knowledgeMatch[2];if(req.method==='GET'){const entry=knowledge.list().find(item=>item.slug===key);if(!entry)fail(404,'Knowledge entry not found');if(entry.visibility!=='public')mustAdmin();return send(200,entry);}if(knowledgeMatch[1]){mustAdmin();if(req.method==='PUT')return send(200,knowledge.write({...body,slug:key,updatedAt:stamp()}));if(req.method==='DELETE'){knowledge.remove(key);return send(200,{deleted:true});}}}
   if(p==='/api/content'&&req.method==='GET'){const w=world(u.searchParams.get('world')||'summer');return send(200,listContent(admin).filter(c=>c.world===w&&(!u.searchParams.get('lang')||c.lang===u.searchParams.get('lang'))).map(c=>{const {body,...m}=c;return m;}));}
   let m=p.match(/^\/api\/(admin\/)?content\/([^/]+)\/([^/]+)$/);
   if(m){const w=world(m[2]),s=slug(m[3]);if(req.method==='GET'){const item=listContent(admin).find(c=>c.world===w&&c.slug===s);if(!item)fail(404,'Content not found');return send(200,item);}if(m[1]){mustAdmin();if(req.method==='PUT'){const item=contentItem(body,w,s);writeContent(item);return send(200,item);}if(req.method==='DELETE'){const file=path.join(contentDir,w,s+'.md');if(!fs.existsSync(file))fail(404,'Content not found');fs.unlinkSync(file);return send(200,{deleted:true});}}}
   if((p==='/api/comments'||p==='/api/admin/comments')&&req.method==='GET'){const w=u.searchParams.get('world');if(!w&&p==='/api/comments')fail(400,'World query required');if(w)world(w);return send(200,state.comments.filter(c=>!w||c.world===w).map(publicComment));}
   if(p==='/api/comments'&&req.method==='POST'){throttle('comment:'+req.socket.remoteAddress,12,60000);const w=world(body.world);const name=clean(body.name,100),text=clean(body.body,5000);if(!name||!text)fail(400,'Name and body required');if(body.parentId&&!state.comments.some(c=>c.id===body.parentId&&c.world===w))fail(400,'Parent must belong to the same world');const token=randomBytes(32).toString('hex');const c={id:id(),world:w,parentId:body.parentId||null,name,body:text,createdAt:stamp(),updatedAt:stamp(),tokenHash:hash(token)};state.comments.push(c);save();return send(201,{comment:publicComment(c),authorToken:token});}
   m=p.match(/^\/api\/(admin\/)?comments\/([^/]+)$/);if(m&&['PATCH','DELETE'].includes(req.method)){const c=state.comments.find(c=>c.id===m[2]);if(!c)fail(404,'Comment not found');if(!admin&&hash(String(req.headers['x-author-token']||''))!==c.tokenHash)fail(403,'Comment ownership required');if(req.method==='PATCH'){if(!clean(body.body,5000))fail(400,'Body required');c.body=clean(body.body,5000);c.updatedAt=stamp();save();return send(200,publicComment(c));}const remove=new Set([c.id]);let count;do{count=remove.size;for(const row of state.comments)if(remove.has(row.parentId))remove.add(row.id);}while(count!==remove.size);state.comments=state.comments.filter(c=>!remove.has(c.id));save();return send(200,{deleted:true});}
   if(p==='/api/friends'&&req.method==='GET')return send(200,state.friends);
   if(p==='/api/friend-requests'&&req.method==='POST'){throttle('friend:'+req.socket.remoteAddress,5,3600000);const item={...friendItem(body),status:'pending',createdAt:stamp()};state.friendRequests.push(item);save();return send(201,item);}
   if(p==='/api/admin/friend-requests'&&req.method==='GET')return send(200,state.friendRequests);
   m=p.match(/^\/api\/admin\/friend-requests\/([^/]+)$/);if(m&&req.method==='PATCH'){const c=state.friendRequests.find(c=>c.id===m[1]);if(!c)fail(404,'Request not found');let status=body.status==='approve'?'approved':body.status;if(!['pending','approved','rejected'].includes(status))fail(400,'Invalid status');if(status==='approved'&&!state.friends.some(f=>f.url===c.url))state.friends.push(friendItem(c));c.status=status;save();return send(200,c);}
   if(p==='/api/subscriptions'&&req.method==='GET')return send(200,publicSubscriptions([...state.subscriptions,...vipSchedule(dataDir)]));
   if(p==='/api/admin/subscriptions'&&req.method==='GET')return send(200,[...state.subscriptions,...vipSchedule(dataDir)]);
   for(const [resource,key,validator] of [['friends','friends',friendItem],['subscriptions','subscriptions',subscriptionItem]]){
    if(p==='/api/admin/'+resource){if(req.method==='GET')return send(200,state[key]);if(req.method==='POST'){const c=validator(body);state[key].push(c);save();return send(201,c);}}
    const match=p.match(new RegExp('^/api/admin/'+resource+'/([^/]+)$'));if(match&&['PATCH','DELETE'].includes(req.method)){const idx=state[key].findIndex(c=>c.id===match[1]);if(idx<0)fail(404,'Record not found');if(req.method==='PATCH'){const c=validator(body,state[key][idx]);state[key][idx]=c;save();return send(200,c);}state[key].splice(idx,1);if(key==='subscriptions')state.renewals=state.renewals.filter(r=>r.subscriptionId!==match[1]);save();return send(200,{deleted:true});}
   }
   m=p.match(/^\/api\/admin\/subscriptions\/([^/]+)\/renew$/);if(m&&req.method==='POST'){const s=state.subscriptions.find(s=>s.id===m[1]);if(!s)fail(404,'Subscription not found');if(!clean(body.endDate,40)||!Number.isFinite(Number(body.amount))||Number(body.amount)<0)fail(400,'End date and amount required');const renewal={id:id(),subscriptionId:s.id,endDate:clean(body.endDate,40),amount:Number(body.amount),createdAt:stamp()};s.endDate=renewal.endDate;s.amount=renewal.amount;state.renewals.push(renewal);save();return send(201,{subscription:s,renewal});}
   if(p==='/api/admin/monitoring'){if(req.method==='GET')return send(200,state.monitoring);if(req.method==='PUT'){state.monitoring=monitoringItem(body);save();return send(200,state.monitoring);}}
   if(p==='/api/admin/export'&&req.method==='GET'){const backup={version:1,data:state,content:listContent(true),knowledge:knowledge.list()};if(Buffer.byteLength(JSON.stringify({confirm:true,backup}))>RESTORE_LIMIT)fail(413,'Backup exceeds 256 MiB; use an offline copy of data and content folders');return send(200,backup);}
   if(p==='/api/admin/import'&&req.method==='POST'){
    if(body.confirm!==true)fail(400,'Explicit confirmation required');const checked=validateBackup(body.backup);const staging=contentDir+'.stage-'+id(),old=contentDir+'.backup-'+id();fs.mkdirSync(staging,{recursive:true});const knowledgeSwap=knowledge.prepare(checked.knowledge);let swapped=false;
    try{for(const c of checked.content)writeContent(c,staging);db.exec('BEGIN IMMEDIATE');try{fs.renameSync(contentDir,old);fs.renameSync(staging,contentDir);swapped=true;knowledgeSwap.swap();put('state',checked.data);db.exec('COMMIT');state=checked.data;}catch(e){db.exec('ROLLBACK');knowledgeSwap.rollback();if(swapped)fs.rmSync(contentDir,{recursive:true,force:true});if(fs.existsSync(old))fs.renameSync(old,contentDir);throw e;}if(fs.existsSync(old))fs.rmSync(old,{recursive:true,force:true});}finally{knowledgeSwap.finish();if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true,force:true});}return send(200,{imported:true});
   }
   m=p.match(/^\/rss\/(spring|summer|autumn|winter)\.xml$/);if(m&&req.method==='GET'){const items=listContent().filter(c=>c.world===m[1]);return send(200,'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>'+xml(m[1])+'</title><link>'+xml(trustedOrigin||'http://'+host)+'</link><description>Personal site feed</description>'+items.map(c=>'<item><title>'+xml(c.title)+'</title><link>'+xml((trustedOrigin||'http://'+host)+'/'+c.world+'/read/'+c.slug)+'</link><guid>'+xml(c.world+'/'+c.slug)+'</guid><description>'+xml(c.summary)+'</description></item>').join('')+'</channel></rss>',{'content-type':'application/rss+xml; charset=utf-8'});}
   if(p.startsWith('/api/'))fail(404,'Endpoint not found');
   if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed');
   if(isRetiredPage(p))fail(404,'Not found');
   if(/^\/(data|server|content|tests|node_modules)(\/|$)/.test(p))fail(404,'Not found');
   let file;for(const root of [distDir,publicDir]){const candidate=path.resolve(root,'.'+p);if(candidate.startsWith(root+path.sep)&&fs.existsSync(candidate)&&fs.statSync(candidate).isFile()){const real=fs.realpathSync(candidate),base=fs.realpathSync(root);if(real.startsWith(base+path.sep)){file=candidate;break;}}}
   if(!file&&!path.extname(p)&&fs.existsSync(path.join(distDir,'index.html')))file=path.join(distDir,'index.html');if(!file)fail(404,'Not found');
   const ext=path.extname(file).toLowerCase();const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.woff2':'font/woff2','.ttf':'font/ttf'}[ext]||'application/octet-stream';
   const size=fs.statSync(file).size;let start=0,end=size-1,status=200;const range=req.headers.range;if(range){const r=range.match(/^bytes=(\d*)-(\d*)$/);if(!r||(!r[1]&&!r[2]))fail(416,'Invalid range');if(!r[1])start=Math.max(0,size-Number(r[2]));else start=Number(r[1]);end=r[1]&&r[2]?Math.min(Number(r[2]),size-1):size-1;if(start>=size||start>end){res.setHeader('Content-Range','bytes */'+size);fail(416,'Unsatisfiable range');}status=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);}
   res.writeHead(status,{'content-type':type,'accept-ranges':'bytes','content-length':Math.max(0,end-start+1),'cache-control':ext==='.html'?'no-cache':'public, max-age=3600'});if(req.method==='HEAD'||!size)return res.end();fs.createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);
  }catch(error){if(!res.headersSent)send(error.status||500,{error:error.status?error.message:'Internal server error'});else res.destroy();}
 });
 server.on('close',()=>{vip.close();db.close();});return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const app=createApp();const port=Number(process.env.PORT||4313);app.listen(port,'127.0.0.1',()=>console.log(`Local site: http://127.0.0.1:${port}`));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.close(()=>process.exit(0)));
}


