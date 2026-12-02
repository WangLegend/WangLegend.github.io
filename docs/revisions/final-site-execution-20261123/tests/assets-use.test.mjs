import test from 'node:test';import assert from 'node:assert/strict';import {readFile,access} from 'node:fs/promises';import {join} from 'node:path';
test('every supplied image is either deliberately displayed or preserved with an archive reason',async()=>{
 const root=process.cwd(),source=JSON.parse(await readFile(join(root,'assets/image-library/manifest.json'),'utf8')),usage=JSON.parse(await readFile(join(root,'docs/audits/assets-20261122/usage-current.json'),'utf8'));
 assert.equal(usage.length,source.length,'every source file needs its own placement record, including byte-identical files');
 assert.deepEqual(usage.map(x=>x.source).sort(),source.map(x=>x.path).sort());
 assert.deepEqual(new Set(usage.map(x=>x.sourceSha256)),new Set(source.map(x=>x.sha256)));
 for(const item of usage){assert.ok(item.routes.length||item.status==='archived',item.source);assert.ok(item.placement);await access(join(root,'worlds-site/public',item.src));}
 const media=JSON.parse(await readFile(join(root,'worlds-site/public/media.json'),'utf8'));
 assert.equal(media.summer.galleries.find(g=>g.id==='travel').images.length,3);assert.equal(media.summer.galleries.find(g=>g.id==='silver').images.length,6);assert.equal(media.autumn.easterEggImages.length,6);
 assert.equal(media.spring.editorialCover.src,'/media/spring/library/5354a95c73112922.webp');
 assert.ok(media.summer.images[0].title==='夏日花束');assert.ok(media.summer.openingBack.title==='泳池里的拍立得');
});
