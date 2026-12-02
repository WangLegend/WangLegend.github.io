import React,{useEffect,useState} from 'react';
import {useSite} from './ui.jsx';
import {randomCover} from './designPolicy.mjs';
import './summer-atmosphere.css';
export default function SummerAtmosphere(){
 const {media,lang}=useSite(),en=lang==='en',groups=media.summer?.galleries,[space,setSpace]=useState('travel'),[scenes,setScenes]=useState({});
 useEffect(()=>{const next={};for(const group of groups||[])next[group.id]=randomCover(group.images);setScenes(next);},[groups]);
 const spaces=[{id:'travel',title:en?'Gallery':'画廊',label:en?'Gallery atmosphere':'装饰画廊'},{id:'silver',title:en?'Furina':'芙琳娜',label:en?'Furina atmosphere':'芙琳娜空间'}];
 return <section className={`summer-atmosphere atmosphere-${space}`} aria-label={en?'A summer atmosphere':'夏日氛围空间'}><div className="atmosphere-backdrops" aria-hidden="true">{spaces.map(item=><div className={space===item.id?'atmosphere-backdrop active':'atmosphere-backdrop'} key={item.id}>{scenes[item.id]&&<img src={scenes[item.id].src} alt="" fetchPriority={space===item.id?'high':'auto'}/>}</div>)}</div><div className="atmosphere-shade"/><header className="atmosphere-heading"><span>{en?'A quiet corner of summer':'夏日一隅'}</span><h1>{spaces.find(item=>item.id===space).title}</h1></header><nav className="atmosphere-switch" aria-label={en?'Choose an atmosphere':'切换氛围空间'}>{spaces.map(item=><button key={item.id} className={space===item.id?'active':''} aria-pressed={space===item.id} onClick={()=>setSpace(item.id)}>{item.label}</button>)}</nav></section>;
}
