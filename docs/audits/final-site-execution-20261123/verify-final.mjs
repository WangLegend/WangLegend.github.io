import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
const base='docs/audits/final-site-execution-20261123';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const retired=await json('tests/fixtures/retired-pages.json'),rows=[];
for(const port of [4313,4321])for(const path of retired)for(const suffix of ['', '/?lang=en', '/index.html'])for(const method of ['GET','HEAD']){
 const r=await fetch(`http://127.0.0.1:${port}${path}${suffix}`,{method,redirect:'manual'});rows.push({port,path:path+suffix,method,status:r.status,location:r.headers.get('location')});await r.body?.cancel();
}
await writeFile(base+'/retired-http.json',JSON.stringify(rows,null,2));
const httpFailures=rows.filter(r=>r.status!==404||r.location);
const snapshots=await json('docs/audits/final-site-execution-20261122-225948/database-snapshots.json');
const dbPaths=['site.sqlite','vip-manager.sqlite'];
function digestDatabase(path){const db=new DatabaseSync(path,{readOnly:true});try{const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name),out={};for(const name of tables){const items=db.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'"').all().map(r=>JSON.stringify(r,(_,v)=>typeof v==='bigint'?String(v):v)).sort();out[name]={rows:items.length,sha256:sha(items.join('\n'))};}return {integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,tables:out};}finally{db.close();}}
const databases=dbPaths.map(name=>{const baseline=digestDatabase('docs/revisions/final-site-execution-20261122-225948/databases/'+name),current=digestDatabase('worlds-site/data/'+name);return {name,baseline,current,unchanged:JSON.stringify(baseline)===JSON.stringify(current)};});
await writeFile(base+'/database-comparison.json',JSON.stringify(databases,null,2));
const assets=await json('docs/audits/final-site-execution-20261122-225948/assets-baseline.json'),assetResults=[];
for(const [key,root] of [['desktop',assets.desktopRoot],['library','assets/image-library'],['webDerivatives','worlds-site/public']])for(const item of assets[key]){
 const path=resolve(root,item.path);try{const digest=sha(await readFile(path));assetResults.push({group:key,path:item.path,unchanged:digest===item.sha256});}catch(e){assetResults.push({group:key,path:item.path,error:e.code});}
}
await writeFile(base+'/asset-comparison.json',JSON.stringify(assetResults,null,2));
const media=await json('worlds-site/public/media.json'),coverage=await json(base+'/page-coverage.json'),isolated=await json(base+'/isolated-preview.json');
const isolatedDb=digestDatabase(join(isolated.root,'data/vip-manager.sqlite'));
const summary={time:new Date().toISOString(),retiredAddresses:retired.length,httpChecks:rows.length,httpFailures: httpFailures.length,databasesUnchanged:databases.every(r=>r.unchanged),assetChecks:assetResults.length,assetFailures:assetResults.filter(r=>!r.unchanged).length,mobilePages:coverage.length,mobileOverflow:coverage.filter(r=>r.overflow).length,travelImages:media.summer.galleries.find(g=>g.id==='travel').images.length,silverImages:media.summer.galleries.find(g=>g.id==='silver').images.length,isolatedSubscriptionRows:isolatedDb.tables.subscriptions?.rows??null};
await writeFile(base+'/final-verification.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
if(httpFailures.length||summary.assetFailures||!summary.databasesUnchanged||summary.mobileOverflow)process.exitCode=1;
