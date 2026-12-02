import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const children=[spawn(process.execPath,['server/app.mjs'],{cwd:root,stdio:'inherit',windowsHide:true}),spawn(process.execPath,['node_modules/vite/bin/vite.js','--configLoader','native'],{cwd:root,stdio:'inherit',windowsHide:true})];
const close=()=>children.forEach(p=>p.kill());
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{close();process.exit();});
children.forEach(p=>p.on('exit',code=>{if(code){close();process.exit(code);}}));
