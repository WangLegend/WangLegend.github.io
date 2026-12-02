import {feed} from '../../feed.mjs';
import {worlds} from '../../site.mjs';
export function getStaticPaths(){return worlds.map(world=>({params:{world}}));}
export function GET({params}){return new Response(feed(params.world),{headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});}
