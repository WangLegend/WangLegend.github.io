import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useSite} from './ui.jsx';

const moments = [
  {
    match: '7438b6e9768c4b2f', mood: 'daylight',
    zh: ['晴空与拥抱', '晴空与海风作证，紧紧抱住你的时候，世界很轻。'],
    en: ['Open Sky & Embrace', 'Under an open sky and sea breeze, holding on made the whole world feel light.'],
  },
  {
    match: 'c3c7e8944c048b58', mood: 'diner',
    zh: ['深夜 BFF', '普通的热狗、薯条和写着 BFF 的纸桶——最想留住的，原来只是和你一起吃顿饭。'],
    en: ['Late-Night BFF', 'Ordinary hotdogs, fries, and a BFF bucket—what stays longest is simply sharing a meal.'],
  },
  {
    match: '62820a3218ea767d', mood: 'sunset',
    zh: ['晚霞与兔耳朵', '橘色晚霞漫过江面，远空掠过一架小飞机，你在我头顶偷偷比了个耶。'],
    en: ['Dusk & Bunny Ears', 'Tangerine dusk spilled across the river, a tiny plane crossed the sky, and you snuck bunny ears behind my head.'],
  },
  {
    match: '153fc0b64be1a3d3', mood: 'starlight',
    zh: ['星光夜路', '路灯亮起，头顶有几颗很亮的星。牵着你的手往前跑，就不怕天黑。'],
    en: ['Starlit Road', 'Streetlights warm, a few bright stars overhead—running hand in hand, the night never felt dark.'],
  },
  {
    match: '64203fecf47d8375', mood: 'pier',
    zh: ['九月的落日', '串灯亮起，太阳慢慢沉进对岸的城市。如果九月的梦没有醒，我们就这样一直并肩坐着吧。'],
    en: ['September Sunset', 'String lights flicker on as the sun sinks behind the skyline. If September’s dream never ended, let’s just sit here side by side.'],
  },
];

const motes = Array.from({length: 16}, (_, index) => ({
  '--x': `${(index * 37 + 9) % 100}%`,
  '--y': `${(index * 23 + 7) % 100}%`,
  '--size': `${index % 3 + 1.5}px`,
  '--dur': `${8 + index % 7}s`,
  '--delay': `${-index * 1.7}s`,
}));

export default function AutumnSecret() {
  const {route, media, lang} = useSite();
  const signalAudio = active => window.dispatchEvent(new CustomEvent('lx-secret-audio', { detail: { active } }));
  const en = lang === 'en';
  const [open, setOpen] = useState(false);
  useEffect(() => () => signalAudio(false), [open]);
  const [scene, setScene] = useState(0);
  const [spread, setSpread] = useState(false);
  const [playing, setPlaying] = useState(false);
  const dialog = useRef(null);
  const close = useRef(null);
  const audio = useRef(null);
  const swipe = useRef(null);
  const strip = useRef(null);
  const photoCard = useRef(null);
  const tiltFrame = useRef(null);
  const rawMusic = media.autumn?.easterEggMusic;
  const musicSrc = typeof rawMusic === 'string' ? rawMusic : rawMusic?.src;
  const musicTitle = typeof rawMusic === 'object' ? rawMusic?.title : '';
  const images = useMemo(() => {
    const seen = new Set();
    const unique = (media.autumn?.easterEggImages || []).filter(item => {
      const key = item.sourceSha256 || item.src;
      if (!item.src || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const rank = image => {
      const index = moments.findIndex(moment => image.src.includes(moment.match));
      return index < 0 ? moments.length : index;
    };
    return unique.sort((a, b) => rank(a) - rank(b));
  }, [media.autumn?.easterEggImages]);
  const active = Math.min(scene, Math.max(0, images.length - 1));
  const current = images[active];
  const describe = image => {
    const moment = moments.find(item => image.src.includes(item.match));
    const fallback = en ? 'A moment, still together.' : '把平凡的片刻，留给身边的你。';
    const [title, caption] = moment?.[en ? 'en' : 'zh'] || [image.title || (en ? 'A shared moment' : '并肩的片刻'), fallback];
    return {title, caption, mood: moment?.mood || 'pier'};
  };
  const detail = current ? describe(current) : null;
  const tiltPhoto = event => {
    const card = photoCard.current;
    if (!card) return;
    const allowed = event.type !== 'pointerleave' && event.pointerType === 'mouse'
      && window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = allowed ? Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) : 0.5;
    const y = allowed ? Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) : 0.5;
    window.cancelAnimationFrame(tiltFrame.current);
    tiltFrame.current = window.requestAnimationFrame(() => {
      card.style.setProperty('--tilt-x', `${(0.5 - y) * 7}deg`);
      card.style.setProperty('--tilt-y', `${(x - 0.5) * 7}deg`);
      card.style.setProperty('--glint-x', `${x * 100}%`);
      card.style.setProperty('--glint-y', `${y * 100}%`);
      tiltFrame.current = null;
    });
  };

  useEffect(() => () => window.cancelAnimationFrame(tiltFrame.current), [open, spread, current?.src]);
  const navigate = direction => {
    if (images.length) setScene(value => (Math.min(value, images.length - 1) + direction + images.length) % images.length);
  };

  useEffect(() => {
    const reveal = () => {
      if (route.world !== 'autumn') return;
      setScene(0);
      setSpread(false);
      setOpen(true);
    };
    window.addEventListener('lx-autumn-secret', reveal);
    return () => window.removeEventListener('lx-autumn-secret', reveal);
  }, [route.world]);

  useEffect(() => {
    if (route.world !== 'autumn') setOpen(false);
  }, [route.world]);

  useEffect(() => {
    if (!open) return;
    const prior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close.current?.focus({preventScroll: true});
    const containFocus = event => {
      if (!dialog.current?.contains(event.target)) close.current?.focus({preventScroll: true});
    };
    document.addEventListener('focusin', containFocus);
    return () => {
      document.removeEventListener('focusin', containFocus);
      document.body.style.overflow = overflow;
      if (prior?.isConnected) prior.focus?.({preventScroll: true});
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const keydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      } else if (event.key === 'Tab') {
        event.stopPropagation();
        const controls = [...dialog.current.querySelectorAll('button:not([disabled]), [tabindex="0"]')];
        const index = controls.indexOf(document.activeElement);
        event.preventDefault();
        const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
        controls[next]?.focus();
      } else if (!event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key.toLowerCase() === 'g') {
          event.stopPropagation();
          event.preventDefault();
          setSpread(value => !value);
        } else if (!spread && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
          event.stopPropagation();
          event.preventDefault();
          navigate(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [open, spread, images.length]);

  useEffect(() => {
    if (open) strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }, [open, active]);

  useEffect(() => {
    const player = audio.current;
    if (!open || !musicSrc || !player) return;
    let disposed = false;
    let fade;
    let volume = 0.45;
    let muted = false;
    try {
      muted = localStorage.getItem('lx-muted') === '1';
      const stored = localStorage.getItem('lx-volume');
      if (stored !== null && Number.isFinite(Number(stored))) volume = Math.max(0, Math.min(1, Number(stored)));
    } catch { /* Storage can be unavailable in private contexts. */ }
    player.muted = muted;
    player.volume = 0;
    if (!muted) {
      player.play().then(() => {
        if (disposed) { player.pause(); return; }
        let step = 0;
        fade = window.setInterval(() => {
          step += 1;
          player.volume = volume * Math.min(1, step / 10);
          if (step >= 10) window.clearInterval(fade);
        }, 50);
      }).catch(() => {
        if (!disposed) { player.volume = volume; setPlaying(false); }
      });
    } else player.volume = volume;
    return () => {
      disposed = true;
      window.clearInterval(fade);
      player.pause();
      player.currentTime = 0;
    };
  }, [open, musicSrc]);

  async function toggleMusic() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused && !player.muted) {
      player.pause();
      return;
    }
    player.muted = false;
    try { await player.play(); } catch { setPlaying(false); }
  }

  if (!open || route.world !== 'autumn') return null;

  return (
    <div className="autumn-secret-backdrop" data-mood={detail?.mood || 'pier'} onClick={() => setOpen(false)}>
      <div className="secret-atmosphere" aria-hidden="true">
        <i className="secret-aurora" /><i className="secret-aurora" /><i className="secret-aurora" />
        {motes.map((style, index) => <span className="secret-mote" key={index} style={style} />)}
      </div>
      <section
        ref={dialog}
        className="autumn-secret"
        role="dialog"
        aria-modal="true"
        aria-labelledby="autumn-secret-title"
        aria-describedby="autumn-secret-subtitle"
        onClick={event => event.stopPropagation()}
      >
        {musicSrc && (
          <audio ref={audio} loop src={musicSrc} onPlay={() => { setPlaying(true); signalAudio(true); }} onPause={() => { setPlaying(false); signalAudio(false); }} />
        )}
        <header className="secret-header">
          <div className="secret-heading">
            <span className="secret-eyebrow">ROBOT DREAMS / SEPTEMBER 03</span>
            <h2 id="autumn-secret-title">{en ? 'Another September Dream' : '九月的另一场梦'}</h2>
            <p id="autumn-secret-subtitle">{en ? 'In another September, some encounters never parted.' : '有些相遇，在另一个时空里从未走散。'}</p>
          </div>
          <div className="secret-header-controls">
            <span className="secret-counter" aria-label={en ? 'Current moment' : '当前片刻'}>{String(current ? active + 1 : 0).padStart(2, '0')} / {String(images.length).padStart(2, '0')}</span>
            <button type="button" aria-pressed={spread} onClick={() => setSpread(value => !value)}>{spread ? (en ? 'Single' : '单帧') : (en ? 'Spread all' : '摊开全部')}</button>
            {musicSrc && (
              <button type="button" aria-pressed={playing} title={musicTitle || undefined} onClick={toggleMusic}>
                {playing ? (en ? 'Mute song' : '静音') : (en ? 'Play song' : '播放')}
              </button>
            )}
            <button ref={close} className="secret-close" type="button" aria-label={en ? 'Close this dream' : '合上这场梦'} onClick={() => setOpen(false)}>×</button>
          </div>
        </header>

        <div className="secret-stage">
          {!current ? <p className="secret-empty">{en ? 'A dream is on its way.' : '下一场梦，还在路上。'}</p> : spread ? (
            <div className="secret-spread" tabIndex={0} aria-label={en ? 'All shared moments' : '所有并肩的片刻'}>
              {images.map((image, index) => {
                const item = describe(image);
                return (
                  <button className="secret-postcard" type="button" key={image.sourceSha256 || image.src} onClick={() => { setScene(index); setSpread(false); }}>
                    <img src={image.src} alt={item.title} loading="lazy" />
                    <span className="secret-postcard-copy"><strong>{item.title}</strong><span>{item.caption}</span></span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className="secret-single"
              onTouchStart={event => {
                const point = event.touches[0];
                swipe.current = event.touches.length === 1 && !event.target.closest('button')
                  ? {x: point.clientX, y: point.clientY}
                  : null;
              }}
              onTouchMove={event => { if (event.touches.length !== 1) swipe.current = null; }}
              onTouchCancel={() => { swipe.current = null; }}
              onTouchEnd={event => {
                const start = swipe.current;
                swipe.current = null;
                if (!start || !event.changedTouches.length) return;
                const dx = event.changedTouches[0].clientX - start.x;
                const dy = event.changedTouches[0].clientY - start.y;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) navigate(dx < 0 ? 1 : -1);
              }}
            >
              <div className="secret-frame" onPointerMove={tiltPhoto} onPointerLeave={tiltPhoto}>
                <img key={`ambient-${current.src}`} className="secret-ambilight" src={current.src} alt="" aria-hidden="true" />
                <div key={current.src} ref={photoCard} className="secret-photo-card">
                  <img className="secret-photo" src={current.src} alt={`${detail.title} — ${detail.caption}`} draggable="false" />
                  <span className="secret-photo-glint" aria-hidden="true" />
                </div>
                <span key={`leak-${current.src}`} className="secret-light-leak" aria-hidden="true" />
                <button type="button" className="secret-arrow secret-prev" disabled={images.length < 2} aria-label={en ? 'Previous moment' : '上一幕'} onClick={() => navigate(-1)}>‹</button>
                <button type="button" className="secret-arrow secret-next" disabled={images.length < 2} aria-label={en ? 'Next moment' : '下一幕'} onClick={() => navigate(1)}>›</button>
              </div>
              <div className="secret-caption" aria-live="polite" aria-atomic="true">
                <h3 key={`title-${current.src}`}>{detail.title}</h3>
                <p key={`caption-${current.src}`}>{detail.caption}</p>
              </div>
            </div>
          )}
        </div>

        <nav ref={strip} className="secret-memory-strip" aria-label={en ? 'Shared memories' : '并肩的记忆'}>
          {images.map((image, index) => (
            <button
              key={image.sourceSha256 || image.src}
              type="button"
              aria-label={describe(image).title}
              aria-current={active === index ? 'true' : undefined}
              onClick={() => { setScene(index); setSpread(false); }}
            >
              <img src={image.src} alt="" />
              <span>{String(index + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </nav>
      </section>
    </div>
  );
}
