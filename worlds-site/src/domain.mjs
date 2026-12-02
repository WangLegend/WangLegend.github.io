import {worlds,worldPages,isRetiredPage} from '../../src/route-policy.mjs';
export {worlds};
export function chooseWorld(previous,random=Math.random){const pool=worlds.filter(w=>w!==previous);return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];}
export function parseRoute(path){
  const u=new URL(path,'http://local'); const [world,page='home',slug,...extra]=u.pathname.split('/').filter(Boolean);
  const lang=u.searchParams.get('lang')==='en'?'en':'zh';
  const valid=worlds.includes(world),allowed=[...(worldPages[world]||[]),'read'];
  if(isRetiredPage(path)||!valid||!allowed.includes(page)||extra.length||((page==='read')!==Boolean(slug)))return {world:valid?world:'spring',page:'404',slug:undefined,lang};
  return {world,page,slug,lang};
}
export function orderFriends(items,random=Math.random){const time=v=>typeof v==='number'?v:Date.parse(v)||0;const a=[...items].sort((a,b)=>time(a.createdAt)-time(b.createdAt));if(a.length>=10)for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function searchEntries(items,query,world){const q=query.trim().toLowerCase();if(!q)return [];return items.filter(x=>(world==='all'||x.world===world)&&x.status!=='draft').map(x=>({...x,score:((x.title??'').toLowerCase().includes(q)?10:0)+((x.summary??'')+' '+(x.tags??[]).join(' ')).toLowerCase().split(q).length-1})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);}
