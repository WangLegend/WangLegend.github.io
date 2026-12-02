import {publicPath} from './static.mjs';
import React from 'react';

export default function KnowledgeArtwork(){
 return <figure className="knowledge-atmosphere" aria-label="人群中的银发人物，两幅原图左右相接形成一幅完整画面">
  <div className="knowledge-artwork-pair" aria-hidden="true">
   <img src={publicPath('/media/autumn/knowledge-left.jpg')} alt="" decoding="async"/>
   <img src={publicPath('/media/autumn/knowledge-right.jpg')} alt="" decoding="async"/>
  </div>
  <figcaption>BETWEEN THE CROWD AND THE QUIET</figcaption>
 </figure>;
}
