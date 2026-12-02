import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
const base='docs/audits/final-site-execution-20261123',backup='docs/revisions/final-site-execution-20261123';
const changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
async function edit(path,transform,reason){const before=await readFile(path,'utf8'),after=transform(before);if(before===after)return;if(!changes.some(c=>c.path===path)){await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path));}changes.push({path,reason,before:createHash('sha256').update(before).digest('hex'),after:createHash('sha256').update(after).digest('hex'),original:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),replacement:after});await writeFile(path,after);await writeFile(base+'/changes.json',JSON.stringify(changes,null,2));}
await edit('worlds-site/src/Pages.jsx',s=>s.replace('/media/winter/library/c745c1c14e4a4917.webp','/media/winter/library/83a83f6e12e3c729.webp').replace("import 'katex/dist/katex.min.css';\n",''),'Verified existing winter asset; base CSS already imports KaTeX.');
await edit('tests/artwork-direction.test.mjs',s=>s.replace('season curation moves the portrait to its explicit gallery','season curation moves the portrait above the membership dashboard').replace("const shade=media.summer.galleries.find(x=>x.id==='shade');assert.equal(shade.images.length,1);assert.match(shade.images[0].src,/74070895/);","assert.equal(media.summer.galleries.find(x=>x.id==='shade'),undefined);assert.match(media.spring.membershipPortrait.src,/74070895/);").replace("assert.ok(main.images.every(x=>!['雪地','香港街头'].includes(x.title)))","assert.equal(main.images.length,5);assert.ok(['雪地','香港街头'].every(title=>main.images.some(x=>x.title===title)))"),'Approved policy restores travel group and moves portrait to memberships; retain palette and winter source checks.');
await edit('tests/assets-use.test.mjs',s=>s.replace("id==='travel').images.length,3","id==='travel').images.length,5"),'Five travel pictures required by final plan, not three.');
await edit('tests/compiler-readiness.test.mjs',s=>s.replace('all existing world manuscripts compile and retain the eight bilingual guides','all active world manuscripts compile and retired guides stay outside active sources').replace('assert.ok(normalized.includes(`${world}/${name}`))','assert.ok(!normalized.includes(`${world}/${name}`));\n  assert.ok(normalized.includes("autumn/tailscale-deskflow-global-proxy.md"))'),'Eight guides explicitly retired; actual technical manuscript remains compiled.');
await edit('worlds-site/src/summer-atmosphere.css',()=>`/* Open overlapping image fields: one final rule per slot and breakpoint. */
.world-summer .page-photos{width:100%;max-width:none;margin:0;padding:0}
.summer-atmosphere{--scene-ink:#24453d;--scene-muted:#617e73;--scene-line:#759f9060;position:relative;isolation:isolate;overflow:hidden;color:var(--scene-ink);background:radial-gradient(ellipse at 75% 20%,#b8dfd78c,transparent 60%),#eaf3ed;min-height:850px}
.image-field-viewport{position:absolute;inset:65px 0 145px;overflow:visible}
.image-field{--drift-x:0px;--drift-y:0px;position:absolute;left:50%;top:0;width:100%;max-width:1300px;height:100%;transform:translateX(-50%)}
.field-piece{--depth:1;position:absolute;margin:0;transform:translate(calc(var(--drift-x)*var(--depth)),calc(var(--drift-y)*var(--depth))) rotate(-1.5deg)}
.field-piece>.artwork{width:100%;height:auto}.summer-atmosphere .artwork-surface{padding:6px}
.field-piece-0{--depth:1.15;left:3%;top:35%;width:30%;z-index:4}
.field-piece-1{--depth:.28;left:5%;top:3%;width:29%;z-index:1}
.field-piece-2{--depth:.72;left:35%;top:27%;width:33%;z-index:3}
.field-piece-3{--depth:.35;right:4%;top:3%;width:29%;z-index:0}
.field-piece-4{--depth:1.3;right:4%;top:61%;width:29%;z-index:5}
.field-piece-5{--depth:.48;left:35%;top:72%;width:25%;z-index:2}
.atmosphere-heading{position:absolute;left:5%;bottom:42px;max-width:40%;pointer-events:none}
.atmosphere-heading>span{font-size:12px;color:var(--scene-muted)}
.atmosphere-heading h1{font:clamp(40px,5.3vw,76px)/1.3 var(--serif);margin:14px 0 0;letter-spacing:.08em;overflow-wrap:break-word}
.atmosphere-switch{position:absolute;right:5%;bottom:40px;z-index:6;display:flex;align-items:center;gap:20px;background:#e4efe9e6;padding:0 16px;border-radius:5px;max-width:55%;flex-wrap:wrap}
.atmosphere-switch button{padding:12px 0;min-height:44px;border-bottom:1px solid transparent;color:var(--scene-muted);font-size:12px;transition:color .25s,border-color .25s}
.atmosphere-switch button.active,.atmosphere-switch button:hover{color:var(--scene-ink);border-color:var(--scene-line)}
.atmosphere-switch button:focus-visible{outline:2px solid currentColor;outline-offset:6px}
@media(max-width:760px){
 .summer-atmosphere{min-height:1420px}.image-field-viewport{inset:48px 0 260px}.field-piece{transform:rotate(-1.5deg)}
 .field-piece-0{left:5%;top:41%;width:65%}.field-piece-1{left:6%;top:2%;width:67%}.field-piece-2{left:15%;top:24%;width:78%}
 .field-piece-3{right:5%;top:15%;width:66%}.field-piece-4{right:5%;top:63%;width:66%}.field-piece-5{left:8%;top:81%;width:63%}
 .atmosphere-heading{left:24px;bottom:110px;max-width:90%}.atmosphere-heading h1{font-size:34px;margin-top:5px}
 .atmosphere-switch{left:24px;right:24px;bottom:25px;max-width:none;gap:14px}
}
@media(prefers-reduced-motion:reduce){.field-piece{transform:rotate(-1.5deg)}.atmosphere-switch button{transition:none}}
`,'Remove all superseded gallery slot positions, perspective and shade rules; preserve approved final composition.');
await edit('worlds-site/src/style.css',s=>s.replace(/\.winter-scene\{[^}]*\}/g,'').replace(/\.winter-scene>img\{[^}]*\}/g,'').replace(/\.winter-scene>div\{[^}]*\}/g,''),'Winter banner layout is owned by active artwork rules; opening portrait rules untouched.');
await edit('worlds-site/src/artwork-direction.css',s=>s.replace('.world-winter .winter-scene{height:auto;border-radius:12px}', '.world-winter .winter-scene{position:relative;height:auto;overflow:hidden;border-radius:12px;background:#1f2746}').replace('.world-winter .winter-scene>div{left:', '.world-winter .winter-scene>div{position:absolute;left:'),'Consolidate banner rules rather than retain conflicting old crop heights.');
console.log('Refinement and changed test expectations recorded.');
