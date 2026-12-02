import React from 'react';
import Artwork from './Artwork.jsx';
import {Icon,useSite,useData} from './ui.jsx';
import {staticMode} from './static.mjs';
export default function Memberships(){
 const {media,lang}=useSite(),en=lang==='en',subscriptions=useData('/api/subscriptions');
 const opening=<Artwork className="membership-portrait" image={media.spring?.membershipPortrait} alt={en?'A summer scene under the trees':'树荫下的夏日场景'} loading="eager"/>;
 return <>{opening}{staticMode()?<><h1 className="membership-title"><Icon name="circle"/>{en?"Lu Xun’s membership dashboard":'陆循的会员看板'}</h1><p>{en?'Open the local dashboard to manage subscriptions.':'打开本地看板继续管理。'}</p>{subscriptions.data.length?<ul>{subscriptions.data.map((s,i)=><li key={i}>{s.name}</li>)}</ul>:<p>{en?'No membership records':'暂无会员记录'}</p>}<a className="button" href="http://127.0.0.1:4313/spring/memberships">{en?'Open local dashboard':'打开本地订阅看板'}</a></>:<iframe className="vip-manager-frame" src="/spring/vip-manager/" title={en?'Lu Xun membership dashboard':'陆循的会员看板'}/>}</>;
}
