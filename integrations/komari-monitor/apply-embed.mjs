import fs from 'node:fs/promises';
const base='https://83047295.xyz:2053';
const credentials=JSON.parse((await fs.readFile('E:/VPS/服务探针/管理账号-请勿公开.json','utf8')).replace(/^\uFEFF/,''));
const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:credentials.username,password:credentials.password}),signal:AbortSignal.timeout(20000)});
if(!login.ok)throw Error('Monitor login failed: '+login.status);
const cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
if(!cookie)throw Error('No authenticated monitor session');
async function rpc(method,params={}){
 const response=await fetch(base+'/api/rpc2',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(20000)});
 const result=await response.json();
 if(!response.ok||result.error)throw Error('Monitor RPC failed: '+method);
 return result.result;
}
const dir='.maintenance/komari-deploy/embed-20261123';
await fs.mkdir(dir,{recursive:true});
const settings=await rpc('admin:getSettings');
if(typeof settings.custom_body!=='string')throw Error('Missing custom body field');
const previous=settings.custom_body;
const restoring=process.argv.includes('--restore');
let next;
if(restoring){
 if(!previous.includes('<!--luxun-monitor-embed:start-->'))throw Error('Embed bridge is not installed');
 next=previous.replace(/\n?<!--luxun-monitor-embed:start-->[\s\S]*?<!--luxun-monitor-embed:end-->/g,'');
}
else {
 const script=await fs.readFile(new URL('./embed-bridge.js',import.meta.url),'utf8');
 const clean=previous.replace(/<!--luxun-monitor-embed:start-->[\s\S]*?<!--luxun-monitor-embed:end-->/g,'');
 next=clean+'\n<!--luxun-monitor-embed:start-->\n<script>\n'+script+'\n</script>\n<!--luxun-monitor-embed:end-->';
 await fs.writeFile(dir+'/before-apply.json',JSON.stringify({custom_body:previous},null,2));
}
await rpc('admin:editSettings',{custom_body:next});
const saved=await rpc('admin:getSettings');
if(saved.custom_body!==next)throw Error('Custom body verification failed');
const changed=Object.keys(settings).filter(key=>key!=='custom_body'&&!['updatedat','updated_at'].includes(key.toLowerCase())&&JSON.stringify(settings[key])!==JSON.stringify(saved[key]));
if(changed.length)throw Error('Other settings changed: '+changed.join(','));
console.log({customBodyVerified:true,otherSettingsUnchanged:true,restored:restoring});
