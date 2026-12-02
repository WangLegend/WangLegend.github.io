import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../integrations/vip-manager/',import.meta.url));
const local=createRequire(join(root,'frontend/package.json'));
const palettes=JSON.parse(await readFile(new URL('../worlds-site/src/artwork-palettes.json',import.meta.url),'utf8'));
const backdrop=palettes['/media/spring/library/74070895c33aa6bc.webp'];
const run=(args,cwd=root)=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{cwd,stdio:'inherit',windowsHide:true,env:{...process.env,VITE_SITE_DASHBOARD_TITLE:'陆循的会员看板',VITE_SITE_DASHBOARD_BACKGROUND:backdrop.back,VITE_SITE_DASHBOARD_FOREGROUND:backdrop.ink,VITE_API_BASE_URL:'/api/vip-manager',VITE_SITE_AUTH_URL:'/autumn/admin?returnTo=%2Fspring%2Fmemberships'}});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('VIP Manager build failed: '+code)));});
await run([join(root,'node_modules/typescript/bin/tsc'),'-p','frontend/tsconfig.json']);
await run([join(dirname(local.resolve('vite/package.json')),'bin/vite.js'),'build','--configLoader','native','--base','/spring/vip-manager/'],join(root,'frontend'));
const html=join(root,'frontend/dist/index.html');let text=await readFile(html,'utf8');text=text.replace(/(src|href)="\/(?!spring\/vip-manager\/)([^"\n]+)"/g,'$1="/spring/vip-manager/$2"');await writeFile(html,text);
// This directory is retained in complete maintenance packages (unlike transient dist).
await mkdir(join(root,'frontend/site-dist'),{recursive:true});
await cp(join(root,'frontend/dist'),join(root,'frontend/site-dist'),{recursive:true});
console.log('VIP Manager ready at /spring/vip-manager/');
