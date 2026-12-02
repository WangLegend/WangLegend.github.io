import {readFile,writeFile,readdir,mkdir,realpath,lstat,rename,rm} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {compile} from '../compiler/index.mjs';

const areas=['content/posts',...['spring','summer','autumn','winter'].map(w=>'worlds-site/content/'+w)];
const hash=source=>createHash('sha256').update(source).digest('hex');
const locks=new Set();
export function documentId(path){return path.startsWith('content/')?path.slice(8,-3):path.slice('worlds-site/content/'.length,-3).replace('/','/read/');}
export function inspectSource(path,source){return compile(source,{documentId:documentId(path),file:path});}
async function checkedPath(root,path,{newFile=false}={}){
 if(typeof path!=='string'||!areas.some(area=>path.startsWith(area+'/')&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}\.md$/.test(path.slice(area.length+1))))throw Error('不允许编辑此路径');
 const target=resolve(root,...path.split('/')),base=await realpath(root);
 // Check each component so both files and parent junctions cannot escape the workspace.
 let current=base;
 const parts=path.split('/');
 for(let i=0;i<parts.length;i++){
   current=join(current,parts[i]);
   if(newFile&&i===parts.length-1)break;
   if((await lstat(current)).isSymbolicLink())throw Error('稿源路径不能包含符号链接或目录联接');
 }
 const actual=await realpath(newFile?dirname(target):target),rel=relative(base,actual);
 if(isAbsolute(rel)||rel==='..'||rel.startsWith('..\\')||rel.startsWith('../'))throw Error('稿源路径越界');
 return target;
}
export async function readPost(root,path){
 const file=await checkedPath(root,path),source=await readFile(file,'utf8');
 if(Buffer.byteLength(source)>1024*1024)throw Error('手稿超过 1 MiB 限制');
 return {path,source,revision:hash(source),ir:inspectSource(path,source)};
}
export async function listPosts(root){
 const result=[];
 for(const area of areas){
  let entries;try{entries=await readdir(join(root,area),{withFileTypes:true});}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const item of entries){if(!item.isFile()||!item.name.endsWith('.md'))continue;
   const path=area+'/'+item.name,post=await readPost(root,path),meta=post.ir.frontmatter;
   result.push({path,title:meta.title||item.name,status:meta.status,date:meta.date||'',valid:post.ir.valid,url:'/'+documentId(path)+'/'});
  }
 }
 return result.sort((a,b)=>a.path.localeCompare(b.path));
}
export async function savePost(root,path,source,revision){
 if(typeof source!=='string'||Buffer.byteLength(source)>1024*1024)throw Error('手稿必须是不超过 1 MiB 的文本');
 const file=await checkedPath(root,path);
 if(locks.has(file))throw Error('该手稿正在保存，请稍后再试');
 locks.add(file);
 let temporary;
 try{
  const previous=await readPost(root,path);
  if(typeof revision!=='string'||revision!==previous.revision)throw Error('文件已变化：请先复制当前输入，再重新载入文件，避免覆盖其他编辑器的修改');
  const ir=inspectSource(path,source);
  if(!ir.valid)throw Error('校验失败，原稿未覆盖：'+ir.diagnostics.filter(d=>d.severity==='error').map(d=>`${d.position?.start?.line||'?'}行 ${d.code} ${d.message}`).join('\n'));
  const history=join(root,'.maintenance/history',hash(path).slice(0,16));
  await mkdir(history,{recursive:true});
  const stamp=new Date().toISOString().replaceAll(':','-');
  await writeFile(join(history,`${stamp}-${previous.revision.slice(0,12)}.md`),previous.source,{flag:'wx'});
  await writeFile(join(history,'path.txt'),path+'\n');
  temporary=file+'.'+randomUUID()+'.tmp';
  await writeFile(temporary,source);
  // Recheck after the history write in case an external editor saved in the meantime.
  if(hash(await readFile(file,'utf8'))!==revision)throw Error('文件已变化，请重新载入后保存');
  await rename(temporary,file);temporary=undefined;
  return readPost(root,path);
 }finally{if(temporary)await rm(temporary,{force:true});locks.delete(file);}
}
export async function createPost(root,{world,slug,title}={}){
 if(!['spring','summer','autumn','winter','example'].includes(world))throw Error('请选择四个世界之一或编译器示例');
 if(typeof slug!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(slug))throw Error('文件标识只允许英文字母、数字、下划线和连字符，最多 80 字符');
 if(typeof title!=='string'||!title.trim()||title.length>200)throw Error('标题不能为空且不能超过 200 字符');
 const area=world==='example'?'content/posts':'worlds-site/content/'+world;
 await mkdir(join(root,area),{recursive:true});
 const path=area+'/'+slug+'.md',file=await checkedPath(root,path,{newFile:true});
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const metadata={title:title.trim(),summary:'在这里填写摘要',date,status:'draft',kind:'article',lang:'zh',tags:[]};
 const source=`---\n${JSON.stringify(metadata,null,2)}\n---\n\n# 从这里开始\n\n写下这篇文章的第一段。\n\n:::note[提示]\n保存只修改本地稿源。将头部 status 改为 published 并编译后，文章才进入公开预览。\n:::\n`;
 try{await writeFile(file,source,{flag:'wx'});}catch(e){if(e.code==='EEXIST')throw Error('此文件已存在，请换一个标识');throw e;}
 return readPost(root,path);
}
