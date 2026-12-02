import documents from '../generated/content.json';
import {worldPages} from '../route-policy.mjs';
import {worlds,urlFor,escapeXml as x} from '../site.mjs';
export function GET(){const paths=['',...worlds.flatMap(w=>worldPages[w].filter(p=>p!=='admin').map(p=>p==='home'?`${w}/`:`${w}/${p}/`)),...documents.map(d=>d.documentId+'/')];return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(p=>`<url><loc>${x(urlFor(p))}</loc></url>`).join('')}</urlset>`,{headers:{'Content-Type':'application/xml; charset=utf-8'}});}
