import {spawn} from 'node:child_process';
import {watch,existsSync} from 'node:fs';
import {prepareSite} from './prepare-site.mjs';
await prepareSite();
const port=process.env.DEV_PORT||'4321';
const child=spawn(process.execPath,['scripts/astro.mjs','dev','--host','127.0.0.1','--port',port],{stdio:'inherit',windowsHide:true});
let timer,running=false,again=false;
async function rebuild(){if(running){again=true;return;}running=true;try{await prepareSite();console.log('Public content refreshed.');}catch(e){console.error(e.message);}finally{running=false;if(again){again=false;rebuild();}}}
const watchers=['content','compiler','worlds-site/content','worlds-site/data/knowledge','worlds-site/public','publication'].filter(existsSync).map(path=>watch(path,{recursive:true},()=>{clearTimeout(timer);timer=setTimeout(rebuild,250);}));
function close(){watchers.forEach(w=>w.close());clearTimeout(timer);child.kill();}
process.on('SIGINT',()=>{close();process.exit();});process.on('SIGTERM',()=>{close();process.exit();});child.on('exit',code=>{close();process.exit(code||0);});
