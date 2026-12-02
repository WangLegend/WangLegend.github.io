import {spawn} from 'node:child_process';
import {rename,rm,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {prepareSite} from './prepare-site.mjs';
import {checkDist,privateSourceBodies} from './check-dist.mjs';
const root=process.cwd(),stage=resolve('.generated/build-stage'),dist=resolve('dist'),old=resolve('.generated/dist-previous');
try{
 await prepareSite(root);await rm(stage,{recursive:true,force:true});
 const exit=await new Promise((resolveExit,reject)=>{const child=spawn(process.execPath,['scripts/astro.mjs','build'],{stdio:'inherit',windowsHide:true,env:{...process.env,SITE_OUT_DIR:stage}});child.on('error',reject);child.on('exit',resolveExit);});
 if(exit!==0)throw new Error(`Astro build failed (${exit}); existing dist preserved.`);
 await writeFile(resolve(stage,'.nojekyll'),'');
 await checkDist({root:stage,forbiddenStrings:await privateSourceBodies(root)});
 await mkdir(resolve('.generated'),{recursive:true});await rm(old,{recursive:true,force:true});
 let moved=false;try{await rename(dist,old);moved=true;}catch(e){if(e.code!=='ENOENT')throw e;}
 try{await rename(stage,dist);}catch(e){if(moved)await rename(old,dist);throw e;}
 console.log('Verified public build promoted to dist. Previous build retained privately in .generated/dist-previous.');
}catch(e){console.error(e.message);process.exitCode=1;}
