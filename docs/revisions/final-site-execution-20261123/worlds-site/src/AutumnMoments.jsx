import React from 'react';
import {useSite} from './ui.jsx';
import './autumn-moments.css';

export default function AutumnMoments(){
 const {media,lang}=useSite(),en=lang==='en';
 const seen=new Set(),images=(media.autumn?.easterEggImages||[]).filter(image=>{if(seen.has(image.src))return false;seen.add(image.src);return true;});
 if(!images.length)return null;
 return <section className="autumn-moments" aria-labelledby="autumn-moments-title"><header><h2 id="autumn-moments-title">{en?'A few moments together.':'一些相遇，留在这里。'}</h2></header><div className="moments-field">{images.map((image,index)=><figure className={`moment-piece moment-piece-${index}`} key={image.src}><img src={image.src} width={image.width} height={image.height} loading="lazy" alt={en?`A moment with the little robots ${index+1}`:`小机器人的日常片刻 ${index+1}`}/></figure>)}</div></section>;
}
