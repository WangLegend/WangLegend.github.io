import {mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const dir='integrations/vip-manager/frontend/public/brands',audit='docs/audits/membership-import-20261123';await mkdir(audit,{recursive:true});const records=[];
for(const item of [
 {name:'Google AI Pro',file:'google-ai-pro.svg',page:'https://one.google.com/about/google-ai-plans/',url:'https://storage.googleapis.com/gweb-one-cdn/one/uploads/7ea9ac3ba49d3a3ebe61aa5221827eb8579852b3.svg'},
 {name:'Fish Audio',file:'fish-audio.png',page:'https://fish.audio/',url:'https://fish.audio/apple-touch-icon.png'},
 {name:'Structured Pro',file:'structured.png',page:'https://structured.app/',url:'https://structured.app/apple-touch-icon.png'},
 {name:'RackNerd',file:'racknerd.png',page:'https://www.racknerd.com/',url:'https://www.racknerd.com/favicon.png'},
]){const r=await fetch(item.url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(item.name+' HTTP '+r.status);const bytes=Buffer.from(await r.arrayBuffer()),isSvg=item.file.endsWith('.svg');if(isSvg){let svg=bytes.toString('utf8');if(!svg.includes('<svg')||/<script|<foreignObject|\bon\w+\s*=|javascript:/i.test(svg))throw Error('Unexpected SVG content');}else if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Not PNG '+item.name);await writeFile(dir+'/'+item.file,bytes);records.push({...item,resolvedUrl:r.url,mime:r.headers.get('content-type'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),downloadedAt:new Date().toISOString()});}
await writeFile(audit+'/logo-sources.json',JSON.stringify(records,null,2));console.log(records.map(r=>({name:r.name,file:r.file,bytes:r.bytes})));
