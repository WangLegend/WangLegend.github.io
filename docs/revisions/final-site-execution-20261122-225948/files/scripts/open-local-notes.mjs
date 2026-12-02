import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../worlds-site/',import.meta.url));
const url=process.argv.includes('--spring')?'http://127.0.0.1:4313/spring/memberships':'http://127.0.0.1:4313/autumn/admin?tab=knowledge';
async function ready(){try{const r=await fetch('http://127.0.0.1:4313/api/session',{signal:AbortSignal.timeout(1500)});return r.ok&&typeof (await r.json()).setupRequired==='boolean';}catch{return false;}}
const open=()=>spawn('powershell.exe',['-NoProfile','-Command',`Start-Process '${url}'`],{stdio:'ignore',windowsHide:true});
if(await ready()){open();console.log('已打开正在运行的本地笔记入口。');}
else{
 const vipCode=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,[fileURLToPath(new URL('./build-vip-manager.mjs',import.meta.url))],{cwd:fileURLToPath(new URL('../',import.meta.url)),stdio:'inherit',windowsHide:true});p.on('error',reject);p.on('exit',resolve);});
 if(vipCode!==0)process.exit(vipCode||1);
 const code=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['node_modules/vite/bin/vite.js','build','--configLoader','native'],{cwd:root,stdio:'inherit',windowsHide:true});p.on('error',reject);p.on('exit',resolve);});
 if(code!==0)process.exit(code||1);
 const server=spawn(process.execPath,['server/app.mjs'],{cwd:root,stdio:'inherit',windowsHide:true});
 const until=Date.now()+10000;let opened=false;
 while(Date.now()<until){if(await ready()){open();opened=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
 if(!opened)console.error('服务未能启动，请查看上方错误。');
 server.on('exit',code=>process.exitCode=code||0);
}
