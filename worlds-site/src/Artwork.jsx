import React from 'react';
import palettes from './artwork-palettes.json';

export function artworkStyle(src=''){
 const key=Object.keys(palettes).find(key=>src.endsWith(key)),p=palettes[key];
 return p?{'--art-edge':p.edge,'--art-back':p.back,'--art-line':p.line,'--art-shadow':p.shadow,'--art-ink':p.ink,'--art-image':`url("${src}")`}:{};
}

export default function Artwork({image,alt,caption,className='',fade=false,loading='lazy'}){
 if(!image?.src)return null;
 return <figure className={`artwork ${fade?'artwork-fade':'artwork-framed'} ${className}`} style={artworkStyle(image.src)}>
  <div className="artwork-surface"><img src={image.src} width={image.width} height={image.height} alt={alt||image.title||''} loading={loading}/></div>
  {caption&&<figcaption>{caption}</figcaption>}
 </figure>;
}
