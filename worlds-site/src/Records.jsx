import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useSite} from './ui.jsx';
import {publicPath} from './static.mjs';

const HISTORY = 'lx-records-listened';
function spineInk(accent) {
  const hex = String(accent || '').replace('#','');
  const full = hex.length === 3 ? hex.split('').map(c=>c+c).join('') : hex;
  if (!/^[a-f\d]{6}$/i.test(full)) return '#fff';
  const rgb = [0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722 > .179 ? '#000' : '#fff';
}
const haptic = () => { try { navigator.vibrate?.(12); } catch {} };
function embedUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'music.apple.com' && /^\/[a-z]{2}\/album\//.test(url.pathname) ? `https://embed.music.apple.com${url.pathname}` : ''; } catch { return ''; }
}
function lightBand() { const h = new Date().getHours(); return h < 6 || h >= 21 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'noon' : 'dusk'; }
function Stickers({album}) { return <>{album.isNew && <span className="record-sticker record-new">NEW</span>}{album.favorite && <span className="record-sticker record-favorite" aria-label="Favorite">★</span>}</>; }

function Shelf({number, albums, spine, playingSlug, listened, onPull, active, onActive, en, shelfRef, stack, onStack}) {
  const rail = useRef(null), motion = useRef(null), drag = useRef(null), suppressClick = useRef(false);
  useEffect(() => () => cancelAnimationFrame(motion.current), []);
  const visualVelocity = v => { rail.current?.style.setProperty('--velocity', String(Math.max(-12, Math.min(12, v * 2)))); };
  function down(e) {
    if (e.button !== 0) return;
    cancelAnimationFrame(motion.current); suppressClick.current = false;
    drag.current = {x:e.clientX, y:e.clientY, last:e.clientX, time:performance.now(), velocity:0, moved:false, pointer:e.pointerId};
    onActive();
  }
  function move(e) {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) { drag.current = null; return; }
    if (!d.moved && Math.abs(dx) < 7) return;
    d.moved = true; suppressClick.current = true;
    if (!rail.current.hasPointerCapture(e.pointerId)) rail.current.setPointerCapture(e.pointerId);
    const now = performance.now(); d.velocity = (d.last - e.clientX) / Math.max(8, now - d.time);
    rail.current.scrollLeft += d.last - e.clientX;
    visualVelocity(d.velocity); d.last = e.clientX; d.time = now;
  }
  function up() {
    const d = drag.current; drag.current = null; if (!d) return;
    let v = performance.now() - d.time > 100 ? 0 : d.velocity * 16;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function coast() {
      const el = rail.current; if (!el) return;
      const previous = el.scrollLeft; el.scrollLeft += v;
      if (Math.abs(el.scrollLeft - previous) < .5 && Math.abs(v) > 1) { if(!reduce)el.animate?.([{transform:`translateX(${-Math.sign(v)*7}px)`},{transform:'translateX(0)'}], {duration:260,easing:'ease-out'}); v *= -.25; }
      v *= .92; visualVelocity(v / 16);
      if (Math.abs(v) > .15 && !reduce) motion.current = requestAnimationFrame(coast); else visualVelocity(0);
    }
    coast();
  }
  return <section ref={shelfRef} className={`record-shelf ${active?'is-active':''}`} aria-label={`${en?'Shelf':'唱片层'} ${number}`} onFocusCapture={onActive}>
    <span className="record-row-number" aria-hidden="true">{String(number).padStart(2,'0')}</span>
    <div className={`record-rail ${spine?'is-spine':''}`} ref={rail} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={e=>{if(suppressClick.current){e.preventDefault();e.stopPropagation();suppressClick.current=false;}}}>
      {albums.map(album=><div key={album.slug} className={`record-tile ${playingSlug===album.slug?'is-playing':''}`} style={{'--accent':album.accent,'--spine-ink':spineInk(album.accent)}}>
        <button className="record-sleeve" data-record={album.slug} onClick={()=>onPull(album)} aria-label={`${album.artist} — ${album.title}`}>
          <span className="record-cover"><img loading="lazy" draggable="false" src={publicPath(album.cover)} alt=""/><Stickers album={album}/>{listened.has(album.slug)&&<span className="record-listened" title={en?'Listened':'听过'}/>}</span>
          <span className="record-spine"><strong>{album.title}</strong><small>{album.artist}</small></span><span className="record-caption"><strong>{album.title}</strong><small>{album.artist}</small></span>
        </button>
        <button className="record-set-aside" aria-label={(stack.some(x=>x.slug===album.slug)?(en?'Return ':'放回 '):(en?'Set aside ':'放到手边 '))+album.title} aria-pressed={stack.some(x=>x.slug===album.slug)} disabled={stack.length>=8&&!stack.some(x=>x.slug===album.slug)} onPointerDown={e=>e.stopPropagation()} onClick={()=>onStack(album)}>{stack.some(x=>x.slug===album.slug)?'✓':'+'}</button>
      </div>)}
    </div>
  </section>;
}

export default function Records() {
  const {lang} = useSite(), en = lang === 'en', t = (zh,english) => en ? english : zh;
  const [albums,setAlbums]=useState([]), [error,setError]=useState(''), [reload,setReload]=useState(0), [spine,setSpine]=useState(false), [active,setActive]=useState(0);
  const [selected,setSelected]=useState(null), [open,setOpen]=useState(false), [back,setBack]=useState(false), [spread,setSpread]=useState(false), [playing,setPlaying]=useState(false), [mounted,setMounted]=useState(false), [stack,setStack]=useState([]), [tray,setTray]=useState(true), [lighting,setLighting]=useState(lightBand);
  const [listened,setListened]=useState(()=>{try {const data=JSON.parse(window.localStorage.getItem(HISTORY)||'[]');return new Set(Array.isArray(data)?data.filter(x=>typeof x==='string'):[]);}catch{return new Set();}});
  const shelves=useRef([]), stage=useRef(null), iframe=useRef(null), returnFocus=useRef(null), closeButton=useRef(null), gesture=useRef(null), gestureClick=useRef(false);
  const rows=useMemo(()=>Array.from({length:Math.ceil(albums.length/6)},(_,i)=>albums.slice(i*6,i*6+6)),[albums]);
  useEffect(()=>{const controller=new AbortController();setError('');fetch(publicPath('/records.json'),{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error('records');return r.json();}).then(data=>{if(!Array.isArray(data)||!data.length)throw new Error('records');setAlbums(data);}).catch(e=>{if(e.name!=='AbortError')setError('load');});return()=>controller.abort();},[reload]);
  useEffect(()=>{const id=setInterval(()=>setLighting(lightBand()),60000);return()=>clearInterval(id);},[]);
  useEffect(()=>{if(!rows.length)return;const observer=new IntersectionObserver(entries=>{const visible=entries.filter(x=>x.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible)setActive(Number(visible.target.dataset.shelf));},{rootMargin:'-15% 0px -25% 0px',threshold:[0,.3,.6,1]});shelves.current.forEach((el,i)=>{if(el){el.dataset.shelf=i;observer.observe(el);}});return()=>observer.disconnect();},[rows]);
  function markPlaying() {
    if(!selected || !mounted)return;
    window.dispatchEvent(new Event('lx-pause-bgm'));setPlaying(true);
    setListened(previous=>{const next=new Set(previous);next.add(selected.slug);try{window.localStorage.setItem(HISTORY,JSON.stringify([...next]));}catch{}return next;});
  }
  // Apple does not expose cross-origin playback events. This is a visitor-controlled
  // visual state, also enabled when focus enters the official player, never telemetry.
  useEffect(()=>{const blur=()=>{if(document.activeElement===iframe.current)markPlaying();};window.addEventListener('blur',blur);return()=>window.removeEventListener('blur',blur);},[selected,mounted]);
  function pull(album, ready=false) {
    returnFocus.current=document.activeElement;
    if(selected?.slug!==album.slug){setPlaying(false);setMounted(ready);setBack(ready);setSpread(false);} else if(ready){setMounted(true);setBack(true);}
    setSelected(album);setOpen(true);haptic();
  }
  function close() {setOpen(false);if(!playing)setMounted(false);haptic();requestAnimationFrame(()=>returnFocus.current?.focus?.());}
  function stop() {setPlaying(false);setMounted(false);}
  function toggleStack(album) {setTray(true);setStack(previous=>previous.some(x=>x.slug===album.slug)?previous.filter(x=>x.slug!==album.slug):previous.length<8?[...previous,album]:previous);}
  function flip() {setBack(value=>{if(!value)setMounted(true);return !value;});setSpread(false);}
  useEffect(()=>{if(!open)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';stage.current?.focus();return()=>{document.body.style.overflow=previous;};},[open]);
  function keyboard(e) {
    if(open){
      if(e.key==='Escape'){e.preventDefault();close();}
      else if(e.key==='Enter' && e.target===stage.current){e.preventDefault();flip();}
      else if(e.key==='Tab') {const buttons=[...stage.current.querySelectorAll('button:not([disabled]), iframe')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');if(!buttons.length)return;const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===stage.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    const current=document.activeElement?.closest?.('[data-record]');if(!current)return;
    e.preventDefault();const row=current.closest('.record-shelf'),index=shelves.current.indexOf(row),buttons=[...row.querySelectorAll('[data-record]')],column=buttons.indexOf(current);
    let target;if(e.key==='ArrowLeft'||e.key==='ArrowRight')target=buttons[Math.max(0,Math.min(buttons.length-1,column+(e.key==='ArrowRight'?1:-1)))];else{const next=Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowDown'?1:-1)));setActive(next);const nextButtons=shelves.current[next]?.querySelectorAll('[data-record]');target=nextButtons?.[Math.min(column,nextButtons.length-1)];}target?.focus();target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  useEffect(()=>{window.addEventListener('keydown',keyboard);return()=>window.removeEventListener('keydown',keyboard);});
  function tilt(e) {if(!window.matchMedia('(hover: hover) and (pointer: fine)').matches)return;const box=e.currentTarget.getBoundingClientRect(),x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;e.currentTarget.style.setProperty('--rx',`${-y*7}deg`);e.currentTarget.style.setProperty('--ry',`${x*9}deg`);e.currentTarget.style.setProperty('--shine',`${50+x*55}%`);}
  function gestureEnd(e) {const start=gesture.current;gesture.current=null;if(!start)return;gestureClick.current=true;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)){flip();}else if(dy>100&&Math.abs(dy)>Math.abs(dx)){close();}else if(dy< -75&&back&&selected?.gatefold){setSpread(x=>!x);}else if(Math.abs(dx)<12&&Math.abs(dy)<12){flip();}}
  const playingSlug=playing?selected?.slug:null;
  return <section className={`records-page records-light-${lighting}`}>
    <header className="records-heading">
      <div className="records-title"><span className="page-label">SPRING / RECORD ROOM</span><h1>{t('唱片架','Records')}<span>{String(albums.length).padStart(2,'0')}</span></h1></div>
      <div className="record-controls">
        <div className="record-view-toggle" role="group" aria-label={t('陈列方式','Shelf view')}><button aria-pressed={!spine} onClick={()=>setSpine(false)}>{t('封面','Covers')}</button><button aria-pressed={spine} onClick={()=>setSpine(true)}>{t('书脊','Spines')}</button></div>
        <button className="record-tonal" disabled={!albums.length} onClick={()=>pull(albums[Math.floor(Math.random()*albums.length)],true)}><span aria-hidden="true">⤨</span> {t('随便来一张','Surprise me')}</button>
        {stack.length>0&&<button className="record-tonal record-tray-toggle" aria-expanded={tray} aria-controls="record-side-tray" onClick={()=>setTray(x=>!x)}>{t('手边','On the side')} <span>{stack.length}</span></button>}
      </div>
    </header>
    <p className="records-intro">{t('挑一张，让时间慢一点。','Pick a record. Stay for a side.')}</p>
    {error?<p role="alert">{t('唱片暂时没取到。','Could not load the records.')} <button onClick={()=>setReload(x=>x+1)}>{t('重试','Retry')}</button></p>:!albums.length?<p role="status">{t('正在整理唱片…','Shelving the records…')}</p>:null}
    <div className="record-collection"><div className="record-shelves">{rows.map((row,i)=><Shelf key={i} number={i+1} albums={row} spine={spine} playingSlug={playingSlug} listened={listened} onPull={pull} en={en} active={active===i} onActive={()=>setActive(i)} shelfRef={el=>shelves.current[i]=el} stack={stack} onStack={toggleStack}/>)}</div></div>
    {stack.length>0&&tray&&<aside className="record-side-stack" id="record-side-tray" aria-label={t('手边的唱片','Records on the side')}><div className="record-tray-heading"><span>{t('手边','On the side')} <small>{stack.length}/8</small></span><button onClick={()=>setTray(false)} aria-label={t('收起手边唱片','Hide side tray')}>×</button></div><div className="record-tray-albums">{stack.map(album=><div className="record-stack-item" key={album.slug}><button onClick={()=>pull(album)} aria-label={album.title}><img src={publicPath(album.cover)} loading="lazy" alt={album.title}/></button><button onClick={()=>toggleStack(album)} aria-label={t('放回','Return')+' '+album.title}>×</button></div>)}</div><button className="record-return-all" onClick={()=>setStack([])}>{t('全部放回','Return all')}</button></aside>}
    <footer className="records-footer"><span>{t('拖动翻找 · 点击抽取 · 方向键漫游','Drag to browse · Select to pull · Arrow keys to explore')}</span><button onClick={()=>{setListened(new Set());try{window.localStorage.removeItem(HISTORY);}catch{}}}>{t('清除听过印记','Clear listened marks')}</button></footer>
    {selected&&<div className={`record-stage-layer ${open?'is-open':'is-docked'}`} style={{'--record-accent':selected.accent}} aria-hidden={!open} inert={!open}>
      <div className="record-stage-backdrop" onClick={close}/>
      <div className={`record-stage ${back?'is-back':''}`} ref={stage} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-label={selected.title} tabIndex={-1}>
        <header className="record-stage-toolbar"><span>{back?'THE OTHER SIDE / SIDE B':'ON THE TURNTABLE / SIDE A'}</span><button className="record-close" ref={closeButton} onClick={close} aria-label={t('放回','Close')}>×</button></header>
        <div className="record-stage-body">
          <div className="record-front-presentation" inert={back}>
            <div className="record-stage-art" onPointerMove={tilt} onPointerLeave={e=>{e.currentTarget.style.setProperty('--rx','0deg');e.currentTarget.style.setProperty('--ry','0deg');}} onPointerDown={e=>{gestureClick.current=false;if(e.pointerType==='touch'){gesture.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}}} onPointerUp={gestureEnd} onPointerCancel={()=>{gesture.current=null;}} onClickCapture={e=>{if(gestureClick.current){e.preventDefault();e.stopPropagation();gestureClick.current=false;}}}>
              <div className={`record-vinyl ${playing?'is-spinning':''}`} style={{'--wax':selected.vinyl||'#20211f'}}><img src={publicPath(selected.cover)} alt="" loading="lazy"/></div>
              <button className={`record-stage-jacket ${back?'is-flipped':''}`} onClick={flip} aria-label={t('翻转唱片封套','Flip the sleeve')}><span className="record-stage-front"><img src={publicPath(selected.cover)} alt={selected.title} loading="lazy"/><Stickers album={selected}/></span><span className="record-stage-reverse"><span>{selected.year}</span><strong>{selected.featuredTrack}</strong></span></button>
            </div>
            <div className="record-front-info"><span className="record-year">{selected.year}</span><h2>{selected.title}</h2><p>{selected.artist}</p><div className="record-stage-actions"><button className="record-primary" onClick={flip}>{t('翻面播放','Flip & Play')} <span aria-hidden="true">↻</span></button><button onClick={()=>toggleStack(selected)} disabled={stack.length>=8&&!stack.some(x=>x.slug===selected.slug)}>{stack.some(x=>x.slug===selected.slug)?t('已放到手边 ✓','Set aside ✓'):t('放到手边','Set aside')}</button></div></div>
          </div>
          <div className={`record-back-panel ${back?'is-visible':''}`} inert={!back}>
            <div className="record-back-meta"><span className="record-year">{selected.year}</span><p>{t('先听这首','Start with')} · <strong>{selected.featuredTrack}</strong></p><button className="record-state-pill" onClick={()=>{if(playing)setPlaying(false);else markPlaying();}} aria-pressed={playing} title={t('旋转标记；请在 Apple 播放器内播放或暂停','Spin marker; play or pause in Apple’s player')}>{playing?'♫':'Ⅱ'} {playing?t('旋转中','Spinning'):t('待播放','Ready')}</button></div>
            <div className="record-back-tools"><button onClick={flip}>↶ {t('翻回封面','Show cover')}</button>{selected.gatefold&&<button aria-expanded={spread} onClick={()=>setSpread(x=>!x)}>{spread?t('合上内页','Close gatefold'):t('展开内页','Open gatefold')}</button>}{mounted&&<button onClick={stop}>{t('停止','Stop')} ■</button>}{!mounted&&<button onClick={()=>setMounted(true)}>{t('载入播放器','Load player')}</button>}</div>
            <div className="record-player-layout"><div className="record-player" onFocusCapture={()=>{if(document.activeElement===iframe.current)markPlaying();}}>{mounted&&embedUrl(selected.appleMusicUrl)&&<iframe ref={iframe} key={selected.slug} title={`Apple Music — ${selected.title}`} src={embedUrl(selected.appleMusicUrl)} height="450" allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"/>}</div><p className="record-preview-note">{t('订阅可听整首，访客可试听 30 秒','Subscribers play full tracks; guests hear 30-second previews.')}</p></div>
            {selected.gatefold&&<div className={`record-gatefold ${spread?'is-expanded':''}`} aria-hidden={!spread}><img loading="lazy" src={publicPath(selected.gatefold)} alt={t('唱片双页内封','Gatefold inner artwork')}/></div>}
            <p className="record-play-state-note">{t('在 Apple 播放器内播放或暂停；旋转标记可手动校准。','Play or pause in Apple’s player; adjust the spin marker manually.')}</p>
          </div>
        </div>
      </div>
    </div>}
    {!open&&playing&&selected&&<div className="record-mini-bar" style={{'--record-accent':selected.accent}} role="region" aria-label={t('正在播放','Now playing')}><img src={publicPath(selected.cover)} alt=""/><button onClick={()=>{returnFocus.current=document.activeElement;setOpen(true);setBack(true);}}><span>{selected.title}</span><small>{selected.artist} · {t('展开','Reopen')}</small></button><button className="record-mini-stop" onClick={stop} aria-label={t('停止','Stop')}>■</button></div>}
  </section>;
}
