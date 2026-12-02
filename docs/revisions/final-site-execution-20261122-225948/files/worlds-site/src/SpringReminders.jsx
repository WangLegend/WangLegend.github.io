import React,{useEffect,useState} from 'react';
import {useData,api,Link,useSite} from './ui.jsx';
import {dueSoon} from './subscriptionPolicy.mjs';
export default function SpringReminders(){
 const {lang}=useSite(),en=lang==='en',session=useData('/api/session',null),[items,setItems]=useState([]),[dismissed,setDismissed]=useState(false);
 useEffect(()=>{let ignore=false;setItems([]);if(session.data?.admin)api('/api/admin/subscriptions').then(data=>{if(!ignore)setItems(dueSoon(data));}).catch(()=>{});return()=>{ignore=true;};},[session.data?.admin]);
 if(!session.data?.admin||!items.length||dismissed)return null;
 return <aside className="spring-renewal-reminder" role="status"><div><p>{en?'A small reminder':'一条小提醒'}</p><Link to="/spring/memberships">{items.map(item=>`${item.name}${en?` (${item.daysLeft===0?'due today':`in ${item.daysLeft} days`})`:`（${item.daysLeft===0?'今天到期':`${item.daysLeft}天后到期`}）`}`).join(en?', ':'、')}</Link></div><button onClick={()=>setDismissed(true)} aria-label={en?'Dismiss reminder':'收起提醒'}>×</button></aside>;
}
