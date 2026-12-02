import {readFile,writeFile,mkdir,cp,realpath} from 'node:fs/promises';import {dirname,join} from 'node:path';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
const base='docs/audits/spring-reference-20261123',backup='docs/revisions/spring-reference-20261123',changes=[];await mkdir(base,{recursive:true});
async function edit(path,fn){const before=await readFile(path,'utf8'),after=fn(before);if(before===after)throw Error('No edit: '+path);await mkdir(dirname(join(backup,path)),{recursive:true});await cp(path,join(backup,path));await writeFile(path,after);changes.push({path,originalLines:before.split(/\r?\n/).map((text,i)=>({line:i+1,text})),beforeSha256:createHash('sha256').update(before).digest('hex'),replacement:after});await writeFile(base+'/changes.json',JSON.stringify(changes,null,2));}
await edit('worlds-site/src/Homes.jsx',s=>s.replace("[paused,setPaused]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),",'').replace(" ${paused?'motion-paused':''}",'').replace('<Fluid paused={paused}/>','<Fluid/>').replace(/<div className="spring-tools"><button className="text-button"[\s\S]*?<\/button><\/div>/,''));
await edit('worlds-site/src/effects/Effects.jsx',s=>s.replace('Fluid({paused})','Fluid()').replace("if(paused||matchMedia('(prefers-reduced-motion: reduce)').matches)","if(matchMedia('(prefers-reduced-motion: reduce)').matches)").replace('},[paused]);','},[]);').replace('key={String(paused)} ',''));
const require=createRequire(await realpath('worlds-site/node_modules/vite/package.json')),postcss=require('postcss');
await edit('worlds-site/src/style.css',s=>{const css=postcss.parse(s);function set(rule,prop,value){let found=false;rule.walkDecls(prop,d=>{d.value=value;found=true;});if(!found)rule.append({prop,value});}
css.walkRules(rule=>{
 if(rule.selector.includes('spring-tools')||rule.selector.includes('motion-paused .spring-center h1')){rule.remove();return;}
 if(rule.selector==='.spring-center'&&rule.nodes.some(d=>d.prop==='mix-blend-mode'))set(rule,'mix-blend-mode','difference');
 if(rule.selector==='.spring-center h1'&&rule.nodes.some(d=>d.prop==='background-size')){
  set(rule,'font-family',"'Trebuchet MS',Arial,sans-serif");set(rule,'font-size','clamp(76px,11.2vw,168px)');set(rule,'font-weight','700');set(rule,'line-height','1.14');set(rule,'letter-spacing','.055em');
  set(rule,'color','#bdd1dc');set(rule,'background','linear-gradient(115deg,#7c93a4 0%,#bdd1dc 30%,#6faed0 50%,#bdd1dc 70%,#7c93a4 100%)');set(rule,'background-size','230% 100%');set(rule,'filter','drop-shadow(0 0 34px #71c4e51a)');set(rule,'animation','lxTitleShimmer 15s ease-in-out infinite alternate');set(rule,'text-shadow','none');rule.walkDecls('-webkit-text-stroke',d=>d.remove());
 }
 if(rule.selector==='.spring-center h1')rule.walkDecls('font-size',d=>{if(d.value.includes('8.8vw'))d.value='clamp(66px,18vw,108px)';});
 if(rule.selector==='.welcome-script'&&rule.nodes.some(d=>d.prop==='color'))set(rule,'color','#70818a');
 if(rule.selector==='.spring-tagline'&&rule.nodes.some(d=>d.prop==='text-shadow')){set(rule,'color','#b9c4cb');set(rule,'text-shadow','0 2px 14px #000,0 1px 4px #000');}
 if(rule.selector==='.spring-motto'&&rule.nodes.some(d=>d.prop==='text-shadow')){set(rule,'color','#98a8b1');set(rule,'text-shadow','0 2px 12px #000,0 1px 4px #000');}
});
const shimmer=postcss.atRule({name:'keyframes',params:'lxTitleShimmer'});for(const [percent,value]of [['0%','0% 50%'],['100%','100% 50%']]){const frame=postcss.rule({selector:percent});frame.append({prop:'background-position',value});shimmer.append(frame);}css.append(shimmer);return css.toString();});
console.log('Restored GX404 typography and difference shimmer, with a subdued silver palette; removed pause control.');
