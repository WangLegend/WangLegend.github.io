/* Only the site's embedded view changes; the standalone dashboard stays intact. */
(() => {
  if (window.parent === window || new URLSearchParams(location.search).get('lx_embed') !== '1') return;
  let parentOrigin = null;
  document.documentElement.classList.add('luxun-monitor-embed');
  const style = document.createElement('style');
  style.textContent = `
    html.luxun-monitor-embed, .luxun-monitor-embed body { background: transparent !important; min-height: 0 !important; height: auto !important; overflow: hidden !important; }
    .luxun-monitor-embed #root, .luxun-monitor-embed .min-h-screen, .luxun-monitor-embed .min-h-dvh { min-height: 0 !important; }
    .luxun-monitor-embed .mao-top-nav-bar,
    .luxun-monitor-embed .mao-dashboard-hero,
    .luxun-monitor-embed .mao-cluster-card { background-color: rgba(244,245,247,.90) !important; backdrop-filter: blur(8px); }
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
