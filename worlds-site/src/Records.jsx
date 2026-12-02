import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useSite} from './ui.jsx';
import {publicPath} from './static.mjs';

const HISTORY = 'lx-records-listened';
const moodEnglish = {'雨天':'Rainy days','午后':'Afternoons','深夜':'Late nights'};
const haptic = () => { try { navigator.vibrate?.(12); } catch {} };
function embedUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'music.apple.com' && /^\/[a-z]{2}\/album\//.test(url.pathname) ? `https://embed.music.apple.com${url.pathname}` : ''; } catch { return ''; }
}
function lightBand() { const h = new Date().getHours(); return h < 6 || h >= 21 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'noon' : 'dusk'; }
function Stickers({album}) { return <>{album.isNew && <span className="record-sticker record-new">NEW</span>}{album.favorite && <span className="record-sticker record-favorite" aria-label="Favorite">★</span>}</>; }

function Shelf({mood, albums, spine, playingSlug, listened, onPull, active, onActive, en, shelfRef}) {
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
  return <section ref={shelfRef} className={`record-shelf ${active?'is-active':''}`} aria-label={en ? moodEnglish[mood] || mood : mood} onFocusCapture={onActive}>
    <div className={`record-rail ${spine?'is-spine':''}`} ref={rail} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={e=>{if(suppressClick.current){e.preventDefault();e.stopPropagation();suppressClick.current=false;}}}>
      <div className="record-placard"><span>{String(albums.length).padStart(2,'0')} RECORDS</span><h2>{en ? moodEnglish[mood] || mood : mood}</h2><small>{en ? mood : moodEnglish[mood]}</small></div>
      {albums.map((album,i)=><button key={album.slug} className={`record-sleeve ${playingSlug===album.slug?'is-playing':''}`} data-record={album.slug} style={{'--accent':album.accent,'--lean':`${(i%3-1)*2}deg`}} onClick={()=>onPull(album)} aria-label={`${album.artist} — ${album.title}`}>
        <span className="record-cover"><img loading="lazy" draggable="false" src={publicPath(album.cover)} alt=""/><Stickers album={album}/>{listened.has(album.slug)&&<span className="record-listened" title={en?'Listened':'听过'}>◌</span>}</span>
        <span className="record-spine">{album.artist} · {album.title}</span><span className="record-caption">{album.title}<small>{album.artist}</small></span>{playingSlug===album.slug&&<span className="record-playing-mark">♫</span>}
      </button>)}
    </div><div className="record-ledge"/>
  </section>;
}

export default function Records() {
  const {lang} = useSite(), en = lang === 'en', t = (zh,english) => en ? english : zh;
  const [albums,setAlbums]=useState([]), [error,setError]=useState(''), [reload,setReload]=useState(0), [spine,setSpine]=useState(false), [active,setActive]=useState(0);
  const [selected,setSelected]=useState(null), [open,setOpen]=useState(false), [back,setBack]=useState(false), [spread,setSpread]=useState(false), [playing,setPlaying]=useState(false), [mounted,setMounted]=useState(false), [stack,setStack]=useState([]), [lighting,setLighting]=useState(lightBand);
  const [listened,setListened]=useState(()=>{try {const data=JSON.parse(window.localStorage.getItem(HISTORY)||'[]');return new Set(Array.isArray(data)?data.filter(x=>typeof x==='string'):[]);}catch{return new Set();}});
  const shelves=useRef([]), stage=useRef(null), iframe=useRef(null), returnFocus=useRef(null), closeButton=useRef(null), gesture=useRef(null), gestureClick=useRef(false);
  const moods=useMemo(()=>[...new Set(albums.map(x=>x.mood))],[albums]);
  useEffect(()=>{const controller=new AbortController();setError('');fetch(publicPath('/records.json'),{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error('records');return r.json();}).then(data=>{if(!Array.isArray(data)||!data.length)throw new Error('records');setAlbums(data);}).catch(e=>{if(e.name!=='AbortError')setError('load');});return()=>controller.abort();},[reload]);
  useEffect(()=>{const id=setInterval(()=>setLighting(lightBand()),60000);return()=>clearInterval(id);},[]);
  useEffect(()=>{if(!moods.length)return;const observer=new IntersectionObserver(entries=>{const visible=entries.filter(x=>x.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible)setActive(Number(visible.target.dataset.shelf));},{rootMargin:'-15% 0px -25% 0px',threshold:[0,.3,.6,1]});shelves.current.forEach((el,i)=>{if(el){el.dataset.shelf=i;observer.observe(el);}});return()=>observer.disconnect();},[moods]);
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
  function flip() {setBack(value=>{if(!value)setMounted(true);return !value;});setSpread(false);}
  useEffect(()=>{if(!open)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';stage.current?.focus();return()=>{document.body.style.overflow=previous;};},[open]);
  function keyboard(e) {
    if(open){
      if(e.key==='Escape'){e.preventDefault();close();}
      else if(e.key==='Enter' && e.target===stage.current){e.preventDefault();flip();}
      else if(e.key==='Tab') {const buttons=[...stage.current.querySelectorAll('button:not([disabled]), iframe')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');if(!buttons.length)return;const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    const current=document.activeElement?.closest?.('[data-record]');if(!current)return;
    e.preventDefault();const row=current.closest('.record-shelf'),index=shelves.current.indexOf(row),buttons=[...row.querySelectorAll('[data-record]')],column=buttons.indexOf(current);
    let target;if(e.key==='ArrowLeft'||e.key==='ArrowRight')target=buttons[Math.max(0,Math.min(buttons.length-1,column+(e.key==='ArrowRight'?1:-1)))];else{const next=Math.max(0,Math.min(moods.length-1,index+(e.key==='ArrowDown'?1:-1)));setActive(next);const nextButtons=shelves.current[next]?.querySelectorAll('[data-record]');target=nextButtons?.[Math.min(column,nextButtons.length-1)];}target?.focus();target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
  }
  useEffect(()=>{window.addEventListener('keydown',keyboard);return()=>window.removeEventListener('keydown',keyboard);});
  function tilt(e) {if(!window.matchMedia('(hover: hover) and (pointer: fine)').matches)return;const box=e.currentTarget.getBoundingClientRect(),x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;e.currentTarget.style.setProperty('--rx',`${-y*7}deg`);e.currentTarget.style.setProperty('--ry',`${x*9}deg`);e.currentTarget.style.setProperty('--shine',`${50+x*55}%`);}
  function gestureEnd(e) {const start=gesture.current;gesture.current=null;if(!start)return;gestureClick.current=true;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)){flip();}else if(dy>100&&Math.abs(dy)>Math.abs(dx)){close();}else if(dy< -75&&back&&selected?.gatefold){setSpread(x=>!x);}else if(Math.abs(dx)<12&&Math.abs(dy)<12){flip();}}
  const playingSlug=playing?selected?.slug:null;
  return <section className={`records-page records-light-${lighting}`}>
    <header className="records-heading"><span className="page-label">SPRING / A SMALL COLLECTION</span><h1>{t('唱片架','Records')}</h1><p>{t('光落在唱片上。挑一张，让时间慢一点。','A little light, a few records. Stay for a side.')}</p></header>
    <div className="record-controls"><div className="record-shelf-tabs" aria-label={t('选择一层','Choose a shelf')}>{moods.map((m,i)=><button key={m} aria-pressed={i===active} onClick={()=>{setActive(i);shelves.current[i]?.scrollIntoView({behavior:'smooth',block:'center'});}}>{String(i+1).padStart(2,'0')} {en?moodEnglish[m]||m:m}</button>)}</div><button aria-pressed={spine} onClick={()=>setSpine(x=>!x)}>{spine?t('封面视图','Cover view'):t('书脊视图','Spine view')}</button><button disabled={!albums.length} onClick={()=>pull(albums[Math.floor(Math.random()*albums.length)],true)}>{t('随便来一张','Surprise me')} ↗</button></div>
    {error?<p role="alert">{t('唱片暂时没取到。','Could not load the records.')} <button onClick={()=>setReload(x=>x+1)}>{t('重试','Retry')}</button></p>:!albums.length?<p role="status">{t('正在整理唱片…','Shelving the records…')}</p>:null}
    <div className="record-collection"><div className="record-shelves">{moods.map((m,i)=><Shelf key={m} mood={m} albums={albums.filter(a=>a.mood===m)} spine={spine} playingSlug={playingSlug} listened={listened} onPull={pull} en={en} active={active===i} onActive={()=>setActive(i)} shelfRef={el=>shelves.current[i]=el}/>)}</div>
      <aside className="record-side-stack"><h2>{t('手边的一摞','On the side')} <small>{stack.length}/8</small></h2>{!stack.length&&<p>{t('把想听的，先放在手边。','Keep a few within reach.')}</p>}<div>{stack.map((album,i)=><div className="record-stack-item" key={album.slug} style={{'--stack-lean':`${i%2?3:-3}deg`}}><button onClick={()=>pull(album)} aria-label={album.title}><img src={publicPath(album.cover)} loading="lazy" alt={album.title}/></button><button onClick={()=>setStack(s=>s.filter(a=>a.slug!==album.slug))} aria-label={t('放回','Return')+' '+album.title}>×</button></div>)}</div>{stack.length>0&&<button onClick={()=>setStack([])}>{t('全部放回','Return all')}</button>}</aside>
    </div>
    <footer className="records-footer"><span>{t('拖动翻找 · 点击抽取 · 方向键漫游','Drag to browse · Select to pull · Arrow keys to explore')}</span><button onClick={()=>{setListened(new Set());try{window.localStorage.removeItem(HISTORY);}catch{}}}>{t('清除听过印记','Clear listened marks')}</button></footer>
    {selected&&<div className={`record-stage-layer ${open?'is-open':'is-docked'}`} style={{'--record-accent':selected.accent}} aria-hidden={!open}>
      <div className="record-stage-backdrop" onClick={close}/>
      <div className={`record-stage ${back?'is-back':''}`} ref={stage} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-label={selected.title} tabIndex={-1}>
        <header className="record-stage-toolbar"><span>{selected.artist} / {selected.title}</span><button ref={closeButton} onClick={close}>{t('放回','Close')} ×</button></header>
        <div className="record-stage-body"><div className="record-stage-art" onPointerMove={tilt} onPointerLeave={e=>{e.currentTarget.style.setProperty('--rx','0deg');e.currentTarget.style.setProperty('--ry','0deg');}} onPointerDown={e=>{gestureClick.current=false;if(e.pointerType==='touch'){gesture.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}}} onPointerUp={gestureEnd} onPointerCancel={()=>{gesture.current=null;}} onClickCapture={e=>{if(gestureClick.current){e.preventDefault();e.stopPropagation();gestureClick.current=false;}}}>
          <div className={`record-vinyl ${playing?'is-spinning':''} ${selected.vinyl?'is-colored':''}`} style={{'--wax':selected.vinyl||'#20211f'}}><img src={publicPath(selected.cover)} alt="" loading="lazy"/></div>
          <button className={`record-stage-jacket ${back?'is-flipped':''}`} onClick={flip} aria-label={t('翻转唱片封套','Flip the sleeve')}><span className="record-stage-front"><img src={publicPath(selected.cover)} alt={selected.title} loading="lazy"/><Stickers album={selected}/></span><span className="record-stage-reverse"><span>{selected.year}</span><span>{t('先听这首','Start with')}<strong>{selected.featuredTrack}</strong></span></span></button>
        </div>
        <div className={`record-back-panel ${back?'is-visible':''}`} inert={!back}>
          <div className="record-back-meta"><span>{t('年份','Year')} <strong>{selected.year}</strong></span><span>{t('先听这首','Start with')} <strong>{selected.featuredTrack}</strong></span></div>
          <div className="record-player-layout"><div className="record-player" onFocusCapture={()=>{if(document.activeElement===iframe.current)markPlaying();}}>{mounted&&embedUrl(selected.appleMusicUrl)&&<iframe ref={iframe} key={selected.slug} title={`Apple Music — ${selected.title}`} src={embedUrl(selected.appleMusicUrl)} height="450" allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"/>}</div><p className="record-preview-note">{t('订阅可听整首，访客可试听 30 秒','Subscribers play full tracks; guests hear 30-second previews.')}</p></div>
        </div></div>
        <div className="record-stage-actions"><button onClick={flip}>{back?t('看封面','Show cover'):t('翻到背面 · 播放器','Flip · Player')}</button><button disabled={stack.length>=8||stack.some(x=>x.slug===selected.slug)} onClick={()=>setStack(s=>s.length<8&&!s.some(x=>x.slug===selected.slug)?[...s,selected]:s)}>{stack.some(x=>x.slug===selected.slug)?t('已放在手边','Set aside'):stack.length>=8?t('手边已满','Stack full'):t('放在手边','Set aside')}</button><button onClick={()=>{setMounted(true);setBack(true);}}>{t('准备播放器','Ready player')}</button>{mounted&&<button onClick={markPlaying} aria-pressed={playing}>{t('标记正在播放','Mark as playing')} ♫</button>}{(mounted||playing)&&<button onClick={stop}>{t('停止','Stop')} ■</button>}{back&&selected.gatefold&&<button aria-expanded={spread} onClick={()=>setSpread(x=>!x)}>{spread?t('合上内页','Close gatefold'):t('展开内页','Open gatefold')}</button>}</div>
        {back&&selected.gatefold&&<div className={`record-gatefold ${spread?'is-expanded':''}`} aria-hidden={!spread}><img loading="lazy" src={publicPath(selected.gatefold)} alt={t('唱片双页内封','Gatefold inner artwork')}/></div>}
        <p className="record-play-state-note">{t('在 Apple 播放器内播放或暂停；旋转标记可手动校准，停止会结束播放。','Play or pause inside Apple’s player; adjust the spin marker manually. Stop ends playback.')}</p>{playing&&<button className="record-spin-toggle" onClick={()=>setPlaying(false)}>{t('暂停旋转标记（请同时暂停播放器）','Pause spin marker (also pause the player)')}</button>}
      </div>
    </div>}
    {!open&&playing&&selected&&<div className="record-mini-bar" role="region" aria-label={t('正在播放','Now playing')}><img src={publicPath(selected.cover)} alt=""/><button onClick={()=>{setOpen(true);setBack(true);}}><span>♫ {selected.title}</span><small>{selected.artist} · {t('展开','Reopen')}</small></button><button onClick={stop}>{t('停止','Stop')} ■</button></div>}
  </section>;
}
