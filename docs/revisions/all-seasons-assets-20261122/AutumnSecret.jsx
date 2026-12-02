import React,{useEffect,useRef,useState} from 'react';
import {useSite} from './ui.jsx';
import './autumn-secret.css';
export default function AutumnSecret(){
 const {route,media,lang}=useSite(),[open,setOpen]=useState(false),close=useRef(null),images=media.autumn?.easterEggImages||[],en=lang==='en';
 useEffect(()=>{const reveal=()=>{if(route.world==='autumn')setOpen(true);};addEventListener('lx-autumn-secret',reveal);return()=>removeEventListener('lx-autumn-secret',reveal);},[route.world]);
 useEffect(()=>{if(route.world!=='autumn')setOpen(false);},[route.world]);
 useEffect(()=>{if(!open)return;const prior=document.activeElement,overflow=document.body.style.overflow;document.body.style.overflow='hidden';close.current?.focus();const key=e=>{if(e.key==='Escape')setOpen(false);if(e.key==='Tab'){e.preventDefault();close.current?.focus();}};addEventListener('keydown',key);return()=>{removeEventListener('keydown',key);document.body.style.overflow=overflow;prior?.focus?.();};},[open]);
 if(!open)return null;
 return <div className="autumn-secret-backdrop" onClick={()=>setOpen(false)}><section className="autumn-secret" role="dialog" aria-modal="true" aria-labelledby="autumn-secret-title" onClick={e=>e.stopPropagation()}><header><div><h2 id="autumn-secret-title">{en?'An unexpected encounter':'偶遇'}</h2><p>{en?'Some moments stay with us.':'有些相遇，留在这里。'}</p></div><button ref={close} onClick={()=>setOpen(false)} aria-label={en?'Close this encounter':'合上这一段相遇'}>×</button></header><div className="autumn-secret-images">{images.map((image,index)=><figure key={image.src}><img src={image.src} alt={en?`A hidden moment ${index+1}`:`藏起来的片刻 ${index+1}`} loading="lazy"/></figure>)}</div></section></div>;
}
