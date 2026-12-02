import React from 'react';
import {Icon,PageHead,useSite} from './ui.jsx';
import './monitor.css';

export const monitorUrl='https://83047295.xyz:2053/';

export default function Monitor(){
 const {lang}=useSite(),en=lang==='en';
 return <>
  <PageHead label="MONITOR" title={en?'Service monitor':'服务探针'}>
   {en?'A live view of the server: resources, traffic and time online.':'看看服务器此刻的状态：资源、流量，以及安静运行的时间。'}
  </PageHead>
  <section className="monitor-dashboard" aria-label={en?'Public VPS monitoring':'VPS 公开监控'}>
   <div className="monitor-toolbar">
    <span>Komari · SAO <span className="monitor-public-label">{en?'Public dashboard':'公开看板'}</span></span>
   </div>
   <iframe className="monitor-frame" src={monitorUrl} title={en?'Lu Xun VPS live dashboard':'陆循 VPS 实时监控看板'} referrerPolicy="no-referrer"/>
   <p className="monitor-footnote">
    <span>{en?'Metrics are collected on the VPS.':'数据由 VPS 上的探针采集。'}</span>{' '}
    <a href={monitorUrl} target="_blank" rel="noopener noreferrer">{en?'Open full dashboard':'独立打开看板'} <Icon name="arrow" size={13}/></a>
   </p>
  </section>
 </>;
}
