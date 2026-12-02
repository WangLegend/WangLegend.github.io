import {base,urlFor} from '../site.mjs';
export function GET(){return new Response(`User-agent: *\n${['spring','summer','autumn','winter'].map(w=>`Disallow: ${base}${w}/admin/`).join('\n')}\nSitemap: ${urlFor('sitemap.xml')}\n`,{headers:{'Content-Type':'text/plain; charset=utf-8'}});}
