import {feed} from '../feed.mjs';
export function GET(){return new Response(feed(),{headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});}
