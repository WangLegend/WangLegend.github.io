import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const json=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const luminance=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
test('sampled artwork backplates stay readable across dark and light source images',async()=>{
 const palettes=await json('worlds-site/src/artwork-palettes.json');
 assert.ok(Object.keys(palettes).length>=29);
 const backgrounds=new Set();
 for(const [src,p]of Object.entries(palettes)){
  for(const k of ['edge','back','line','shadow','ink'])assert.match(p[k],/^#[0-9a-f]{6}$/,src);
  const a=luminance(p.ink),b=luminance(p.back);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,src);
  backgrounds.add(p.back);
 }
 assert.ok(backgrounds.size>20,'the palette must depend on each image');
});
test('season curation moves the portrait above the membership dashboard and removes automatic footer artwork',async()=>{
 const media=await json('worlds-site/public/media.json');
 for(const v of Object.values(media))assert.equal(v.pageArtwork,undefined);
 assert.equal(media.summer.galleries.find(x=>x.id==='shade'),undefined);assert.match(media.spring.membershipPortrait.src,/74070895/);
 const main=media.summer.galleries.find(x=>x.id==='travel');assert.equal(main.images.length,5);assert.ok(['雪地','香港街头'].every(title=>main.images.some(x=>x.title===title)));
 assert.match(media.winter.scene.original,/傍晚路灯/);
});
