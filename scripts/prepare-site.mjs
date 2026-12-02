import {publicSubscriptions} from '../worlds-site/src/subscriptionPolicy.mjs';
import {vipSchedule} from '../worlds-site/server/vip-manager.mjs';
import {readFile,readdir,mkdir,writeFile,cp,rm,rename,access} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildContent} from './build-content.mjs';
import {validateKnowledge,knowledgeMetadata} from '../worlds-site/server/knowledge.mjs';
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
export async function prepareSite(root=process.cwd()){
 const documents=await buildContent(root),content=[];
 for(const ir of documents){
  const f=ir.frontmatter;if(!f.world)continue;
  const source=await readFile(join(root,ir.dependencies[0].path),'utf8');
  const body=source.replace(/^\uFEFF/,'').replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'');
  content.push({...pick(f,['title','tags','status','kind','date','lang','world','category','series','updatedAt','revisionStatus','revisionNote']),summary:f.summary||f.description||'',slug:ir.documentId.split('/').at(-1),body,ir});
 }
 const directory=join(root,'worlds-site/data/knowledge');let files=[],localKnowledge=false;
 try{files=(await readdir(directory)).filter(n=>n.endsWith('.md')).sort();localKnowledge=true;}catch(e){if(e.code!=='ENOENT')throw e;}
 const entries=[];
 for(const name of files){
  const raw=await readFile(join(directory,name),'utf8'),m=raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if(!m)throw new Error(`Invalid knowledge file: ${name}`);
  entries.push(validateKnowledge({...JSON.parse(m[1]),slug:name.slice(0,-3),body:m[2]}));
 }
 let supplied={};try{supplied=JSON.parse(await readFile(join(root,'publication/public-data.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 let subscriptions=publicSubscriptions(supplied.subscriptions||[]);
 const subscriptionManifest=join(root,'publication/subscriptions.json'),database=join(root,'worlds-site/data/site.sqlite');
 let localDatabase=false;try{await access(database);localDatabase=true;}catch(e){if(e.code!=='ENOENT')throw e;}
 if(localDatabase){
  const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(database,{readOnly:true});
  try{const row=db.prepare('SELECT value FROM kv WHERE key=?').get('state');if(!row)throw new Error('Local subscription state missing');const state=JSON.parse(row.value);if(!Array.isArray(state.subscriptions))throw new Error('Invalid local subscription state');subscriptions=publicSubscriptions(state.subscriptions);}finally{db.close();}
  subscriptions=publicSubscriptions([...subscriptions,...vipSchedule(join(root,'worlds-site/data'))]);
  await mkdir(join(root,'publication'),{recursive:true});await writeFile(subscriptionManifest+'.tmp',JSON.stringify(subscriptions,null,2)+'\n');await rename(subscriptionManifest+'.tmp',subscriptionManifest);
 }else{try{subscriptions=publicSubscriptions(JSON.parse(await readFile(subscriptionManifest,'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}}
 let knowledge={directory:entries.map(knowledgeMetadata),documents:entries.filter(x=>x.visibility==='public')};
 const manifest=join(root,'publication/knowledge.json');
 if(localKnowledge){await mkdir(join(root,'publication'),{recursive:true});await writeFile(manifest+'.tmp',JSON.stringify(knowledge,null,2)+'\n');await rename(manifest+'.tmp',manifest);}
 else {try{const snapshot=JSON.parse(await readFile(manifest,'utf8'));knowledge={directory:snapshot.directory.map(value=>knowledgeMetadata(validateKnowledge({...value,body:''}))),documents:snapshot.documents.filter(value=>value.visibility==='public').map(validateKnowledge)};}catch(e){if(e.code!=='ENOENT')throw e;}}
 const data={version:1,content,knowledge,
  friends:(supplied.friends||[]).map(x=>pick(x,['id','name','url','description','avatar','relation','createdAt'])),
  subscriptions,photos:[],updates:[]};
 const parent=join(root,'.generated');await mkdir(parent,{recursive:true});
 const stage=join(parent,`public-stage-${process.pid}`),target=join(parent,'public'),previous=join(parent,`public-old-${process.pid}`);
 await rm(stage,{recursive:true,force:true});await mkdir(stage,{recursive:true});
 try{
  for(const name of ['fonts','media','vendor','favicon.svg','media.json','records.json','CNAME']){
   try{await cp(join(root,'worlds-site/public',name),join(stage,name),{recursive:true});}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  await writeFile(join(stage,'site-data.json'),JSON.stringify(data)+'\n');
  await writeFile(join(stage,'knowledge.json'),JSON.stringify({version:1,catalog:knowledge.directory,documents:knowledge.documents})+'\n');
  let moved=false;try{await rename(target,previous);moved=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  try{await rename(stage,target);}catch(e){if(moved)await rename(previous,target);throw e;}
  if(moved)await rm(previous,{recursive:true,force:true});
 }catch(e){await rm(stage,{recursive:true,force:true});throw e;}
 const output=join(root,'src/generated/site-data.json');await writeFile(output+'.tmp',JSON.stringify(data)+'\n');await rename(output+'.tmp',output);
 return data;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{const data=await prepareSite();console.log(`Prepared ${data.content.length} world articles and ${data.knowledge.documents.length} public knowledge entries.`);}catch(e){console.error(e.message);process.exitCode=1;}}
