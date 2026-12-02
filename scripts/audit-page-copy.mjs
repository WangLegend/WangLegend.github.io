import {readFile,writeFile,readdir,mkdir,access} from 'node:fs/promises';
import {resolve,join,relative,basename} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {compile} from '../compiler/index.mjs';
const root=process.cwd(),audit=join(root,'docs/audits/copy-20261122');
const require=createRequire(import.meta.url);
const parserFolder=(await readdir(join(root,'node_modules/.pnpm'))).find(name=>name.startsWith('@babel+parser@'));
const {parse}=require(join(root,'node_modules/.pnpm',parserFolder,'node_modules/@babel/parser/lib/index.js'));
const cjk=s=>/[\u3400-\u9fff]/.test(s),normalize=s=>s.replace(/\s+/g,' ').trim();
const digest=s=>createHash('sha256').update(s).digest('hex');
const scopes={Spring:'春季首页',Summer:'夏季首页及翻页背面',Winter:'冬季首页',AutumnFilm:'秋季首页',SummerAtmosphere:'夏季画廊与角色氛围空间',Memberships:'春季订阅页（访客/本人）',SpringReminders:'春季本人到期提醒',Monitor:'春季服务器探针',Tools:'春季工具入口',Friends:'秋季友链',Knowledge:'秋季知识库',KnowledgeAdmin:'秋季管理 / 知识库',Header:'共用 / 顶部导航',Footer:'共用 / 页脚',Music:'共用 / 播放器',App:'共用 / 世界切换与草稿提示',Empty:'共用 / 空状态',Status:'共用 / 加载与错误',Notice:'共用 / 消息',Lightbox:'共用 / 图片预览',About:'四世界关于页',Guestbook:'四世界留言页',ContentIndex:'文章、项目、归档与碎碎念列表',Reader:'四世界文章阅读页',Search:'四世界搜索页',Information:'四世界说明、更新与致谢页',PublicPage:'共用 / 页面分发与404',Admin:'秋季管理 / 登录与模块导航',DraftShelf:'秋季管理 / 本机草稿',useDraftEditor:'秋季管理 / 草稿编辑',ContentAdmin:'秋季管理 / 文字',ContentWorld:'秋季管理 / 文字',CommentAdmin:'秋季管理 / 留言',CommentWorld:'秋季管理 / 留言',FriendAdmin:'秋季管理 / 友链',MembershipAdmin:'秋季管理 / 周期性支出',MonitorAdmin:'秋季管理 / 探针',MediaAdmin:'秋季管理 / 素材',BackupAdmin:'秋季管理 / 备份与恢复',WorldSelect:'秋季管理 / 世界选择',useAdminText:'共用 / 后台翻译',langKnowledge:'秋季管理 / 模块名称'};
const routes={Spring:'/spring',Summer:'/summer',Winter:'/winter',AutumnFilm:'/autumn',SummerAtmosphere:'/summer/photos',Memberships:'/spring/memberships',SpringReminders:'/spring',Monitor:'/spring/monitor',Tools:'/spring/tools',Friends:'/autumn/friends',Knowledge:'/autumn/knowledge',KnowledgeAdmin:'/autumn/admin?tab=knowledge',About:'/{world}/about',Guestbook:'/{world}/guestbook',ContentIndex:'/{world}/archive；/autumn/articles；/autumn/projects；/winter/notes',Reader:'/{world}/read/{slug}',Search:'/{world}/search',Information:'/{world}/guide、updates、credits',Admin:'/autumn/admin',MembershipAdmin:'/autumn/admin?tab=members'};
scopes.AutumnSecret='秋季隐藏彩蛋（发现、小游戏与片段）';routes.AutumnSecret='/autumn（双击顶部世界名称，或聚焦后快速按两次Enter）';
scopes.AutumnMoments='秋季留言页 / 日常图像片刻';routes.AutumnMoments='/autumn/guestbook';
scopes['Admin 配置']='共用 / 后台翻译与接口消息';scopes['Pages 配置']='共用 / 页面标题配置';
const entries=[],findings=[],files=[];
for(const directory of ['worlds-site/src','worlds-site/server','src/components','src/layouts','src/pages']){
 for(const file of await readdir(join(root,directory),{recursive:true}))if(/\.(?:jsx|mjs|astro)$/.test(file))files.push(join(directory,file).replaceAll('\\','/'));
}
files.push('src/feed.mjs');
const fileHashes={};
for(const file of files){
 const source=await readFile(join(root,file),'utf8');fileHashes[file]=digest(source);
 if(file.endsWith('.astro')){
  const body=source.replace(/^---[\s\S]*?---/,'');
  for(const match of body.matchAll(/>([^<>{}]*[\u3400-\u9fff][^<>{}]*)</g)){const text=normalize(match[1]);if(text)add(file,'Astro 页面外壳','固定文字',text,'',source.indexOf(match[1]));}
  for(const match of source.matchAll(/(['"])([^'"\r\n<>{}]*[\u3400-\u9fff][^'"\r\n<>{}]*)\1/g))add(file,'Astro 页面外壳','属性/条件与页面元信息',match[2],'',match.index);
  continue;
 }
 const tree=parse(source,{sourceType:'module',plugins:['jsx']});
 const translations=new Map(),navEnglish=new Map(),routeKeys=new Set(['about','friends','guestbook','notes','photos','articles','projects','archive','tools','memberships','monitor','knowledge']);
 function literal(node){if(!node)return null;if(node.type==='StringLiteral')return node.value;if(node.type==='TemplateLiteral')return node.quasis.map((q,index)=>q.value.cooked+(index<node.expressions.length?'${'+source.slice(node.expressions[index].start,node.expressions[index].end).slice(0,80)+'}':'')).join('');return null;}
 function walk(node,ancestors,visit){if(!node||typeof node!=='object')return;const stop=visit(node,ancestors);if(stop)return;for(const [key,value] of Object.entries(node)){if(['loc','extra','comments','leadingComments','trailingComments','tokens'].includes(key))continue;if(Array.isArray(value))for(const child of value)if(child?.type)walk(child,[...ancestors,node],visit);else{}else if(value?.type)walk(value,[...ancestors,node],visit);}}
 walk(tree,[],node=>{if(node.type==='ObjectProperty'){const a=literal(node.key),b=literal(node.value);if(a&&b&&cjk(a)!==cjk(b))translations.set(cjk(a)?a:b,cjk(a)?b:a);if(routeKeys.has(node.key.name)&&b&&!cjk(b))navEnglish.set(node.key.name,b);}});
 function owner(ancestors){for(const n of ancestors)if(n.type==='FunctionDeclaration'&&n.id)return n.id.name;return basename(file).replace(/\..*$/,'')+' 配置';}
 function kind(ancestors){const attribute=ancestors.findLast(n=>n.type==='JSXAttribute');if(attribute)return '属性 '+attribute.name.name;const call=ancestors.findLast(n=>n.type==='CallExpression');return ['confirm','prompt','alert'].includes(call?.callee?.name)?'确认/提示':/setError|setMessage/.test(call?.callee?.name||'')?'状态反馈':'页面文字';}
 const inline=new Set(['span','strong','em','b','i','br']);
 function flat(node){if(!node)return null;if(node.type==='StringLiteral')return node.value;if(node.type==='JSXText')return node.value;if(node.type==='JSXExpressionContainer')return literal(node.expression);if(node.type==='JSXElement'){const tag=node.openingElement.name.name;if(tag==='br')return '\n';if(!inline.has(tag))return null;}if(['JSXElement','JSXFragment'].includes(node.type)){const parts=node.children.map(flat);return parts.every(x=>x!==null)?parts.join(''):null;}return null;}
 function pair(a,b){if(a===null||b===null||!a||!b||cjk(a)===cjk(b))return null;return cjk(a)?[a,b]:[b,a];}
 walk(tree,[],(node,ancestors)=>{
  const own=owner(ancestors),type=kind(ancestors);
  if(node.type==='JSXOpeningElement'){
   const seen=new Set();for(const attr of node.attributes||[]){if(attr.type!=='JSXAttribute')continue;const key=attr.name.name;if(seen.has(key))findings.push({file,line:attr.loc.start.line,owner:own,type:'重复 JSX 属性',key});seen.add(key);}
  }
  if(node.type==='ObjectExpression'){
   const seen=new Set();for(const prop of node.properties){if(prop.type!=='ObjectProperty'||prop.computed)continue;const key=prop.key.name||literal(prop.key);if(seen.has(key))findings.push({file,line:prop.loc.start.line,owner:own,type:'重复对象键',key});seen.add(key);}
  }
  if(node.type==='JSXElement'||node.type==='ArrayExpression'){
   const siblings=node.type==='ArrayExpression'?node.elements:node.children;const seen=new Set();for(const item of siblings||[]){if(item?.type!=='JSXElement')continue;const key=item.openingElement.attributes.find(a=>a.type==='JSXAttribute'&&a.name.name==='key');const value=key?.value?.type==='JSXExpressionContainer'?literal(key.value.expression):literal(key?.value);if(value!==null&&value!==undefined){if(seen.has(value))findings.push({file,line:item.loc.start.line,owner:own,type:'同组重复静态 React key',key:value});seen.add(value);}}
  }
  if(node.type==='CallExpression'){
   const name=node.callee.name;
   if(name==='t'&&node.arguments.length){const a=literal(node.arguments[0]),b=literal(node.arguments[1]);if(a!==null){add(file,own,type,a,b||translations.get(a)||'',node.start);return true;}}
   if(['fail','invalid'].includes(name)){const message=node.arguments.map(literal).find(s=>s&&/[A-Za-z\u3400-\u9fff]/.test(s));if(message){add(file,'接口反馈', '接口错误',cjk(message)?message:translations.has(message)?message:'',cjk(message)?'':message,node.start);return true;}}
  }
  if(node.type==='ConditionalExpression'){const a=literal(node.consequent)??flat(node.consequent),b=literal(node.alternate)??flat(node.alternate),p=pair(a,b);if(p){add(file,own,type,p[0],p[1],node.start);return true;}}
  if(node.type==='ObjectProperty'){const a=literal(node.key),b=literal(node.value),p=pair(a,b);if(a&&b&&p){add(file,own,'翻译/配置',p[0],p[1],node.start);return true;}}
  if(node.type==='ArrayExpression'&&node.elements.length>=2){const a=literal(node.elements.at(-2)),b=literal(node.elements.at(-1));let p=pair(a,b);if(p&&/^[a-z][a-z0-9_-]*$/.test(p[1]))p=navEnglish.has(p[1])?[p[0],navEnglish.get(p[1])]:null;if(p){add(file,own,'配置标签',p[0],p[1],node.start);return true;}}
  if(node.type==='ObjectProperty'&&node.value.type==='StringLiteral'&&!cjk(node.value.value)&&/^[A-Z][a-z]/.test(node.value.value)&&!/^[\w]+(?:Error|Exception)$/.test(node.value.value)){add(file,own,'英文配置','',node.value.value,node.value.start);}
  if(node.type==='JSXElement'&&['h1','h2','h3','p','small','button','label','figcaption','span','strong','a','summary','option'].includes(node.openingElement.name.name)){
   const parts=node.children.map(flat);if(parts.every(x=>x!==null)){const text=parts.join('').replace(/[ \t]+/g,' ').trim();if(/[\p{L}\p{N}]/u.test(text)){add(file,own,'固定文字',cjk(text)?text:'',cjk(text)?'':text,node.start);return true;}}
  }
  if(node.type==='JSXAttribute'&&['title','placeholder','aria-label','alt','label'].includes(node.name.name)&&node.value?.type==='StringLiteral'&&node.value.value){const text=node.value.value;add(file,own,'属性 '+node.name.name,cjk(text)?text:'',cjk(text)?'':text,node.start);return true;}
  if(node.type==='JSXText'){const text=normalize(node.value);if(/[\p{L}\p{N}]/u.test(text))add(file,own,'固定文字',cjk(text)?text:'',cjk(text)?'':text,node.start);}
  else if(node.type==='StringLiteral'&&cjk(node.value))add(file,own,type,node.value,translations.get(node.value)||'',node.start);
  else if(node.type==='TemplateLiteral'&&cjk(literal(node))){const value=literal(node);if(value.includes('<rss')){for(const match of value.matchAll(/>([^<]*[\u3400-\u9fff][^<]*)</g))if(!match[1].includes('${'))add(file,own,'RSS说明',match[1],'',node.start+match.index);}else add(file,own,'动态模板',value,'',node.start);}
 });
 function add(localFile,own,type,zh,en,position){
  zh=(zh||'').trim();en=(en||'').trim();if(!zh&&!en)return;
  const line=source.slice(0,position).split('\n').length,column=position-(source.lastIndexOf('\n',position-1)+1)+1;
  const key=[localFile,own,type,zh,en].join('|');let entry=entries.find(e=>e.identity===key);
  if(!entry){entry={id:'COPY-'+digest(key).slice(0,10).toUpperCase(),identity:key,section:scopes[own]||own,owner:own,route:routes[own]||(file.includes('Admin')?'/autumn/admin':'多个页面/公共组件'),kind:type,zh,en,file:localFile,locations:[]};entries.push(entry);}
  entry.locations.push({line,column});
 }
}
await mkdir(audit,{recursive:true});await writeFile(join(audit,'inventory.json'),JSON.stringify({generatedAt:new Date().toISOString(),fileHashes,entries,findings},null,2)+'\n');
console.log(`Inventoried ${entries.length} copy entries across ${files.length} files; ${findings.length} definite static duplicate findings.`);
if(process.argv.includes('--inventory'))process.exit(0);
let runtime={pages:[],errors:[]};try{runtime=JSON.parse(await readFile(join(audit,'runtime.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const output=join(root,'docs/个站页面文案总表_20261122.md');try{await access(output);throw new Error('文案文档已存在；为保护人工编辑，本脚本拒绝覆盖。');}catch(e){if(e.code!=='ENOENT')throw e;}
const escape=s=>String(s??'').replaceAll('|','\\|').replace(/\r?\n/g,'<br>');
const link=(file,line)=>`[${file}:${line}](${join(root,file).replaceAll('\\','/')}:${line})`;
const sections=new Map();for(const e of entries){if(!sections.has(e.section))sections.set(e.section,[]);sections.get(e.section).push(e);}
const md=['# 个站页面文案总表','', '生成日期：2026-11-22。此文件用于编辑页面文字，不会直接发布到站点。','', '## 怎样编辑','', '- 直接修改下表的「中文／页面原文」与「英文」两列，保留COPY编号。无需编辑源代码。','- 同一条文案多处共用时只列一次，并保留所有源位置；若只想改某个世界，请在文字后标注适用世界。','- `${…}`是动态数据占位，保留变量；`<br>`代表换行。中文和英文可分别修改。','- 本文修改不会自动同步页面；改好后交给我按编号回填。原始提取值另保存在docs/audits/copy-20261122/inventory.json。','- 已发布文章正文在文末单独列出，保留Markdown语法。私人正文、密码、账号、金额与日期数据不抄入本文。','- 隐藏状态、后台表单、确认框、无障碍标签也纳入，避免只改首页。源内未调用的旧配置不等于页面当前显示，检查结论见后。','', '## 页面入口','', '| 范围 | 地址 |','|---|---|','| 根入口 | `/`，四季随机 |','| 四季首页 | `/spring`、`/summer`、`/autumn`、`/winter` |','| 春季功能 | `/spring/memberships`、`/spring/monitor`、`/spring/tools` |','| 夏季空间 | `/summer/photos`（画廊5图、芙琳娜6图） |','| 秋季共享 | `/autumn/articles`、`/autumn/projects`、`/autumn/knowledge`、`/autumn/friends` |','| 冬季碎碎念 | `/winter/notes` |','| 四世界通用内页 | `/{world}/about、archive、guestbook、search、guide、updates、credits` |','| 文章 | `/{world}/read/{slug}` |','| 本人管理 | `/autumn/admin`（文字/知识库/留言/友链/周期支出/探针/素材/备份） |','| 示例与404 | `/posts/one-manuscript/`、`/404.html` |','', '## 重复按钮、入口与键检查','', `固定源码检查覆盖${files.length}个文件，提取${entries.length}条文案。`,''];
if(findings.length){md.push('| 类型 | 键 | 位置 |','|---|---|---|');for(const f of findings)md.push(`| ${f.type} | ${escape(f.key)} | ${link(f.file,f.line)} |`);}else md.push('未发现同一个JSX标签重复写key属性、同组静态React key冲突、或同一对象重复字面键。');
md.push('', `运行时检查：${runtime.pages.length}个页面。以下只统计可显示且不在inert/aria-hidden分支内的控件，页头/页脚共用入口单独视为正常导航。`,'');
for(const page of runtime.pages){const duplicates=page.duplicateLabels||[],targets=page.duplicateTargets||[];if(duplicates.length||targets.length||page.duplicateIds?.length)md.push(`- \`${page.route}\`：${duplicates.map(d=>`「${d.label}」×${d.count}（${d.regions.join('、')}）`).join('；')}${targets.length?'；同目标入口：'+targets.map(d=>`${d.target} ×${d.count}（${d.regions.join('、')}）`).join('；'):''}${page.duplicateIds?.length?'；重复DOM id：'+page.duplicateIds.join(', '):''}`);}
md.push('', '需人工判断的动态key风险：Tags使用标签文字作为key；源内容标签若重复，可能出现同组key重复。目录/分类大多经Set去重，友链与稿件通常以id/slug作为key。静态检查无法证明未来任何数据都不重复。当前真实数据核对与重复入口解释见文末补充。','');
for(const [name,group] of sections){md.push(`## ${name}`,'',`适用入口：${[...new Set(group.map(e=>e.route))].join('；')}`,'','| 编号 | 位置/用途 | 中文／页面原文（可编辑） | 英文（可编辑） | 源位置 |','|---|---|---|---|---|');for(const e of group){const loc=e.locations.map(x=>`${link(e.file,x.line)} 第${x.column}列`).join('；');md.push(`| ${e.id} | ${escape(e.kind)} | ${escape(e.zh)} | ${escape(e.en)} | ${loc} |`);}md.push('');}
md.push('## 已发布文章正文（可编辑）','', '每篇独立保留标题、摘要与正文；这部分不是按钮文案，也不自动回填。');
for(const folder of ['content','worlds-site/content']){for(const file of (await readdir(join(root,folder),{recursive:true})).filter(n=>n.endsWith('.md')).sort()){
 const path=join(folder,file).replaceAll('\\','/'),source=await readFile(join(root,path),'utf8'),ir=compile(source,{documentId:path});if(ir.frontmatter.status!=='published')continue;
 const body=source.replace(/^\uFEFF/,'').replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'');const fence='`'.repeat(Math.max(4,...[...body.matchAll(/`+/g)].map(m=>m[0].length+1)));
 md.push('',`### ${ir.frontmatter.title}`,'',`源文件：${link(path,1)}`,'',`标题：${ir.frontmatter.title}`,'',`摘要：${ir.frontmatter.description||''}`,'',fence+'markdown',body.trimEnd(),fence);
}}
md.push('', '## 四季素材的实际使用位置','', '| 原图 | 所属季节 | 页面 | 用途 |','|---|---|---|---|');
const usage=JSON.parse(await readFile(join(root,'docs/audits/assets-20261122/usage-current.json'),'utf8'));for(const item of usage)md.push(`| ${escape(item.source)} | ${item.world} | ${item.routes.map(x=>'`'+x+'`').join('、')} | ${item.placement} |`);
const assetCounts={};for(const item of usage)assetCounts[item.world]=(assetCounts[item.world]||0)+1;
md.push('', '原图共'+usage.length+'张；分布：'+Object.entries(assetCounts).map(([world,n])=>world+' '+n+'张').join('、')+'。两首配乐已用于春/夏播放器。夏季画廊五幅、芙琳娜六幅同时参与布景；新增花束与拍立得用于夏季正反面；秋季六张彩蛋图可在隐藏互动完成后逐幕查看。原始素材和原尺寸副本保持。');
await writeFile(output,md.join('\n')+'\n');console.log('Wrote '+relative(root,output));
