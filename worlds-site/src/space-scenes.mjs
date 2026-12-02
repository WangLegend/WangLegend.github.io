import {publicPath} from './static.mjs';
function artwork(value){return typeof value==='string'?{src:publicPath(value)}:value;}
export function spaceArtwork(world,media){
 const configured=media?.[world]?.spaceCover;
 if(configured)return artwork(configured);
 if(world==='summer')return media.summer?.openingBack;
 if(world==='winter')return {src:publicPath('/media/winter/library/83a83f6e12e3c729.webp')};
 if(world==='spring')return media.spring?.editorialCover;
 return media.autumn?.images?.[0];
}
export function pageArtwork(route,media){
 const configured=media?.[route.world]?.pageCovers?.[route.page];
 if(configured)return artwork(configured);
 if(route.world==='autumn'&&route.page==='articles')return media.autumn?.images?.find(i=>i.src.endsWith('/image-3.webp'));
 if(route.world==='spring'&&route.page==='memberships')return media.spring?.membershipPortrait;
 if(route.world==='spring'&&route.page==='monitor')return media.spring?.editorialCover;
 if(route.world==='winter'&&route.page==='notes')return media.winter?.images?.find(i=>i.src.endsWith('/image-5.webp'));
 return null;
}
