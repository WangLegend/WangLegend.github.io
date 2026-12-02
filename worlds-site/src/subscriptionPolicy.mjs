export const publicSubscriptions=items=>items.filter(item=>typeof item?.name==='string'&&item.name.trim()).map(item=>({name:item.name}));
export function beijingDate(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
function day(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;const time=Date.parse(value+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time/86400000:NaN;}
export function dueSoon(items,{today=beijingDate(),days=3}={}){
 const start=day(today);if(!Number.isFinite(start))return [];
 return items.filter(item=>!['cancelled','canceled','inactive','expired','paused'].includes(item.status)).map(item=>({...item,daysLeft:day(item.endDate)-start})).filter(item=>Number.isFinite(item.daysLeft)&&item.daysLeft>=0&&item.daysLeft<=days).sort((a,b)=>a.daysLeft-b.daysLeft||a.name.localeCompare(b.name));
}
