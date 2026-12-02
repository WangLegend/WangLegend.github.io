import Artwork from './Artwork.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {useSite} from './ui.jsx';
import {randomCover,roomArrangement} from './designPolicy.mjs';
import './summer-atmosphere.css';
export default function SummerAtmosphere(){
 const {media,lang}=useSite(),en=lang==='en',groups=media.summer?.galleries,[space,setSpace]=useState('travel'),[scenes,setScenes]=useState({}),room=useRef(null),frame=useRef(0),target=useRef({x:0,y:0}),current=useRef({x:0,y:0});
 useEffect(()=>{const next={};for(const group of groups||[])next[group.id]=randomCover(group.images);setScenes(next);},[groups]);
 useEffect(()=>{const animate=()=>{const a=current.current,b=target.current;a.x+=(b.x-a.x)*.07;a.y+=(b.y-a.y)*.07;if(room.current){room.current.style.setProperty('--drift-x',a.x.toFixed(3)+'px');room.current.style.setProperty('--drift-y',a.y.toFixed(3)+'px');}frame.current=requestAnimationFrame(animate);};frame.current=requestAnimationFrame(animate);return()=>cancelAnimationFrame(frame.current);},[space]);
 const move=e=>{if(e.pointerType==='touch'||!matchMedia('(min-width: 761px) and (prefers-reduced-motion: no-preference)').matches)return;const r=e.currentTarget.getBoundingClientRect();target.current={x:-(e.clientX-r.left-r.width/2)/r.width*18,y:-(e.clientY-r.top-r.height/2)/r.height*12};};
 const spaces=[{id:'shade',title:en?'Under the trees':'树荫来信',label:en?'Under the trees':'树荫来信'},{id:'travel',title:en?'Gallery':'画廊',label:en?'Gallery atmosphere':'装饰画廊'},{id:'silver',title:en?'Furina':'芙琳娜',label:en?'Furina atmosphere':'芙琳娜空间'}],images=roomArrangement(groups?.find(g=>g.id===space)?.images||[],scenes[space]?.src);
 return <section className={`summer-atmosphere atmosphere-${space}`} aria-label={en?'A summer atmosphere':'夏日氛围空间'} onPointerMove={move} onPointerLeave={()=>{target.current={x:0,y:0};}}>{<div className="image-field-viewport" aria-label={en?'Overlapping pictures in an open space':'多幅画面自由交叠的氛围空间'}><div className="image-field" ref={room}>{images.map((item,index)=><figure className={`field-piece field-piece-${index%6}`} key={item.src}><Artwork image={item}/></figure>)}</div></div>}<header className="atmosphere-heading"><span>{en?'A quiet corner of summer':'夏日一隅'}</span><h1>{spaces.find(item=>item.id===space).title}</h1></header><nav className="atmosphere-switch" aria-label={en?'Choose an atmosphere':'切换氛围空间'}>{spaces.map(item=><button key={item.id} className={space===item.id?'active':''} aria-pressed={space===item.id} onClick={()=>setSpace(item.id)}>{item.label}</button>)}</nav></section>;
}
