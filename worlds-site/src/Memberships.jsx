import React,{useEffect,useRef,useState} from 'react';
import {Icon,useSite,useData} from './ui.jsx';
import {staticMode} from './static.mjs';
import './memberships.css';
function MembershipFrame({en}){
 const frame=useRef(null),[height,setHeight]=useState(null);
 const viewport=()=>{
  const node=frame.current;if(!node)return;
  const rect=node.getBoundingClientRect(),visible=Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top);
  if(visible>0)node.contentWindow?.postMessage({type:'luxun-vip:viewport',top:Math.max(0,-rect.top),height:visible},location.origin);
 };
 useEffect(()=>{
  let queued=false;
  const update=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;viewport();});}};
  const receive=event=>{
   if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||event.data?.type!=='luxun-vip:height')return;
   const next=event.data.height;if(Number.isFinite(next)&&next>=200&&next<=30000){setHeight(Math.ceil(next)+2);update();}
  };
  addEventListener('message',receive);addEventListener('scroll',update,{passive:true});addEventListener('resize',update);update();
  return()=>{removeEventListener('message',receive);removeEventListener('scroll',update);removeEventListener('resize',update);};
 },[]);
 return <iframe ref={frame} className="vip-manager-frame" src="/spring/vip-manager/" style={height?{height}:undefined} scrolling={height?'no':'auto'} onLoad={viewport} title={en?'Lu Xun membership dashboard':'陆循的会员看板'}/>;
}
export default function Memberships(){
 const {media,lang}=useSite(),en=lang==='en',subscriptions=useData('/api/subscriptions');
 const isLocalPreview = typeof location !== 'undefined' && ['127.0.0.1', 'localhost'].includes(location.hostname);
 return <>{staticMode()?<><h1 className="membership-title"><Icon name="circle"/>{en?"Lu Xun’s membership dashboard":'陆循的会员看板'}</h1>{subscriptions.data.length?<ul>{subscriptions.data.map((s,i)=><li key={i}>{s.name}</li>)}</ul>:<p>{en?'No membership records':'暂无会员记录'}</p>}{isLocalPreview&&<a className="button" href="http://127.0.0.1:4313/spring/memberships">{en?'Open local dashboard':'打开本地订阅看板'}</a>}</>:<MembershipFrame en={en}/>}</>;
}
