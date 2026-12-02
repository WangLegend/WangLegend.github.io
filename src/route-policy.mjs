export const worlds=['spring','summer','autumn','winter'];
export const worldNames={spring:'未闻花名',summer:'夏日重现',autumn:'只有我不存在的城市',winter:'First Love'};
export const worldPages={
 spring:['home','memberships','monitor','records','tools','guestbook','search','archive'],
 summer:['home','photos','guestbook','search','archive'],
 autumn:['home','articles','knowledge','friends','guestbook','search','about','guide','credits','admin','archive','projects'],
 winter:['home','notes','guestbook','search','archive'],
};
export const retiredPages=[
 ...['spring','summer','winter'].flatMap(w=>['about','guide','credits','admin'].map(p=>`/${w}/${p}`)),
 ...worlds.flatMap(w=>[`/${w}/updates`,`/${w}/read/site-guide`,`/${w}/read/site-guide-en`]),
 '/spring/friends','/winter/tools','/winter/memberships','/winter/monitor','/summer/notes',
];
export function isRetiredPage(value){
 let path;try{path=decodeURIComponent(new URL(value,'http://local').pathname);}catch{return false;}
 path=path.replace(/\/+/g,'/').replace(/\/index\.html$/,'').replace(/\.html$/,'').replace(/\/$/,'');
 return retiredPages.includes(path);
}
export const isSpace=(world,page)=>page==='archive'||world==='autumn'&&page==='projects';
export const readingIndex=world=>world==='autumn'?'/autumn/articles':world==='winter'?'/winter/notes':`/${world}`;
