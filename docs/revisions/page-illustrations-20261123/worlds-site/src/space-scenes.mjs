import {publicPath} from './static.mjs';
export function spaceArtwork(world,media){
 if(world==='summer')return media.summer?.openingBack;
 if(world==='winter')return {src:publicPath('/media/winter/library/83a83f6e12e3c729.webp')};
 if(world==='spring')return media.spring?.editorialCover;
 return media.autumn?.images?.[0];
}
