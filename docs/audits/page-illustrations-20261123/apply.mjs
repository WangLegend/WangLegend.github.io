import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';import {dirname,join} from 'node:path';import {createHash} from 'node:crypto';
const base='docs/audits/page-illustrations-20261123',backup='docs/revisions/page-illustrations-20261123',changes=[];
await mkdir(base,{recursive:true});
async function edit(path,fn){let before='';try{before=await readFile(path,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}const after=fn(before);if(before===after)throw Error('No edit: '+path);if(before){await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path));}await writeFile(path,after);changes.push({path,beforeSha256:createHash('sha256').update(before).digest('hex'),originalLines:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),replacement:after});await writeFile(base+'/changes.json',JSON.stringify(changes,null,2));}
await edit('worlds-site/src/space-scenes.mjs',s=>s+`
export function pageArtwork(route,media){
 if(route.world==='autumn'&&route.page==='articles')return media.autumn?.images?.find(i=>i.src.endsWith('/image-3.webp'));
 if(route.world==='spring'&&route.page==='memberships')return media.spring?.membershipPortrait;
 if(route.world==='spring'&&route.page==='monitor')return media.spring?.editorialCover;
 if(route.world==='winter'&&route.page==='notes')return media.winter?.images?.find(i=>i.src.endsWith('/image-5.webp'));
 return null;
}
`);
await edit('worlds-site/src/App.jsx',s=>s.replace("import {spaceArtwork}","import {spaceArtwork,pageArtwork}").replace('spaceImage=spaceArtwork(route.world,media);','pageImage=pageArtwork(route,media),spaceImage=space?spaceArtwork(route.world,media):pageImage;').replace("${space?'is-space':''}","${space?'is-space':pageImage?'is-illustrated':''}").replace('style={space?artworkStyle(spaceImage?.src):undefined}','style={space||pageImage?artworkStyle(spaceImage?.src):undefined}'));
await edit('worlds-site/src/Pages.jsx',s=>{
 s=s.replace('import {spaceArtwork}', 'import {spaceArtwork,pageArtwork}');
 const opening="{mode==='articles'&&w==='autumn'&&<Artwork className=\"autumn-article-opening\" image={media.autumn?.images?.find(x=>x.src.endsWith('/image-3.webp'))} alt={t('中式古建与庭院','Traditional architecture and courtyard')} loading=\"eager\"/>}";
 if(!s.includes(opening))throw Error('Article opening changed');s=s.replace(opening,'');
 s=s.replace('const page=route.page;let content;', 'const page=route.page,scene=pageArtwork(route,media);let content;');
 const tail='return <div className={`page-shell page-${page}`}>{staticMode()&&[\'guestbook\',\'friends\',\'memberships\',\'monitor\'].includes(page)&&<Notice>{staticMessage}</Notice>}{content}</div>;';
 const after='const body=<>{staticMode()&&[\'guestbook\',\'friends\',\'memberships\',\'monitor\'].includes(page)&&<Notice>{staticMessage}</Notice>}{content}</>;return <div className={`page-shell page-${page}`}>{scene?<><Artwork className="page-scenery" image={scene} alt={scene.title||scene.original||t("季节风景","Seasonal landscape")} loading="eager"/><div className="illustrated-content">{body}</div></>:body}</div>;';
 if(!s.includes(tail))throw Error('Public page wrapper changed');return s.replace(tail,after);
});
await edit('worlds-site/src/Memberships.jsx',s=>s.replace("import Artwork from './Artwork.jsx';\n",'').replace(' const opening=<Artwork className="membership-portrait" image={media.spring?.membershipPortrait} alt={en?\'A summer scene under the trees\':\'树荫下的夏日场景\'} loading="eager"/>;\n','').replace('return <>{opening}{staticMode()?', 'return <>{staticMode()?'));
await edit('worlds-site/src/artwork-direction.css',s=>{
 s=s.replace('.quiet-space:before{content:"";position:absolute;inset:-12%;z-index:-1;pointer-events:none;background-image:var(--art-image);background-size:cover;background-position:center;filter:blur(85px);opacity:.18;mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent)}','.quiet-space:before{content:"";position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(ellipse at 50% 48%,color-mix(in srgb,var(--art-edge) 30%,var(--art-back)),var(--art-back) 76%)}');
 s=s.replace('.quiet-space>.artwork{width:min(96vw,1180px)}','.quiet-space>.artwork{position:relative;isolation:isolate;width:min(96vw,1180px)}\n.quiet-space>.artwork:before{content:"";position:absolute;inset:-72px;z-index:-1;pointer-events:none;background-image:var(--art-image);background-position:center;background-repeat:no-repeat;background-size:calc(100% - 144px) calc(100% - 144px);filter:blur(40px);opacity:.9}');
 s=s.replace('linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent),linear-gradient(transparent,#000 9%,#000 88%,transparent)','linear-gradient(90deg,transparent,#000 2.5%,#000 97.5%,transparent),linear-gradient(transparent,#000 3%,#000 96%,transparent)');
 s=s.replace('.quiet-space:before{filter:blur(48px)}','.quiet-space>.artwork:before{inset:-42px;background-size:calc(100% - 84px) calc(100% - 84px);filter:blur(25px)}').replace('linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 8%,#000 91%,transparent)','linear-gradient(90deg,transparent,#000 3%,#000 97%,transparent),linear-gradient(transparent,#000 3%,#000 96%,transparent)');
 s=s.replace('.membership-portrait{width:min(900px,90%);margin:25px auto 35px}\n','').replace('.autumn-article-opening{max-width:1000px;margin:35px auto 20px;mask-image:linear-gradient(#000 85%,transparent)}\n.autumn-article-opening .artwork-surface{background:var(--panel);border-radius:2px}\n','').replace('.membership-portrait{width:88%;max-width:430px;margin:18px auto}','');
 return s+`
/* Functional pages share their illustration's atmosphere, with readable inset content. */
.site-shell.is-illustrated{--paper:var(--art-back);--panel:color-mix(in srgb,var(--art-back) 94%,var(--art-ink));--ink:var(--art-ink);--muted:color-mix(in srgb,var(--art-ink) 72%,var(--art-back));--accent:var(--art-ink);--accent-soft:color-mix(in srgb,var(--art-ink) 12%,var(--art-back));--line:color-mix(in srgb,var(--art-line) 40%,var(--art-back));background:var(--art-back);color:var(--art-ink)}
.site-shell.is-illustrated .site-header{background:var(--art-back);color:var(--art-ink);border-color:transparent}
.site-shell.is-illustrated .page-shell{width:100%;max-width:none;margin:0;padding:0;background-image:none}
.site-shell.is-illustrated .page-scenery{position:relative;isolation:isolate;width:100%;max-width:none;margin:0;background:var(--art-back)}
.page-scenery .artwork-surface{padding:0;border:0;border-radius:0;box-shadow:none;background:none}
.page-scenery .artwork-surface:before{display:none}
.page-scenery .artwork-surface img{border-radius:0;width:100%;height:auto;mask-image:linear-gradient(transparent,#000 3%,#000 78%,transparent)}
.illustrated-content{width:90%;max-width:1180px;margin:0 auto;padding:20px 0 40px}
.site-shell.is-illustrated .site-footer{background:transparent;color:var(--muted)}
.site-shell.is-illustrated.page-memberships .illustrated-content{width:100%;max-width:none;padding:10px 0 0}
.illustrated-content>.notice{width:90%;max-width:1180px;margin:20px auto}
@media(max-width:760px){.illustrated-content{width:calc(100% - 40px);padding-top:12px}.page-scenery .artwork-surface img{mask-image:linear-gradient(transparent,#000 2%,#000 82%,transparent)}}
`;
});
await edit('worlds-site/src/knowledge-atmosphere.css',s=>s.replace('min-height:510px','min-height:580px').replace('width:min(58%,610px)','width:min(62%,680px)').replace('min-height:440px','min-height:470px').replace('width:56%;top:20px','width:60%;top:20px').replace('order:0;width:100%;max-height:none','order:0;width:calc(100% + 20px);margin-left:-10px;max-height:none'));
await edit('scripts/build-vip-manager.mjs',s=>s.replace("const local=createRequire(join(root,'frontend/package.json'));", "const local=createRequire(join(root,'frontend/package.json'));\nconst palettes=JSON.parse(await readFile(new URL('../worlds-site/src/artwork-palettes.json',import.meta.url),'utf8'));\nconst backdrop=palettes['/media/spring/library/74070895c33aa6bc.webp'];").replace("VITE_SITE_DASHBOARD_TITLE:'陆循的会员看板',", "VITE_SITE_DASHBOARD_TITLE:'陆循的会员看板',VITE_SITE_DASHBOARD_BACKGROUND:backdrop.back,VITE_SITE_DASHBOARD_FOREGROUND:backdrop.ink,"));
await edit('integrations/vip-manager/frontend/src/main.tsx',s=>s.replace('const root = document.getElementById("root");',`import "./app/site-backdrop.css";
if(import.meta.env.VITE_SITE_DASHBOARD_BACKGROUND){
 document.documentElement.dataset.siteIntegrated='true';
 document.documentElement.style.setProperty('--site-backdrop',import.meta.env.VITE_SITE_DASHBOARD_BACKGROUND);
 document.documentElement.style.setProperty('--site-ink',import.meta.env.VITE_SITE_DASHBOARD_FOREGROUND);
}
const root = document.getElementById("root");`));
await edit('integrations/vip-manager/frontend/src/app/site-backdrop.css',()=>`/* The surrounding canvas follows the integrated spring illustration. Cards retain the selected theme. */
:root[data-site-integrated]{--background:var(--site-backdrop)}
:root[data-site-integrated] body,:root[data-site-integrated] .app-shell{background:var(--site-backdrop)}
:root[data-site-integrated] .brand h1,:root[data-site-integrated] .section-caption,:root[data-site-integrated] .section-caption .muted,:root[data-site-integrated] .page-footer{color:var(--site-ink)}
`);
console.log('Updated four illustrated pages, knowledge size and five-space edge continuity.');
