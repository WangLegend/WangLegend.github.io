import React from 'react';
import {PageHead,useSite} from './ui.jsx';
import {staticMode} from './static.mjs';

export default function Memberships(){
 const {lang}=useSite(),en=lang==='en';
 if(staticMode())return <><PageHead title={en?'Subscription dashboard':'订阅备忘录'}/><p>{en?'Open the local dashboard to view and manage your subscriptions.':'打开本地看板，查看完整订阅与费用，继续管理。'}</p><a className="button" href="http://127.0.0.1:4313/spring/memberships">{en?'Open local dashboard':'打开本地订阅看板'}</a></>;
 return <iframe className="vip-manager-frame" src="/spring/vip-manager/" title={en?'VIP Manager subscription dashboard':'VIP Manager 订阅看板'}/>;
}
