import {mkdtemp,mkdir,cp,readFile,writeFile,rm,readdir,stat} from 'node:fs/promises';
import {resolve,join,dirname,basename,relative} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {backupSite} from '../scripts/backup-site.mjs';
import {checkDist,privateSourceBodies} from '../scripts/check-dist.mjs';

const runtimeCandidates=root=>[join(root,'runtime/pnpm'),join(root,'.maintenance/runtime/pnpm'),resolve(dirname(process.execPath),'../node_modules/pnpm')];
export async function findPnpm(root){
 for(const candidate of runtimeCandidates(root))try{await stat(join(candidate,'bin/pnpm.mjs'));return candidate;}catch(e){if(e.code!=='ENOENT')throw e;}
 throw Error('没有找到便携 pnpm。请先执行“01-首次准备.cmd”。');
}
async function manifest(root,folder=root,result=[]){
 for(const entry of await readdir(folder,{withFileTypes:true})){
  const path=join(folder,entry.name);
  if(entry.isSymbolicLink())throw Error('维护包不接受符号链接');
  if(entry.isDirectory())await manifest(root,path,result);
  else if(entry.isFile())result.push({path:relative(root,path).replaceAll('\\','/'),bytes:(await stat(path)).size,sha256:createHash('sha256').update(await readFile(path)).digest('hex')});
 }
 return result.sort((a,b)=>a.path.localeCompare(b.path));
}
export async function packageSite(root,kind='private'){
 if(!['private','public'].includes(kind))throw Error('无效打包类型');
 root=resolve(root);
 const stage=await mkdtemp(join(tmpdir(),'luxun-maintenance-'));
 const output=join(root,'.maintenance/exports');await mkdir(output,{recursive:true});
 const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()).replace(' ','_').replaceAll(':','-');
 const destination=join(output,`LuXun-${kind==='private'?'完整私密维护包':'公开网页'}-${stamp}.zip`);
 try{
  let source;
  if(kind==='private'){
   await backupSite(root,join(stage,'snapshot'));
   source=join(stage,'snapshot/files');
   await mkdir(join(source,'runtime'),{recursive:true});
   await cp(process.execPath,join(source,'runtime/node.exe'));
   await cp(await findPnpm(root),join(source,'runtime/pnpm'),{recursive:true});
   // Keep a ready-to-view public build as well as its maintainable sources.
   await checkDist({root:join(root,'dist'),forbiddenStrings:await privateSourceBodies(root)});
   await cp(join(root,'dist'),join(source,'dist'),{recursive:true});
   await writeFile(join(source,'PACKAGE-CONTENTS.json'),JSON.stringify({kind:'private-maintenance',runtime:process.version,createdAt:new Date().toISOString(),firstStep:'先双击 01-首次准备.cmd（首次联网安装锁定依赖），再双击 00-个站维护台.cmd。',files:await manifest(source)},null,2)+'\n');
  }else{
   await checkDist({root:join(root,'dist'),forbiddenStrings:await privateSourceBodies(root)});
   source=join(stage,'public');await cp(join(root,'dist'),source,{recursive:true});
  }
  await new Promise((done,reject)=>{
   const child=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(root,'maintenance/archive.ps1'),'-Source',source,'-Destination',destination],{windowsHide:true,stdio:'inherit'});
   child.on('error',reject);child.on('exit',code=>code===0?done():reject(Error('ZIP 压缩失败，退出码 '+code)));
  });
  const digest=createHash('sha256').update(await readFile(destination)).digest('hex');
  await writeFile(destination+'.sha256',digest+'  '+basename(destination)+'\n');
  return {path:destination,bytes:(await stat(destination)).size,sha256:digest};
 }finally{
  // Only remove the exact temp directory minted above, never a caller-provided directory.
  if(dirname(resolve(stage))!==resolve(tmpdir())||!basename(stage).startsWith('luxun-maintenance-'))throw Error('拒绝清理越界临时目录');
  await rm(stage,{recursive:true,force:true});
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const result=await packageSite(process.cwd(),process.argv[2]||'private');console.log('已生成：'+result.path+'\n大小：'+(result.bytes/1024/1024).toFixed(1)+' MiB\nSHA-256：'+result.sha256);}
 catch(e){console.error(e.message);process.exitCode=1;}
}
