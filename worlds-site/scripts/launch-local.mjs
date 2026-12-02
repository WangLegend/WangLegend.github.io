import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const url='http://127.0.0.1:4313/spring';
if(Number(process.versions.node.split('.')[0])<24)throw Error('Node.js 24 or later is required.');
if(!fs.existsSync(path.join(root,'dist/index.html')))throw Error('Build first: node node_modules/vite/bin/vite.js build');
async function available(){try{const r=await fetch('http://127.0.0.1:4313/api/session',{signal:AbortSignal.timeout(1200)});const value=await r.json();return r.ok&&typeof value.setupRequired==='boolean'&&typeof value.admin==='boolean';}catch{return false;}}
if(!await available()){
 const data=path.join(root,'data');fs.mkdirSync(data,{recursive:true});
 const out=fs.openSync(path.join(data,'server.log'),'a'),err=fs.openSync(path.join(data,'server-error.log'),'a');
 const child=spawn(process.execPath,['server/app.mjs'],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',out,err]});
 child.on('error',error=>{console.error(error.message);process.exitCode=1;});
 if(child.pid)fs.writeFileSync(path.join(data,'server.pid'),String(child.pid));
 child.unref();fs.closeSync(out);fs.closeSync(err);
 let ready=false;for(let i=0;i<30;i++){if(await available()){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
 if(!ready)throw Error('Local site did not start. Check data/server-error.log and port 4313.');
}
console.log(url);
if(!process.argv.includes('--no-browser')){
 const candidates=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles].filter(Boolean).map(p=>path.join(p,'Microsoft/Edge/Application/msedge.exe'));
 const edge=candidates.find(file=>fs.existsSync(file));
 const browser=spawn(edge||'explorer.exe',[url],{detached:true,windowsHide:true,stdio:'ignore'});
 browser.on('error',error=>{console.error('Open this URL in Edge:',url,error.message);});browser.unref();
}
