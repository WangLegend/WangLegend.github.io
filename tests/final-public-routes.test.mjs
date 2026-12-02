import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const retired=JSON.parse(await readFile(new URL('./fixtures/retired-pages.json',import.meta.url),'utf8'));
test('public output excludes all 29 retired HTML pages and guide API content',async()=>{
 for(const path of retired)await assert.rejects(access(new URL('dist'+path+'/index.html',root)),{code:'ENOENT'},path);
 const data=JSON.parse(await readFile(new URL('dist/site-data.json',root),'utf8'));
 assert.ok(data.content.every(c=>!['site-guide','site-guide-en'].includes(c.slug)));
 assert.ok(data.content.some(c=>c.slug==='tailscale-deskflow-global-proxy'),'the real technical manuscript stays public');
 for(const w of ['spring','summer','autumn','winter'])for(const slug of ['site-guide','site-guide-en'])await assert.rejects(access(new URL(`worlds-site/content/${w}/${slug}.md`,root)),{code:'ENOENT'});
});
test('generated sitemap, feeds and HTML links never advertise retired pages',async()=>{
 async function walk(folder){let list=[];for(const e of await readdir(folder,{withFileTypes:true})){const path=join(folder,e.name);if(e.isDirectory())list.push(...await walk(path));else if(/\.(html|xml)$/.test(e.name))list.push(path);}return list;}
 for(const file of await walk(fileURLToPath(new URL('dist',root)))){
  const text=await readFile(file,'utf8');
  for(const m of text.matchAll(/(?:href=["']([^"']+)|<loc>([^<]+)|<link>([^<]+))/g)){
   let path;try{path=new URL(m[1]||m[2]||m[3],'http://local').pathname.replace(/\/$/,'');}catch{continue;}
   assert.ok(!retired.includes(path),file+' links to '+path);
  }
 }
});
