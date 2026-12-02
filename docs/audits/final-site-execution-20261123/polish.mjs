import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';import {dirname,join} from 'node:path';import {createHash} from 'node:crypto';
const base='docs/audits/final-site-execution-20261123',backup='docs/revisions/final-site-execution-20261123',changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
async function edit(path,fn,reason){const before=await readFile(path,'utf8'),after=fn(before);if(before===after)return;if(!changes.some(c=>c.path===path)){await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path));}changes.push({path,reason,before:createHash('sha256').update(before).digest('hex'),after:createHash('sha256').update(after).digest('hex'),original:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),replacement:after});await writeFile(path,after);await writeFile(base+'/changes.json',JSON.stringify(changes,null,2));}
await edit('worlds-site/src/ui.jsx',s=>{
 if(s.includes('function WorldSwitch()'))return s;
 const start=s.indexOf('<div className="world-switch"'),end=s.indexOf('</div><button hidden={minimal} className="icon-button menu-button"',start)+6;
 const sw=s.slice(start,end);if(start<0||end<6)throw Error('world switch anchor');
 s=s.slice(0,start)+'<WorldSwitch/>'+s.slice(end);
 s=s.replace('export function Header(',`function WorldSwitch(){const {route,lang}=useSite(),w=route.world;return ${sw};}\nexport function Header(`);
 s=s.replace('return <header className="site-header">','if(minimal)return <header className="site-header space-header"><WorldSwitch/></header>;return <header className="site-header">');
 s=s.replace(' hidden={minimal}','').replace("hidden={!track} className={`music-player", "style={{display:track?undefined:'none'}} className={`music-player");return s;
},'Reuse one world-switch component in minimal shell; no CSS priority override.');
await edit('worlds-site/src/App.jsx',s=>s.replace('<Music/><AutumnSecret/>','{!isSpace(route.world,route.page)&&<Music/>}<AutumnSecret/>'),'Atmosphere-only spaces have no ordinary player.');
await edit('worlds-site/src/artwork-direction.css',s=>s.replace('[hidden]{display:none!important}','.space-header{justify-content:flex-end}'),'Avoid important rules; minimal header omits unused controls.');
await edit('worlds-site/src/Homes.jsx',s=>{
 const entries="[['archive',en?'Unnamed space':'未命名空间',en?'Stay a little.':'在这里停留片刻。'],['photos',en?'Artwork':'装饰画廊',en?'Stop and look.':'停下来，看一看。'],['guestbook',en?'Guestbook':'来访留言',en?'Leave a little note.':'在这里留一张小纸条。']]";
 const numbered="[['archive','01',en?'Writing':'生活文字',en?'Longer stories and photographs.':'生活故事，慢慢写下来。'],['photos','02',en?'Artwork':'装饰画廊',en?'Stop and look.':'停下来，看一看。'],['guestbook','03',en?'Guestbook':'来访留言',en?'Leave a little note.':'在这里留一张小纸条。']]";
 if(!s.includes(entries)||!s.includes(numbered))throw Error('summer navigation anchors');
 s=s.replace(' const pattern=',` const entries=${entries};\n const pattern=`).replace('{'+entries+'.map(','{entries.map(').replace('{'+numbered+'.map(([path,num,title,desc])=>','{entries.map(([path,title,desc],index)=>').replace('<span>{num}</span>','<span>{String(index+1).padStart(2,\'0\')}</span>');return s;
},'Summer front/back navigation reads the same entries array.');
await edit('docs/audits/assets-20261122/usage-current.json',s=>{
 const records=JSON.parse(s);for(const r of records){
  if(r.src.includes('74070895')){r.routes=['/spring/memberships'];r.placement='会员看板顶部，完整静态原图';r.status='displayed';}
  if(/adc183|5adc3/.test(r.src)){r.routes=['/summer/photos'];r.placement='装饰画廊交叠布景';r.status='displayed';}
  if(r.src==='/media/winter/image-3.webp'){r.routes=['/winter'];r.placement='首页下段原夜景横幅与图内叠字';r.status='displayed';}
  if(r.src==='/media/autumn/image-3.webp'){r.routes=['/autumn/articles'];r.placement='技术文章栏目开场，非条目装饰';r.status='displayed';}
  if(r.src.includes('83a83f6e')){r.routes=['/winter/archive'];r.placement='冬季未命名空间布景';r.status='displayed';}
  r.routes=r.routes.filter(p=>!/^\/(spring|summer|winter)\/(about|guide|credits)$/.test(p)&&!p.endsWith('/updates'));
  if(!r.routes.length&&r.status!=='archived'){r.status='archived';r.placement='保留原文件；旧条目装饰退出普通展示，未赋予新的内容用途';}
 }return JSON.stringify(records,null,2)+'\n';
},'Current placement manifest follows final approved destinations; original files preserved.');
await edit('README.md',s=>s+'\n## 2026-11-23 整改结果\n\n现行页面政策见 `src/route-policy.mjs`。29个旧页面直接404；四个archive和秋季projects仅为空间，不提供归档列表、筛选或收藏入口。介绍、双语说明和致谢仅在秋季。旧ZIP及旧文案总表不代表本轮版本，详见 `docs/整改续跑验收_20261123.md`。\n','Document current routes and old delivery boundaries.');
await edit('从这里开始.md',s=>s+'\n## 2026-11-23 当前版本说明\n\n归档入口现称“未命名空间”，只保留布景、世界切换和返回。关于、说明、致谢仅在秋季；旧址直接404。会员看板在春季，公开可读、编辑仍需秋季管理员登录。此轮没有更新交付ZIP，请以当前工作目录为准。\n\n整改与验收：`docs/整改续跑验收_20261123.md`。旧文案表保留，退出文案另见本次差异记录，不视为已覆盖新界面。\n','Keep launcher guide current without overwriting user copy table.');
console.log('Polish recorded.');
