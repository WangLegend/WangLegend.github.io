export function randomCover(items,random=Math.random){if(!items.length)return null;const value=Number(random());return items[Math.max(0,Math.min(items.length-1,Math.floor((Number.isFinite(value)?value:0)*items.length)))];}
export function imageDepth(x,y){const clamp=v=>Math.max(-1,Math.min(1,Number(v)||0));return {x:clamp(x)*8,y:clamp(y)*5};}
export function roomArrangement(items,cover){if(!items.length)return [];const center=Math.max(0,items.findIndex(item=>item.src===cover));return items.map((_,index)=>items[(index+center-2+items.length*2)%items.length]);}
