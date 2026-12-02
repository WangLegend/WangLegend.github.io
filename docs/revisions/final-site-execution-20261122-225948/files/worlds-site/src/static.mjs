import {publicSubscriptions} from './subscriptionPolicy.mjs';
// Pages uses a public snapshot; the local Node/Vite API remains unchanged.
export const staticMode = () => Boolean(globalThis.__LUXUN_STATIC__);
export const staticMessage = '当前为 GitHub Pages 公开只读站点；留言、申请、登录和管理操作请在本地管理端完成。';
export function siteBase() { const path = (globalThis.__LUXUN_STATIC__?.base || '/').split('/').filter(Boolean).join('/'); return path ? `/${path}/` : '/'; }
export function publicPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return value;
  const base = siteBase();
  return base === '/' || value === base.slice(0,-1) || value.startsWith(base) ? value : base + value.slice(1);
}
export function routePath(value) {
  const url = new URL(value, 'https://local.invalid'), base = siteBase();
  const pathname = base !== '/' && (url.pathname === base.slice(0,-1) || url.pathname.startsWith(base)) ? '/' + url.pathname.slice(base.length) : url.pathname;
  return pathname + url.search + url.hash;
}
export function publicMedia(value) {
  if (typeof value === 'string') return publicPath(value);
  if (Array.isArray(value)) return value.map(publicMedia);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,publicMedia(v)]));
  return value;
}
// Rewrite only URL fields, preserving literal prose, code and mathematical text.
export function publicIR(value) {
  if (Array.isArray(value)) return value.map(publicIR);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,key === 'url' ? publicPath(item) : publicIR(item)]));
  return value;
}
let snapshotPromise, snapshotUrl;
export async function staticSnapshot() {
  const url = globalThis.__LUXUN_STATIC__?.dataUrl || publicPath('/site-data.json');
  if (!snapshotPromise || snapshotUrl !== url) {
    snapshotUrl = url;
    snapshotPromise = fetch(url).then(response => { if (!response.ok) throw Error('公开内容暂时无法读取，请稍后重试。'); return response.json(); }).catch(error => { snapshotPromise = undefined; throw error; });
  }
  return snapshotPromise;
}
export async function staticApi(path, options = {}) {
  if ((options.method || 'GET').toUpperCase() !== 'GET') throw Error(staticMessage);
  const url = new URL(path, 'https://local.invalid'), pathname = url.pathname;
  if (pathname === '/api/session') return {admin:false,authenticated:false,setupRequired:false,staticMode:true};
  if (pathname.startsWith('/api/admin/') || pathname==='/api/comments') throw Error(staticMessage);
  const data = await staticSnapshot(), content = (data.content || []).filter(item => item.status === 'published');
  if (pathname === '/api/content') return content.filter(item => !url.searchParams.get('world') || item.world === url.searchParams.get('world')).map(({body,ir,...metadata}) => metadata);
  const match = pathname.match(/^\/api\/content\/([^/]+)\/([^/]+)$/);
  if (match) { const found = content.find(item => item.world === decodeURIComponent(match[1]) && item.slug === decodeURIComponent(match[2])); if (!found) throw Error('这篇公开文字尚未发布或不存在。'); return found; }
  if (pathname === '/api/knowledge') return (data.knowledge?.directory || data.knowledge?.catalog || []).map(({body,ir,...metadata}) => metadata);
  if (pathname.startsWith('/api/knowledge/')) {
    const slug = decodeURIComponent(pathname.slice('/api/knowledge/'.length));
    const meta = (data.knowledge?.directory || data.knowledge?.catalog || []).find(item => item.slug === slug);
    if (meta?.visibility !== 'public') throw Error('这篇笔记正文为私密，静态站点不提供访问。');
    const found = (data.knowledge?.documents || []).find(item => item.slug === slug && item.visibility === 'public');
    if (!found) throw Error('这篇公开笔记暂时无法读取。'); return found;
  }
  if (pathname === '/api/subscriptions') return publicSubscriptions(data.subscriptions||[]);
  if (pathname === '/api/friends') return data.friends || [];
  if (pathname === '/api/photos') return data.photos || [];
  if (pathname === '/api/updates') return data.updates || [];
  throw Error(staticMessage);
}
