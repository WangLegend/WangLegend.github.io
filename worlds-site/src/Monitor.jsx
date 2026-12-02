import React,{useEffect,useRef,useState} from 'react';
import {useSite} from './ui.jsx';
import './monitor.css';
export const monitorUrl='https://83047295.xyz:2053/';

export default function Monitor(){
 const {lang,media}=useSite(),en=lang==='en',frame=useRef(null),[height,setHeight]=useState(null);
 const activeUrl=media.spring?.monitorUrl || import.meta.env?.VITE_MONITOR_URL || monitorUrl;
 let activeOrigin;
 try { activeOrigin=new URL(activeUrl).origin; } catch { activeOrigin=new URL(monitorUrl).origin; }
 const measure=()=>frame.current?.contentWindow?.postMessage({type:'luxun-monitor:measure'},activeOrigin);
 useEffect(()=>{
  const receive=event=>{
   if(event.origin!==activeOrigin||event.source!==frame.current?.contentWindow||event.data?.type!=='luxun-monitor:height')return;
   const next=event.data.height;
   if(Number.isFinite(next)&&next>=200&&next<=30000)setHeight(Math.ceil(next)+2);
  };
  window.addEventListener('message',receive);measure();
  return()=>window.removeEventListener('message',receive);
 },[activeUrl,activeOrigin]);
 return <section className="monitor-dashboard" aria-label={en?'Public VPS monitoring':'VPS 公开监控'}>
  <iframe ref={frame} className="monitor-frame" src={activeUrl+(activeUrl.includes('?')?'&':'?')+'lx_embed=1'} style={height?{height}:undefined} scrolling={height?'no':'auto'} onLoad={measure} title={en?'Lu Xun VPS live dashboard':'陆循 VPS 实时监控看板'} referrerPolicy="no-referrer"/>
 </section>;
}
