/* Only the site's embedded view changes; the standalone dashboard stays intact. */
(() => {
  if (window.parent === window || new URLSearchParams(location.search).get('lx_embed') !== '1') return;
  let parentOrigin = null;
  document.documentElement.classList.add('luxun-monitor-embed');
  const style = document.createElement('style');
  style.textContent = `
    html.luxun-monitor-embed, .luxun-monitor-embed body { background: transparent !important; min-height: 0 !important; height: auto !important; overflow: hidden !important; }
    html.luxun-monitor-embed {
      --surface: transparent !important; --surface-a: transparent !important; --surface-bg: transparent !important;
      --surface-elev: transparent !important; --surface-elev-a: transparent !important; --surface-sunken: transparent !important;
      --bg-card: transparent !important; --bg-surface: transparent !important;
      --text-primary: #f1f5fb !important; --text-secondary: #d8e3ee !important; --text-tertiary: #b8c9da !important;
      color: var(--text-primary);
    }
    .luxun-monitor-embed #root, .luxun-monitor-embed .min-h-screen, .luxun-monitor-embed .min-h-dvh { min-height: 0 !important; }
    .luxun-monitor-embed .mao-top-nav-bar,
    .luxun-monitor-embed .mao-dashboard-hero,
    .luxun-monitor-embed .mao-cluster-card,
    .luxun-monitor-embed .mao-stat-card,
    .luxun-monitor-embed .mao-progress-container,
    .luxun-monitor-embed .mao-progress-section,
    .luxun-monitor-embed .mao-realtime-chart-card,
    .luxun-monitor-embed .compact-node-card,
    .luxun-monitor-embed .server-card-layered-top,
    .luxun-monitor-embed .server-card {
      background: transparent !important; box-shadow: none !important; backdrop-filter: none !important;
      border-color: rgba(221,235,248,.18) !important;
    }
    .luxun-monitor-embed .mao-top-nav-bar { position: static !important; border: 0 !important; border-radius: 0 !important; }
    .luxun-monitor-embed .mao-top-nav-bar,
    .luxun-monitor-embed .mao-top-nav-bar > div,
    .luxun-monitor-embed .mao-dashboard-hero { width: 100% !important; max-width: none !important; box-sizing: border-box; }
    .luxun-monitor-embed .mao-top-nav-bar > div { padding-inline: 20px !important; }
    .luxun-monitor-embed .app-main { padding: 0 !important; }
    .luxun-monitor-embed .mao-dashboard-hero { margin-top: 0 !important; padding-inline: 20px !important; border: 0 !important; border-radius: 0 !important; }
    .luxun-monitor-embed .mao-cluster-card { border-inline: 0 !important; border-radius: 0 !important; }
    .luxun-monitor-embed .mao-badge { background: rgba(255,255,255,.08) !important; color: var(--text-secondary) !important; }
    .luxun-monitor-embed .mao-realtime-chart-card text { fill: #cbd5e1 !important; }
    .luxun-monitor-embed .mao-nav-brand-left,
    .luxun-monitor-embed .home-brand,
    .luxun-monitor-embed .mao-hero-header .mao-badge,
    .luxun-monitor-embed .mao-hero-subtitle { display: none !important; }
    .luxun-monitor-embed .mao-top-nav-bar { position: absolute !important; top: 0; right: 0; width: auto !important; z-index: 20; }
    .luxun-monitor-embed .mao-top-nav-bar > div { height: 40px !important; padding: 0 20px !important; justify-content: flex-end; }
  `;
  document.head.append(style);
  let queued = false, lastHeight = 0;
  const measure = () => {
    queued = false;
    const body = document.body, root = document.getElementById('root');
    if (!body) return;
    const height = Math.ceil(Math.max(body.scrollHeight, body.offsetHeight, root?.getBoundingClientRect().height || 0));
    if (parentOrigin && height > 0 && height !== lastHeight) {
      lastHeight = height;
      parent.postMessage({type:'luxun-monitor:height', height}, parentOrigin);
    }
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(measure); } };
  const start = () => {
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    const root = document.getElementById('root');
    if (root) observer.observe(root);
    new MutationObserver(schedule).observe(document.body, {childList:true,subtree:true});
    document.fonts?.ready.then(schedule);
    schedule();
  };
  window.addEventListener('resize', schedule);
  window.addEventListener('message', event => {
    if (event.source === parent && /^https?:\/\//.test(event.origin) && (!parentOrigin || event.origin === parentOrigin) && event.data?.type === 'luxun-monitor:measure') {
      parentOrigin = event.origin;
      lastHeight = 0; schedule();
    }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
})();
