import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
const base='docs/audits/final-site-execution-20261123',backup='docs/revisions/final-site-execution-20261123';
await mkdir(base,{recursive:true});
const changes=[];
async function edit(path,transform,reason){
 let before;try{before=await readFile(path,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;before='';}
 const after=transform(before);if(after===before)return;
 if(before&&!changes.some(c=>c.path===path)){await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path),{errorOnExist:true,force:false});}
 const hash=s=>createHash('sha256').update(s).digest('hex');
 changes.push({path,reason,before:hash(before),after:hash(after),original:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),replacement:after});
 await mkdir(dirname(path),{recursive:true});await writeFile(path,after);
 await writeFile(join(base,'changes.json'),JSON.stringify(changes,null,2));
}
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('Missing edit anchor: '+a.slice(0,70));return s.replace(a,b);};
await edit('src/pages/sitemap.xml.ts',s=>s.replace("import {worlds,urlFor", "import {worldPages} from '../route-policy.mjs';\nimport {worlds,urlFor").replace("...worlds.map(w=>w+'/'),...worlds.flatMap(w=>['about','archive','guide'].map(p=>`${w}/${p}/`)),'autumn/knowledge/'","...worlds.flatMap(w=>worldPages[w].filter(p=>p!=='admin').map(p=>p==='home'?`${w}/`:`${w}/${p}/`))"),'Sitemap reads the shared active route policy.');
await edit('src/pages/[...path].astro',s=>s.replace('worldPages,isRetiredPage','worldPages,isRetiredPage,isSpace').replace("{page==='knowledge'?","{isSpace(world,page)?<a href={pathFor(world+'/')}>返回首页</a>:page==='knowledge'?"),'Space fallback contains no automatic article list.');
await edit('src/layouts/World.astro',s=>s.replace("import WorldApp", "import {isSpace} from '../route-policy.mjs';\nimport WorldApp").replace('<h1>{title}</h1>','{!isSpace(world,page)&&<h1>{title}</h1>}').replace("{page==='knowledge'?'知识库目录公开，私密正文仅在本地管理端读取。':'正在打开这个世界。启用 JavaScript 后可体验完整交互。'}","{isSpace(world,page)?'':page==='knowledge'?'知识库目录公开，私密正文仅在本地管理端读取。':'正在打开这个世界。启用 JavaScript 后可体验完整交互。'}"),'No space name or loading placeholder in fallback.');
await edit('worlds-site/src/App.jsx',s=>"import {isSpace} from '../../src/route-policy.mjs';\n"+s.replace('<Header/>','<Header minimal={isSpace(route.world,route.page)}/>').replace("{route.page!=='home'&&<Footer/>}","{route.page!=='home'&&!isSpace(route.world,route.page)&&<Footer/>}"),'Spaces keep only the world switch and return link.');
await edit('worlds-site/src/ui.jsx',s=>s.replace('export function Header(){','export function Header({minimal=false}){').replace('className="world-brand"','className="world-brand" hidden={minimal}').replace('<nav className={open?', '<nav hidden={minimal} className={open?').replace('<Link to={`/${w}/search`} className="icon-button search-button"','<Link hidden={minimal} to={`/${w}/search`} className="icon-button search-button"').replace('<button className="icon-button menu-button"','<button hidden={minimal} className="icon-button menu-button"').replace('className={`music-player ${expanded?', 'hidden={!track} className={`music-player ${expanded?').replace("track?.title||(lang==='en'?'No soundtrack yet':'这个世界的音乐待补充')","track?.title"),'Minimal shared header and silent no-track player; hooks stay unconditional.');
await edit('worlds-site/src/Pages.jsx',s=>{
 s=s.replace('import {readingIndex}', 'import {readingIndex,isSpace}');
 s=replace(s,"<p className=\"muted\">{t('个人介绍，等陆循慢慢写。','A personal introduction, to be written in time.')}</p><Link className=\"text-link\" to={`/${w}/guestbook`}>{t('留一句话','Leave a message')} <Icon name=\"arrow\" size={16}/></Link>",'');
 s=s.replace(/const thumb=x=>[^\n]+;/,"const thumb=x=>x.cover?<Artwork image={{src:x.cover}} className=\"content-cover\"/>:null;");
 s=s.replace('style={artworkStyle(cover(active)?.src)}','');
 s=s.replace("return <><Head page={mode}/>","return <>{mode==='articles'&&w==='autumn'&&<Artwork className=\"autumn-article-opening\" image={media.autumn?.images?.find(x=>x.src.endsWith('/image-3.webp'))} alt={t('中式古建与庭院','Traditional architecture and courtyard')} loading=\"eager\"/>}<Head page={mode}/>");
 const start=s.indexOf("  const sections=page==='guide'?[");const end=s.indexOf("  ]:[",s.indexOf("]:",start)+2);
 if(start<0||end<0)throw Error('Guide sections missing');
 s=s.slice(0,start)+`  const sections=page==='guide'?[
    {title:t('入口','Entrances'),body:<><p>{t('右上角的符号连接四个世界，可以随意走走。','The header symbols connect four worlds. Feel free to explore.')}</p><nav>{Object.entries(names).map(([key,name])=><Link key={key} to={'/'+key}>{name} ↗ </Link>)}</nav></>},
    {title:t('阅读','Reading'),body:<p>{t('文章支持目录、阅读进度、代码复制和正文图片预览。','Articles offer a table of contents, reading progress, code copying and image previews.')}</p>},
    {title:t('留言','Guestbooks'),body:<p>{t('每个世界有独立留言。回复和编辑凭证留在当前浏览器，清理浏览器数据后可能无法再修改原留言。','Each world has its own guestbook. Reply and editing credentials stay in this browser; clearing browser data may remove your ability to edit a message.')}</p>},
    {title:t('声音','Sound'),body:<p>{t('有配乐时可以播放、暂停、静音和调整音量。浏览器可能需要先点击页面才能播放。','When a soundtrack is available, use play, pause, mute and volume controls. Your browser may require a click before playback.')}</p>}
`+s.slice(end);
 s=s.replace("else if(['notes','articles','projects','archive'].includes(page))", "else if(isSpace(route.world,page))content=<Space/>;else if(['notes','articles'].includes(page))");
 const pos=s.indexOf('export default function PublicPage');
 s=s.slice(0,pos)+`function Space(){const {route,media,lang}=useSite(),w=route.world;const image=w==='summer'?media.summer?.openingBack:w==='winter'?{src:'/media/winter/library/c745c1c14e4a4917.webp'}:w==='spring'?media.spring?.editorialCover:media.autumn?.images?.[0];return <section className={'quiet-space quiet-space-'+w}><Artwork image={image} alt={lang==='en'?'Seasonal landscape':'季节风景'} loading="eager"/><Link className="space-return" to={'/'+w}><Icon name="back"/>{lang==='en'?'Return home':'返回首页'}</Link></section>;}\n`+s.slice(pos);
 return s;
},'Empty spaces, short bilingual guide, about cleanup and meaningful covers only.');
await edit('worlds-site/src/Homes.jsx',s=>{
 s=s.replace("en?'Writing':'生活文字'","en?'Unnamed space':'未命名空间'").replace("en?'Longer stories and photographs.':'生活故事，慢慢写下来。'","en?'Stay a little.':'在这里停留片刻。'").replace("lang==='en'?'Archive':'文字归档'","lang==='en'?'Unnamed space':'未命名空间'").replace("lang==='en'?'Find an earlier moment.':'沿着时间，翻一翻过去的片刻。'","lang==='en'?'Stay a little.':'在这里停留片刻。'");
 s=s.replace('<Artwork image={media.winter?.scene} alt="浅冷色手绘雪山与木屋"/>','<img src={scene} width="2400" height="1600" alt="夜晚山湖、灯柱与前景人物" loading="lazy"/>');
 return s;
},'Archive labels and original winter night banner.');
await edit('worlds-site/src/SummerAtmosphere.jsx',s=>s.replace("{id:'shade',title:en?'Under the trees':'树荫来信',label:en?'Under the trees':'树荫来信'},",''),'Remove the retired portrait collection.');
await edit('worlds-site/public/media.json',s=>{let m=JSON.parse(s);m.spring.membershipPortrait=m.summer.galleries.find(g=>g.id==='shade').images[0];m.summer.galleries=m.summer.galleries.filter(g=>g.id!=='shade');m.summer.galleries.find(g=>g.id==='travel').images.push(...[{src:'/media/summer/collections/travel/adc183049e70f7c6.webp',width:2560,height:1440,title:'雪地'},{src:'/media/summer/collections/travel/5adc3d8c1002ff6b.webp',width:2560,height:1440,title:'香港街头'}]);return JSON.stringify(m,null,2)+'\n';},'Portrait belongs to membership shell; restore travel images.');
await edit('worlds-site/src/Memberships.jsx',s=>`import React from 'react';
import Artwork from './Artwork.jsx';
import {Icon,useSite,useData} from './ui.jsx';
import {staticMode} from './static.mjs';
export default function Memberships(){
 const {media,lang}=useSite(),en=lang==='en',subscriptions=useData('/api/subscriptions');
 const opening=<Artwork className="membership-portrait" image={media.spring?.membershipPortrait} alt={en?'A summer scene under the trees':'树荫下的夏日场景'} loading="eager"/>;
 return <>{opening}{staticMode()?<><h1 className="membership-title"><Icon name="circle"/>{en?"Lu Xun’s membership dashboard":'陆循的会员看板'}</h1><p>{en?'Open the local dashboard to manage subscriptions.':'打开本地看板继续管理。'}</p>{subscriptions.data.length?<ul>{subscriptions.data.map((s,i)=><li key={i}>{s.name}</li>)}</ul>:<p>{en?'No membership records':'暂无会员记录'}</p>}<a className="button" href="http://127.0.0.1:4313/spring/memberships">{en?'Open local dashboard':'打开本地订阅看板'}</a></>:<iframe className="vip-manager-frame" src="/spring/vip-manager/" title={en?'Lu Xun membership dashboard':'陆循的会员看板'}/>}</>;
}
`,'Portrait above the dashboard, one visible title per mode, no click or parallax.');
await edit('scripts/build-vip-manager.mjs',s=>s.replace("VITE_API_BASE_URL:","VITE_SITE_DASHBOARD_TITLE:'陆循的会员看板',VITE_API_BASE_URL:"),'Integrated brand supplied at build time.');
await edit('integrations/vip-manager/frontend/src/app/dashboard.tsx',s=>{
 s=s.replace('<h1>Gx404<span className="brand-dot">.</span></h1><span className="brand-divider" /><span className="brand-caption">会员看板</span>',`{import.meta.env.VITE_SITE_DASHBOARD_TITLE ? <h1><span aria-hidden="true">◎ </span>{import.meta.env.VITE_SITE_DASHBOARD_TITLE}</h1> : <><h1>Gx404<span className="brand-dot">.</span></h1><span className="brand-divider" /><span className="brand-caption">会员看板</span></>}`);
 s=s.replace('<h2>{category ===', '<h2>{import.meta.env.VITE_SITE_DASHBOARD_TITLE && !items.length && !query.trim() ? "暂无会员记录" : category ===');
 s=s.replace('<button className="button primary" onClick={() => {\n            if (!items.length', '{(!import.meta.env.VITE_SITE_DASHBOARD_TITLE || items.length > 0 || query.trim()) && <button className="button primary" onClick={() => {\n            if (!items.length');
 s=s.replace(': "添加订阅"}</button>', ': "添加订阅"}</button>}');return s;
},'Integrated branding and one-line empty state; standalone defaults retained.');
const css=['style','pages','knowledge','knowledge-atmosphere','summer-atmosphere','autumn-spectrum','autumn-secret','design-refinements','artwork-direction'];
await edit('worlds-site/src/public-styles.css',()=>css.map(x=>`@import './${x}.css';`).join('\n')+'\n','One public stylesheet for both builds.');
for(const file of await readdir('worlds-site/src'))if(file.endsWith('.jsx'))await edit('worlds-site/src/'+file,s=>s.replace(/^import ['"]\.\/[^'"]+\.css['"];?\r?\n/gm,'')+(file==='main.jsx'?"\nimport './public-styles.css';\n":''),'Remove duplicate public CSS imports.');
await edit('src/WorldApp.jsx',s=>s.replace("../worlds-site/src/style.css","../worlds-site/src/public-styles.css"),'Use the same public CSS entry in Astro.');
await edit('worlds-site/src/design-refinements.css',s=>s.split(/\r?\n/).filter(l=>!/(season-page-art|about-spring|about-autumn|Match the supplied)/.test(l)).join('\n'),'Remove retired about and generic decorative image rules.');
await edit('worlds-site/src/artwork-direction.css',s=>{
 const start=s.indexOf('.entry-thumbnail{'),end=s.indexOf('.friend-avatar{');s=s.slice(0,start)+s.slice(end);
 const a=s.indexOf('.world-winter .winter-scene{'),b=s.indexOf('.friend-avatar>img{opacity:0}');s=s.slice(0,a)+s.slice(b);
 return s+`\n[hidden]{display:none!important}
.quiet-space{position:relative;min-height:calc(100svh - 140px);display:grid;place-items:center;padding:40px 0 80px}
.quiet-space>.artwork{width:min(100%,1000px)}
.space-return{display:flex;align-items:center;gap:12px;position:absolute;bottom:20px;left:0}
.membership-portrait{width:min(900px,90%);margin:25px auto 35px}
.membership-title{display:flex;gap:12px;align-items:center;font-size:28px}
.autumn-article-opening{max-width:1000px;margin:35px auto 20px;mask-image:linear-gradient(#000 85%,transparent)}
.autumn-article-opening .artwork-surface{background:var(--panel);border-radius:2px}
.world-winter .winter-scene{height:auto;border-radius:12px}
.world-winter .winter-scene>img{display:block;width:100%;height:auto;object-fit:contain;opacity:1}
.world-winter .winter-scene>div{left:5%;bottom:5%;color:#fff;text-shadow:0 2px 8px #000,0 0 28px #000}
@media(max-width:760px){.membership-portrait{width:88%;max-width:430px;margin:18px auto}.world-winter .winter-scene h2{font-size:25px}.world-winter .winter-scene p{font-size:10px}.world-winter .winter-scene>div{bottom:3%}.quiet-space{min-height:70svh}}
`;
},'Keep active artwork/avatars, restore overlaid night caption and portrait layout.');
console.log('Edited',changes.length,'files. Original lines and replacements:',base+'/changes.json');
