import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
const evidence='docs/audits/space-blend-20261123',backup='docs/revisions/space-blend-20261123',records=[];
async function edit(path,fn){const before=await readFile(path,'utf8'),after=fn(before);if(before===after)throw Error('No change: '+path);await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path));await writeFile(path,after);records.push({path,beforeSha256:createHash('sha256').update(before).digest('hex'),afterSha256:createHash('sha256').update(after).digest('hex'),originalLines:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),replacement:after});await writeFile(evidence+'/changes.json',JSON.stringify(records,null,2));}
await mkdir(evidence,{recursive:true});
await writeFile('worlds-site/src/space-scenes.mjs',`import {publicPath} from './static.mjs';
export function spaceArtwork(world,media){
 if(world==='summer')return media.summer?.openingBack;
 if(world==='winter')return {src:publicPath('/media/winter/library/83a83f6e12e3c729.webp')};
 if(world==='spring')return media.spring?.editorialCover;
 return media.autumn?.images?.[0];
}
`);
await edit('worlds-site/src/App.jsx',s=>{
 s="import {spaceArtwork} from './space-scenes.mjs';\nimport {artworkStyle} from './Artwork.jsx';\n"+s;
 s=s.replace('  const context=',"  const space=isSpace(route.world,route.page),spaceImage=spaceArtwork(route.world,media);\n  const context=");
 s=s.replace('className={`site-shell world-${route.world} page-${route.page}`}','className={`site-shell world-${route.world} page-${route.page} ${space?\'is-space\':\'\'}`} style={space?artworkStyle(spaceImage?.src):undefined}');return s;
});
await edit('worlds-site/src/Pages.jsx',s=>{
 s="import {spaceArtwork} from './space-scenes.mjs';\n"+s;
 const start="const image=w==='summer'?media.summer?.openingBack:w==='winter'?{src:'/media/winter/library/83a83f6e12e3c729.webp'}:w==='spring'?media.spring?.editorialCover:media.autumn?.images?.[0];";
 if(!s.includes(start))throw Error('Space artwork anchor changed');return s.replace(start,'const image=spaceArtwork(w,media);');
});
await edit('worlds-site/src/artwork-direction.css',s=>s.replace('.space-header{justify-content:flex-end}\n.quiet-space{position:relative;min-height:calc(100svh - 140px);display:grid;place-items:center;padding:40px 0 80px}\n.quiet-space>.artwork{width:min(100%,1000px)}\n.space-return{display:flex;align-items:center;gap:12px;position:absolute;bottom:20px;left:0}',`/* These five spaces inherit the sampled colours of their own illustration. */
.site-shell.is-space{--paper:var(--art-back);--panel:var(--art-back);--ink:var(--art-ink);--accent:var(--art-ink);--accent-soft:color-mix(in srgb,var(--art-ink) 12%,var(--art-back));--line:color-mix(in srgb,var(--art-line) 30%,var(--art-back));background:var(--art-back);color:var(--art-ink)}
.site-shell.is-space .site-header.space-header{justify-content:flex-end;background:transparent;border-color:transparent}
.site-shell.is-space .page-shell{width:100%;max-width:none;margin:0;padding:0;background-image:none}
.quiet-space{position:relative;isolation:isolate;overflow:hidden;min-height:calc(100svh - var(--header));display:grid;place-items:center;padding:44px 12px 92px}
.quiet-space:before{content:"";position:absolute;inset:-12%;z-index:-1;pointer-events:none;background-image:var(--art-image);background-size:cover;background-position:center;filter:blur(85px);opacity:.18;mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent)}
.quiet-space>.artwork{width:min(96vw,1180px)}
.quiet-space .artwork-surface{padding:0;border:0;border-radius:0;box-shadow:none;background:none;overflow:visible}
.quiet-space .artwork-surface:before{display:none}
.quiet-space .artwork-surface img{border-radius:0;mask-image:linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent),linear-gradient(transparent,#000 9%,#000 88%,transparent);mask-composite:intersect}
.space-return{display:flex;align-items:center;gap:12px;position:absolute;bottom:28px;left:clamp(24px,6vw,80px);color:var(--art-ink)}
.space-return:focus-visible{outline:2px solid currentColor;outline-offset:8px}
@media(max-width:760px){.quiet-space{padding-top:24px;padding-bottom:90px}.quiet-space:before{filter:blur(48px)}.quiet-space .artwork-surface img{mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 8%,#000 91%,transparent)}}
`).replace('.quiet-space{min-height:70svh}',''));
console.log('Space blend applied; backups and original lines saved.');
