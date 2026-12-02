import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
export async function assertSafePreview(root){
 const {createConnection}=await import('node:net');
 const active=await new Promise(done=>{const socket=createConnection({host:'127.0.0.1',port:4321});socket.setTimeout(600);let finished=false;
  const finish=value=>{if(!finished){finished=true;socket.destroy();done(value);}};
  socket.on('connect',()=>finish(true));socket.on('timeout',()=>finish(true));socket.on('error',()=>finish(false));});
 if(!active)return;
 try{
  const response=await fetch('http://127.0.0.1:4321/__maintenance_health',{signal:AbortSignal.timeout(1000)}),value=await response.json();
  const identity=createHash('sha256').update(resolve(root).toLowerCase()).digest('hex').slice(0,20);
  if(value.identity==='luxun-public-preview-v1'&&value.root===identity)return;
 }catch{}
 throw Error('4321 有外部预览运行，请先关闭原 pnpm dev / preview 窗口，避免同时编译。');
}
export async function buildBase(root){
 const robots=await readFile(join(root,'dist/robots.txt'),'utf8');
 const sitemap=robots.match(/^Sitemap:\s*(\S+)\s*$/m)?.[1];
 if(!sitemap)throw Error('公开产物缺少 Sitemap 地址，请重新编译');
 const base=new URL(sitemap).pathname.replace(/sitemap\.xml$/,'');
 if(!/^\/(?:[A-Za-z0-9_.-]+\/)*$/.test(base))throw Error('公开产物 base 无效');
 return base;
}
export function previewPath(path,base){
 if(path==='/'&&base!=='/')return {redirect:base};
 if(!path.startsWith(base))throw Error('不在构建子路径内');
 path=path.slice(base.length-1);
 if(path.includes('\\')||path.includes('\0')||path.split('/').some(p=>p==='..'||p.startsWith('.')))throw Error('invalid path');
 if(path.endsWith('/'))return {file:path+'index.html'};
 if(!path.split('/').at(-1).includes('.'))return {redirect:(base==='/'?'':base.slice(0,-1))+path+'/'};
 return {file:path};
}
