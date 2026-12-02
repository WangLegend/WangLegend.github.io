import http from 'node:http';
import {readFile,stat,realpath,readdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,join,relative,isAbsolute,extname} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ArticleBody} from '../src/components/ArticleBody.mjs';
import {listPosts,readPost,savePost,createPost,inspectSource} from './posts.mjs';
import {withTaskLock} from './task-lock.mjs';
import {buildBase,previewPath} from './preview.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.mp3':'audio/mpeg','.ogg':'audio/ogg','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8'};
export const rootIdentity=root=>createHash('sha256').update(resolve(root).toLowerCase()).digest('hex').slice(0,20);
const escape=value=>String(value).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export function createMaintenanceServer(root){
 root=resolve(root);
 const token=randomBytes(32).toString('hex');
 let job=null,preview=null,backend=null,closing=false;
 const children=new Set();
 const append=text=>{if(job)job.log=(job.log+text).slice(-40000);};
 const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self' about:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
 const json=(res,status,value)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8',...headers});res.end(JSON.stringify(value));};
 async function payload(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('请求必须为 JSON');
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>2*1024*1024)throw Error('请求太大');chunks.push(chunk);}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('无效请求');return data;
 }
 function run(script,args=[],cwd=root){return new Promise((done,reject)=>{
  const child=spawn(process.execPath,[script,...args],{cwd,windowsHide:true,env:{...process.env,ASTRO_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
  children.add(child);child.stdout.on('data',v=>append(v.toString()));child.stderr.on('data',v=>append(v.toString()));
  child.once('error',reject);child.once('exit',code=>{children.delete(child);code===0?done():reject(Error('任务退出码 '+code));});
 });}
 async function probe(port,path='/health'){
  try{return await fetch(`http://127.0.0.1:${port}${path}`,{signal:AbortSignal.timeout(1000)});}catch{return null;}
 }
 async function occupied(port){
  // A TCP probe also catches foreign non-HTTP services; no process is ever killed by port.
  const {createConnection}=await import('node:net');
  return new Promise(resolveValue=>{const socket=createConnection({port,host:'127.0.0.1'});socket.setTimeout(600);let finished=false;
   const finish=value=>{if(!finished){finished=true;socket.destroy();resolveValue(value);}};
   socket.on('connect',()=>finish(true));socket.on('timeout',()=>finish(true));socket.on('error',()=>finish(false));});
 }
 async function assertNoExternalPreview(){if(!preview&&await occupied(4321))throw Error('4321 已被其他预览占用。请先关闭原 pnpm dev / preview 窗口，再用本维护台打开预览，避免并行写入。');}
 async function serveFile(res,base,path){
  const baseReal=await realpath(base),target=await realpath(resolve(base,'.'+path));
  const rel=relative(baseReal,target);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('../')||rel.startsWith('..\\'))throw Error('资源路径越界');
  const info=await stat(target);
  if(!info.isFile())throw Error('资源不存在');
  res.writeHead(200,{'content-type':mime[extname(target)]||'application/octet-stream','cache-control':'no-cache','x-content-type-options':'nosniff'});
  const stream=createReadStream(target);stream.on('error',()=>res.destroy());stream.pipe(res);
 }
 async function startPreview(){
  if(preview)return;
  await assertNoExternalPreview();await stat(join(root,'dist/index.html'));
  const candidate=http.createServer(async(req,res)=>{
   if(req.headers.host!=='127.0.0.1:4321'){res.writeHead(403);res.end('Invalid host');return;}
   if(req.url==='/__maintenance_health'){json(res,200,{identity:'luxun-public-preview-v1',root:rootIdentity(root)});return;}
   try{
    const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1:4321').pathname);
    const location=previewPath(path,await buildBase(root));
    if(location.redirect){res.writeHead(302,{location:location.redirect});res.end();return;}
    await serveFile(res,join(root,'dist'),location.file);
   }catch{res.writeHead(404);res.end('页面未构建或不存在。请在维护台重新编译。');}
  });
  await new Promise((done,reject)=>{candidate.once('error',reject);candidate.listen(4321,'127.0.0.1',done);});preview=candidate;
  append('公开预览：http://127.0.0.1:4321'+await buildBase(root)+'\n');
 }
 async function startBackend(){
  if(backend){append('本地笔记后台已运行。\n');return;}
  if(await occupied(4313))throw Error('4313 已有服务运行，请使用原来的本地笔记窗口；本维护台不会接管或结束未知进程。');
  await run('scripts/build-vip-manager.mjs');
  await run('node_modules/vite/bin/vite.js',['build','--configLoader','native'],join(root,'worlds-site'));
  const child=spawn(process.execPath,['server/app.mjs'],{cwd:join(root,'worlds-site'),windowsHide:true,env:{...process.env,PORT:'4313',PUBLIC_ORIGIN:''},stdio:['ignore','ignore','pipe']});
  children.add(child);backend=child;
  child.stderr.on('data',v=>append(v.toString()));
  child.on('error',e=>{append(e.message);backend=null;children.delete(child);});
  child.on('exit',()=>{backend=null;children.delete(child);});
  for(let n=0;n<40;n++){
   const response=await probe(4313,'/api/session');
   if(response?.ok){const value=await response.json();if(typeof value.setupRequired==='boolean'&&typeof value.admin==='boolean'){append('笔记后台：http://127.0.0.1:4313/autumn/admin?tab=knowledge\n');return;}}
   if(!backend)break;await new Promise(r=>setTimeout(r,250));
  }
  if(backend)backend.kill();throw Error('本地后台启动失败；请检查日志和 4313 端口。');
 }
 async function launchJob(action){
  if(job?.state==='running')throw Error('已有任务运行中，请等完成后再操作');
  if(!['check','test','build','preview','backend','stop-backend','package','public-package'].includes(action))throw Error('未知维护任务');
  job={action,state:'running',log:'',startedAt:new Date().toISOString()};
  Promise.resolve().then(()=>withTaskLock(root,action,async()=>{
   if(['check','build','package','public-package'].includes(action))await assertNoExternalPreview();
   if(action==='check')await run('scripts/build-content.mjs');
   if(action==='test')for(const folder of ['tests','worlds-site/tests']){
    const files=(await readdir(join(root,folder))).filter(x=>x.endsWith('.test.mjs')).map(x=>folder+'/'+x);
    await run('--test',['--test-isolation=none',...files]);
   }
   if(action==='build')await run('scripts/build-site.mjs');
   if(action==='preview')await startPreview();
   if(action==='backend')await startBackend();
   if(action==='stop-backend'){
    if(backend){const child=backend;await new Promise(r=>{child.once('exit',r);child.kill();});append('由维护台启动的后台已停止。\n');}
    else append('维护台没有启动后台；外部窗口请自行关闭。\n');
   }
   if(action==='package'){
    if(await occupied(4313))throw Error('先停止本地笔记后台，再制作完整私密维护包，确保数据库和手稿处于同一时点。');
    await run('maintenance/package.mjs',['private']);
   }
   if(action==='public-package')await run('maintenance/package.mjs',['public']);
   job.state='success';append('\n完成。\n');
  })).catch(error=>{job.state='failed';append('\n失败：'+error.message+'\n');});
  return job;
 }
 const server=http.createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  try{
   if(req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin||(req.url.startsWith('/api/')&&req.headers['sec-fetch-site']==='cross-site')){json(res,403,{error:'只接受本站本机请求'});return;}
   const url=new URL(req.url,origin),path=url.pathname;
   if(req.method==='GET'&&path==='/health'){json(res,200,{identity:'luxun-maintenance-v1',root:rootIdentity(root)});return;}
   if(path.startsWith('/api/')&&req.headers['x-maintenance-token']!==token){json(res,403,{error:'请从维护台页面操作'});return;}
   if(req.method==='GET'&&path==='/'){
    res.writeHead(200,{'content-type':'text/html; charset=utf-8',...headers});
    res.end((await readFile(join(here,'index.html'),'utf8')).replace('__LOCAL_TOKEN__',token));return;
   }
   if(req.method==='GET'&&['/app.js','/style.css'].includes(path)){await serveFile(res,here,path);return;}
   if(req.method==='GET'&&path==='/guide'){
    res.writeHead(200,{'content-type':'text/plain; charset=utf-8',...headers});res.end(await readFile(join(root,'从这里开始.md'),'utf8'));return;
   }
   if(req.method==='GET'&&path.startsWith('/katex/')){await serveFile(res,join(root,'node_modules/katex/dist'),decodeURIComponent(path.slice(6)));return;}
   if(req.method==='GET'&&path.startsWith('/media/')){await serveFile(res,join(root,'worlds-site/public/media'),decodeURIComponent(path.slice(6)));return;}
   if(req.method==='GET'&&path==='/reading.css'){await serveFile(res,join(root,'src/styles'),'/reading.css');return;}
   if(req.method==='GET'&&path==='/api/status'){json(res,200,{identity:'luxun-maintenance-v1',root,job,preview:!!preview,previewUrl:'http://127.0.0.1:4321'+(preview?await buildBase(root):'/'),backend:!!backend});return;}
   if(req.method==='GET'&&path==='/api/posts'){json(res,200,await listPosts(root));return;}
   if(req.method==='GET'&&path==='/api/post'){json(res,200,await readPost(root,url.searchParams.get('path')));return;}
   if(req.method==='POST'&&path==='/api/validate'){
    const body=await payload(req);
    // Resolve an allowed existing file first; never use arbitrary paths for document identity.
    await readPost(root,body.path);
    const ir=inspectSource(body.path,body.source);
    const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><link rel="stylesheet" href="${origin}/reading.css"><link rel="stylesheet" href="${origin}/katex/katex.min.css"></head><body><article class="article-body"><h1>${escape(ir.frontmatter.title)}</h1>${renderToStaticMarkup(React.createElement(ArticleBody,{blocks:ir.blocks}))}</article></body></html>`;
    json(res,200,{ir,html});return;
   }
   if(req.method==='POST'&&path==='/api/save'){
    if(job?.state==='running')throw Error('维护任务运行期间暂停保存，请稍后再试');
    const body=await payload(req);json(res,200,await withTaskLock(root,'save',()=>savePost(root,body.path,body.source,body.revision)));return;
   }
   if(req.method==='POST'&&path==='/api/new'){
    if(job?.state==='running')throw Error('维护任务运行期间暂停新建');
    const body=await payload(req);json(res,201,await withTaskLock(root,'new',()=>createPost(root,body)));return;
   }
   if(req.method==='POST'&&path==='/api/job'){json(res,202,await launchJob((await payload(req)).action));return;}
   if(req.method==='POST'&&path==='/api/shutdown'){
    if(job?.state==='running')throw Error('任务正在运行，完成后才能停止维护台');
    json(res,200,{stopped:true});setTimeout(()=>close(),100);return;
   }
   json(res,404,{error:'入口不存在'});
  }catch(error){if(!res.headersSent)json(res,400,{error:error.message});else res.destroy();}
 });
 async function close(){
  if(closing)return;closing=true;
  for(const child of children)child.kill();
  if(preview)await new Promise(r=>preview.close(r));
  await new Promise(r=>server.close(r));
 }
 return {server,token,close};
}
