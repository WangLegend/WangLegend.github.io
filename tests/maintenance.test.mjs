import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,readdir,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {listPosts,readPost,savePost,createPost} from '../maintenance/posts.mjs';
import {withTaskLock} from '../maintenance/task-lock.mjs';
import {buildBase,previewPath} from '../maintenance/preview.mjs';

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'site-maintain-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'content/posts'),{recursive:true});
  await mkdir(join(root,'worlds-site/content/autumn'),{recursive:true});
  await writeFile(join(root,'content/posts/demo.md'),'---\ntitle: 示例\nstatus: published\n---\n原文。\n');
  return root;
}
test('maintenance lists allowed manuscripts and reads their revision',async t=>{
 const root=await fixture(t),posts=await listPosts(root);
 assert.equal(posts.length,1);assert.equal(posts[0].title,'示例');
 const post=await readPost(root,posts[0].path);
 assert.match(post.revision,/^[a-f0-9]{64}$/);assert.equal(post.ir.valid,true);
});
test('maintenance save keeps history and rejects stale edits',async t=>{
 const root=await fixture(t),post=await readPost(root,'content/posts/demo.md');
 const result=await savePost(root,post.path,post.source.replace('原文。','修改。'),post.revision);
 assert.notEqual(result.revision,post.revision);
 await assert.rejects(savePost(root,post.path,'旧窗口覆盖',post.revision),/已变化/);
 assert.match(await readFile(join(root,post.path),'utf8'),/修改。/);
 const history=await readdir(join(root,'.maintenance/history'),{recursive:true});
 const snapshot=history.find(x=>x.endsWith('.md'));
 assert.match(await readFile(join(root,'.maintenance/history',snapshot),'utf8'),/原文。/);
});
test('invalid bindings cannot overwrite a working manuscript',async t=>{
 const root=await fixture(t),post=await readPost(root,'content/posts/demo.md');
 await assert.rejects(savePost(root,post.path,'{{vars.missing}}',post.revision),/校验/);
 assert.equal((await readPost(root,post.path)).revision,post.revision);
});
test('new world post is a draft and does not overwrite an existing file',async t=>{
 const root=await fixture(t),post=await createPost(root,{world:'autumn',slug:'my-post',title:'我的新帖'});
 assert.equal(post.path,'worlds-site/content/autumn/my-post.md');
 assert.equal(post.ir.frontmatter.status,'draft');assert.equal(post.ir.frontmatter.title,'我的新帖');
 const head=post.source.split('---')[1];assert.equal(JSON.parse(head).status,'draft');
 await assert.rejects(createPost(root,{world:'autumn',slug:'my-post',title:'覆盖'}),/已存在/);
});
test('private data, traversal, and external symlinks cannot be edited',async t=>{
 const root=await fixture(t);
 for(const path of ['../outside.md','worlds-site/data/knowledge/private.md','package.json','content/posts/../../private.md'])
   await assert.rejects(readPost(root,path),/路径/);
 await assert.rejects(createPost(root,{world:'autumn',slug:'../escape',title:'X'}),/标识/);
 const outside=await mkdtemp(join(tmpdir(),'maintain-outside-'));t.after(()=>rm(outside,{recursive:true,force:true}));
 await writeFile(join(outside,'private.md'),'private');
 try{await symlink(join(outside,'private.md'),join(root,'content/posts/link.md'));}
 catch(e){if(e.code==='EPERM'){t.diagnostic('Windows 禁止创建符号链接，越界参数断言仍已执行');return;}throw e;}
 await assert.rejects(readPost(root,'content/posts/link.md'),/路径|链接/);
});
test('separate maintenance entry points share an exclusive task lock',async t=>{
 const root=await fixture(t);let entered;
 const ready=new Promise(resolve=>{entered=resolve;});let release;
 const pending=withTaskLock(root,'build',async()=>{entered();await new Promise(resolve=>{release=resolve;});});
 await ready;await assert.rejects(withTaskLock(root,'package',async()=>{}),/另一个维护任务/);
 release();await pending;assert.equal(await withTaskLock(root,'test',async()=>42),42);
});
test('static preview honors the actual project base from its build',async t=>{
 const root=await fixture(t);await mkdir(join(root,'dist'));
 await writeFile(join(root,'dist/robots.txt'),'Sitemap: https://example.github.io/my-site/sitemap.xml\n');
 const base=await buildBase(root);assert.equal(base,'/my-site/');
 assert.deepEqual(previewPath('/',base),{redirect:'/my-site/'});
 assert.deepEqual(previewPath('/my-site/autumn/',base),{file:'/autumn/index.html'});
 assert.deepEqual(previewPath('/my-site/_astro/app.js',base),{file:'/_astro/app.js'});
 assert.throws(()=>previewPath('/other/autumn/',base));
 assert.throws(()=>previewPath('/my-site/.private',base));
});
