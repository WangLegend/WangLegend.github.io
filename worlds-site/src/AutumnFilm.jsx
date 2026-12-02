import {publicPath} from './static.mjs';
import React, {useEffect, useRef, useState} from 'react';
import {useSite, Link} from './ui.jsx';
import {scanCoordinates, shouldToggleExposure} from './effects/autumnExposure.mjs';


export default function AutumnFilm() {
  const {lang, go, media} = useSite();
  const original = media.autumn?.hero?.original || publicPath('/media/autumn/hero-original.jpg');
  const negativeImage = media.autumn?.hero?.negative || publicPath('/media/autumn/hero-negative.jpg');
  const en = lang === 'en';
  const [negative, setNegative] = useState(false);
  const [changing, setChanging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [signalImage, setSignalImage] = useState(negativeImage);
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = useRef(null);
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const busy = useRef(false);
  const timers = useRef(new Set());
  const frame = useRef(0);
  const target = useRef(null);

  useEffect(() => {
    setSignalImage(negative ? original : negativeImage);
  }, [original, negativeImage]);

  function schedule(callback, delay) {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, delay);
    timers.current.add(timer);
    return timer;
  }

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => {
      preference.removeEventListener('change', update);
      timers.current.forEach(clearTimeout);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  function clearScan() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    target.current = null;
    const element = root.current;
    if (!element) return;
    element.style.setProperty('--scan-active', '0');
    element.style.setProperty('--depth-x', '0px');
    element.style.setProperty('--depth-y', '0px');
    element.style.setProperty('--tilt-x', '0deg');
    element.style.setProperty('--tilt-y', '0deg');
  }

  function move(event) {
    if (reduced || busy.current || leaving) return;
    if (event.pointerType === 'touch' && !gesture.current) return;
    if (gesture.current) {
      gesture.current.travel = Math.max(gesture.current.travel, Math.hypot(event.clientX - gesture.current.startX, event.clientY - gesture.current.startY));
    }
    target.current = {clientX: event.clientX, clientY: event.clientY};
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const element = root.current;
      if (!element || !target.current) return;
      const point = scanCoordinates(target.current.clientX, target.current.clientY, element.getBoundingClientRect());
      element.style.setProperty('--scan-x', point.x + 'px');
      element.style.setProperty('--scan-y', point.y + 'px');
      element.style.setProperty('--scan-active', '1');
      element.style.setProperty('--depth-x', point.nx * 8 + 'px');
      element.style.setProperty('--depth-y', point.ny * 6 + 'px');
      element.style.setProperty('--tilt-x', -point.ny * 3.5 + 'deg');
      element.style.setProperty('--tilt-y', point.nx * 5 + 'deg');
    });
  }

  function down(event) {
    if (!event.isPrimary || event.button > 0) return;
    suppressClick.current = false;
    gesture.current = {startX: event.clientX, startY: event.clientY, started: performance.now(), travel: 0};
    move(event);
    if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture(event.pointerId);
  }

  function up(event) {
    const previous = gesture.current;
    if (previous) {
      suppressClick.current = !shouldToggleExposure({...previous, endX: event.clientX, endY: event.clientY, elapsed: performance.now() - previous.started});
    }
    gesture.current = null;
    if (event.pointerType !== 'mouse') clearScan();
  }

  function cancel() {
    gesture.current = null;
    suppressClick.current = true;
    clearScan();
  }

  function toggle(event) {
    if (event.detail !== 0 && suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (busy.current || leaving) return;
    clearScan();
    if (reduced) {
      setNegative(value => !value);
      return;
    }
    busy.current = true;
    setSignalImage(negative ? original : negativeImage);
    setChanging(true);
    schedule(() => setNegative(value => !value), 240);
    schedule(() => { setChanging(false); busy.current = false; }, 660);
  }

  function enterKnowledge(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (leaving) return;
    clearScan();
    setLeaving(true);
    if (reduced) {
      go('/autumn/knowledge');
      return;
    }
    schedule(() => go('/autumn/knowledge'), 560);
  }

  const opposite = negative ? original : negativeImage;
  const classes = ['autumn-film', 'spectrum-film', negative ? 'is-negative' : '', changing ? 'is-changing' : '', leaving ? 'is-entering-knowledge' : '', reduced ? 'is-reduced-motion' : ''].filter(Boolean).join(' ');

  return (
    <section ref={root} className={classes} style={{'--opposite-image': `url("${opposite}")`, '--signal-image': `url("${signalImage}")`}}>
      <button
        className="autumn-film-images spectrum-surface"
        aria-label={negative ? (en ? 'Scan or switch to original' : '扫描画面或切换到原色') : (en ? 'Scan or switch to negative' : '扫描画面或切换到底片')}
        aria-pressed={negative}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onLostPointerCapture={() => { gesture.current = null; }}
        onPointerLeave={cancel}
        onClick={toggle}
      >
        <span className="exposure-image-stack" aria-hidden="true">
          <img className="film-original" src={original} alt="" fetchPriority="high" />
          <img className="film-negative" src={negativeImage} alt="" />
          <span className="spectrum-scan-window" />
        </span>
        <span className="spectrum-grain" aria-hidden="true" />
        <span className="spectrum-reticle" aria-hidden="true">
          <span className="spectrum-reticle-label">SPECTRAL SCAN</span><i /><b />
        </span>
        <span className="spectrum-signal" aria-hidden="true">
          {Array.from({length: 7}, (_, index) => (
            <span className="spectrum-signal-slice" key={index} style={{'--slice-index': index, clipPath: `inset(${index * 100 / 7}% 0 ${100 - (index + 1) * 100 / 7}% 0)`}} />
          ))}
        </span>
      </button>
      <div className="spectrum-topline" aria-hidden="true">
        <span>EXPOSURE / 0{negative ? '2' : '1'}</span>
        <span className="spectrum-line" />
        <span>{negative ? 'CHROMATIC NEGATIVE' : 'VISIBLE SPECTRUM'}</span>
      </div>
      <span className="autumn-film-switch" aria-live="polite">
        {changing ? (en ? 'RECONSTRUCTING' : '信号重构中') : negative ? (en ? 'NEGATIVE' : '底片') : (en ? 'ORIGINAL' : '原色')}
      </span>
      <div className="autumn-film-content">
        <p>WRITING / KNOWLEDGE / A DIFFERENT EXPOSURE</p>
        <h1>{en ? <>Keep exploring.<br />Keep a record.</> : <>把折腾的过程，<br />慢慢写下来。</>}</h1>
        <p>{en ? 'Words to share. Notes to keep.' : '写下可以分享的文字，也留住属于自己的理解。'}</p>
        <nav aria-label={en ? 'Explore this world' : '进入秋季内容'}>
          <Link to="/autumn/articles">{en ? 'Read the blog' : '进入博客'} ↗</Link>
          <Link to="/autumn/knowledge" className="spectrum-knowledge-link" onClick={enterKnowledge}>{en ? 'Personal knowledge' : '私人知识库'} ↗</Link>
          <Link to="/autumn/projects">{en ? 'Projects' : '看看项目'} ↗</Link>
        </nav>
      </div>
      {negative && !changing && !leaving && (
        <button
          className="autumn-secret-trigger"
          type="button"
          aria-label={en ? 'What if we never parted?' : '如果那一天，没有走散呢？'}
          onClick={event => {
            event.stopPropagation();
            clearScan();
            window.dispatchEvent(new Event('lx-autumn-secret'));
          }}
        >
          <span className="autumn-secret-spark" aria-hidden="true" />
          <span className="autumn-secret-date">Sep. · 03</span>
          <span className="autumn-secret-whisper">{en ? 'What if we never parted?' : '如果那一天，没有走散呢？'}</span>
        </button>
      )}
      <div className="spectrum-quiet-gate" aria-hidden="true">
        <span /><span /><p>{en ? 'ENTERING THE QUIET ARCHIVE' : '进入静默档案'}</p>
      </div>
    </section>
  );
}
