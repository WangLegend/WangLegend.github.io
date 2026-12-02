import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
const checkSlug=value=>{if(typeof value!=='string'||!(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/).test(value))invalid('Invalid knowledge slug');return value;};
export function validateKnowledge(value){
 if(!value||typeof value!=='object')invalid('Invalid knowledge entry');
 const slug=checkSlug(value.slug);
 if(typeof value.title!=='string'||!value.title.trim()||value.title.length>300)invalid('Knowledge title required');
 if(typeof value.body!=='string'||value.body.length>500000)invalid('Invalid knowledge body');
 const visibility=value.visibility??'private';if(!['private','public'].includes(visibility))invalid('Invalid knowledge visibility');
 const strings=(v,max)=>{if(v===undefined)return [];if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=='string'||x.length>120))invalid('Invalid knowledge list');return [...new Set(v.map(x=>x.trim()).filter(Boolean))];};
 const links=strings(value.links,50);links.forEach(checkSlug);
 return {slug,title:value.title.trim(),category:typeof value.category==='string'?value.category.trim().slice(0,100):'',tags:strings(value.tags,30),links,visibility,updatedAt:typeof value.updatedAt==='string'?value.updatedAt.slice(0,40):new Date().toISOString(),body:value.body};
}
export const knowledgeMetadata=({body,...metadata})=>metadata;
export function createKnowledgeStore(directory){
 fs.mkdirSync(directory,{recursive:true});
 const target=slug=>path.join(directory,checkSlug(slug)+'.md');
 function list(){return fs.readdirSync(directory).filter(name=>name.endsWith('.md')).map(name=>{
  const raw=fs.readFileSync(path.join(directory,name),'utf8'),match=raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if(!match)invalid('Invalid knowledge Markdown: '+name);
  return validateKnowledge({...JSON.parse(match[1]),slug:name.slice(0,-3),body:match[2]});
 }).sort((a,b)=>a.category.localeCompare(b.category)||a.title.localeCompare(b.title));}
 function write(value,root=directory){const entry=validateKnowledge(value),{body,slug,...meta}=entry;const file=path.join(root,slug+'.md'),temp=file+'.tmp-'+randomUUID();try{fs.writeFileSync(temp,'---\n'+JSON.stringify(meta,null,2)+'\n---\n'+body);fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}return entry;}
 function prepare(entries){
  const staging=directory+'.stage-'+randomUUID(),old=directory+'.backup-'+randomUUID();fs.mkdirSync(staging,{recursive:true});
  try{for(const entry of entries)write(entry,staging);}catch(error){fs.rmSync(staging,{recursive:true,force:true});throw error;}
  let originalMoved=false,installed=false;
  return {swap(){fs.renameSync(directory,old);originalMoved=true;fs.renameSync(staging,directory);installed=true;},rollback(){if(installed)fs.rmSync(directory,{recursive:true,force:true});if(originalMoved)fs.renameSync(old,directory);installed=false;originalMoved=false;},finish(){if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true,force:true});if(fs.existsSync(old))fs.rmSync(old,{recursive:true,force:true});}};
 }
 return {list,write,prepare,remove(slug){const file=target(slug);if(!fs.existsSync(file))throw Object.assign(new Error('Knowledge entry not found'),{status:404});fs.unlinkSync(file);}};
}
