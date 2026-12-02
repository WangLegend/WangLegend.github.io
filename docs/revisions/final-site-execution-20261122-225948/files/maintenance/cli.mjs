import {spawn} from 'node:child_process';
import {access,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,dirname,delimiter} from 'node:path';
import {createHash} from 'node:crypto';
import {withTaskLock} from './task-lock.mjs';
import {assertSafePreview} from './preview.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
// Package managers and native installers may invoke `node` by name internally.
// Always put this executable's directory first, including on a clean Windows PATH.
process.env.PATH=dirname(process.execPath)+delimiter+(process.env.PATH||'');
const action=process.argv[2]||'start';
const run=(script,args=[],cwd=root)=>new Promise((done,reject)=>{
 const child=spawn(process.execPath,[script,...args],{cwd,stdio:'inherit',windowsHide:true,env:{...process.env,ASTRO_TELEMETRY_DISABLED:'1',npm_config_manage_package_manager_versions:'false',npm_config_package_manager_strict:'false'}});
 child.on('error',reject);child.on('exit',code=>code===0?done():reject(Error('操作失败，退出码 '+code)));
});
const browser=url=>{const child=spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true});child.on('error',()=>console.log('请手动打开 '+url));child.unref();};
try{
 if(action==='install')await withTaskLock(root,action,async()=>{
  let pnpm;
  for(const candidate of [join(root,'runtime/pnpm/bin/pnpm.mjs'),join(root,'.maintenance/runtime/pnpm/bin/pnpm.mjs'),join(dirname(process.execPath),'../node_modules/pnpm/bin/pnpm.mjs')]){
   try{await access(candidate);pnpm=candidate;break;}catch{}
  }
  if(!pnpm)throw Error('未找到便携 pnpm。请使用完整维护包或重新生成维护包。');
  for(const cwd of [root,join(root,'worlds-site'),join(root,'integrations/vip-manager')])await run(pnpm,['install','--frozen-lockfile','--config.manage-package-manager-versions=false','--config.package-manager-strict=false'],cwd);
  console.log('个站与春季订阅看板依赖均准备完成。现在双击 00-个站维护台.cmd。');
 });else{
  try{await access(join(root,'node_modules/unified/package.json'));await access(join(root,'worlds-site/node_modules/vite/package.json'));}
  catch{throw Error('尚未安装依赖。请先双击 01-首次准备.cmd；首次准备需要联网。');}
  if(['build','package','public-package'].includes(action))await assertSafePreview(root);
  if(action==='build')await withTaskLock(root,action,()=>run('scripts/build-site.mjs'));
  else if(action==='test')await withTaskLock(root,action,async()=>{
   const {readdir}=await import('node:fs/promises');
   for(const folder of ['tests','worlds-site/tests'])await run('--test',['--test-isolation=none',...(await readdir(folder)).filter(f=>f.endsWith('.test.mjs')).map(f=>folder+'/'+f)]);
  });else if(action==='package'||action==='public-package')await withTaskLock(root,action,async()=>{
   if(action==='package'){
    const {createConnection}=await import('node:net');
    const active=await new Promise(resolve=>{const s=createConnection({port:4313,host:'127.0.0.1'});s.setTimeout(600);const finish=v=>{s.destroy();resolve(v);};s.on('connect',()=>finish(true));s.on('timeout',()=>finish(true));s.on('error',()=>finish(false));});
    if(active)throw Error('先关闭本地笔记后台，再制作完整私密维护包。');
   }
   await run('maintenance/package.mjs',[action==='package'?'private':'public']);
  });else if(action==='start'){
   const identity=createHash('sha256').update(root.replace(/[\\/]$/,'').toLowerCase()).digest('hex').slice(0,20);
   let existing;try{const r=await fetch('http://127.0.0.1:4322/health',{signal:AbortSignal.timeout(1000)});if(r.ok)existing=await r.json();}catch{}
   if(existing){
    if(existing.identity!=='luxun-maintenance-v1'||existing.root!==identity)throw Error('4322 已有其他维护台运行，请关闭其窗口后再启动当前目录。');
    browser('http://127.0.0.1:4322/');console.log('已打开当前项目正在运行的维护台。');
   }else{
    const {createMaintenanceServer}=await import('./server.mjs');const app=createMaintenanceServer(root);
    await new Promise((done,reject)=>{app.server.once('error',reject);app.server.listen(4322,'127.0.0.1',done);});
    await mkdir(join(root,'.maintenance'),{recursive:true});
    await writeFile(join(root,'.maintenance/last-launch.txt'),new Date().toISOString()+'\n'+root+'\n');
    console.log('维护台：http://127.0.0.1:4322/\n保持此窗口开启。关闭窗口或按 Ctrl+C 将停止本维护台管理的服务。');
    for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await app.close();process.exit();});
    if(!process.argv.includes('--no-browser'))browser('http://127.0.0.1:4322/');
   }
  }else throw Error('未知操作');
 }
}catch(e){console.error('\n'+e.message);process.exitCode=1;}
