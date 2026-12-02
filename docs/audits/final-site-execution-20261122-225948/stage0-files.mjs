import {readdir,readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {join,dirname,relative,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=resolve('E:/个站'), audit=dirname(fileURLToPath(import.meta.url));
const revision=join(root,'docs/revisions/final-site-execution-20261122-225948');
const digest=b=>createHash('sha256').update(b).digest('hex');
async function walk(folder){let result=[];for(const e of await readdir(folder,{withFileTypes:true})){if(['node_modules','.git','.astro','.generated','.maintenance','.pnpm-store','.frontend-check','dist','site-dist'].includes(e.name))continue;const p=join(folder,e.name);if(e.isSymbolicLink())throw Error('Symlink: '+p);if(e.isDirectory())result.push(...await walk(p));else if(e.isFile())result.push(p);}return result.sort();}
async function inventory(paths,base){const out=[];for(const p of paths){const s=await stat(p);out.push({path:relative(base,p).replaceAll('\\','/'),bytes:s.size,modifiedAt:s.mtime.toISOString(),sha256:digest(await readFile(p))});}return out;}
const folders=['src','compiler','scripts','maintenance','tests','worlds-site/src','worlds-site/server','worlds-site/tests','worlds-site/content','content','publication','integrations/vip-manager/frontend/src'];
let files=[];for(const f of folders)files.push(...await walk(join(root,f)));
const extra=['README.md','从这里开始.md','docs/发布与维护.md','docs/个站页面文案总表_20261122.md','docs/superpowers/plans/2026-11-22-final-site-execution.md','worlds-site/public/media.json','docs/audits/assets-20261122/usage-current.json','assets/image-library/manifest.json','package.json','pnpm-lock.yaml','astro.config.mjs','worlds-site/package.json','worlds-site/pnpm-lock.yaml','worlds-site/vite.config.js','integrations/vip-manager/package.json','integrations/vip-manager/frontend/package.json'];
const missing=[];for(const f of extra){try{await stat(join(root,f));files.push(join(root,f));}catch(e){if(e.code!=='ENOENT')throw e;missing.push(f);}}
files=[...new Set(files)].sort();await mkdir(audit,{recursive:true});await mkdir(join(revision,'files'),{recursive:true});
const before=await inventory(files,root);await writeFile(join(audit,'source-before.json'),JSON.stringify({createdAt:new Date().toISOString(),files:before,missing},null,2));
for(const f of before){const destination=join(revision,'files',f.path);await mkdir(dirname(destination),{recursive:true});await copyFile(join(root,f.path),destination);if(digest(await readFile(destination))!==f.sha256)throw Error('Copy mismatch: '+f.path);}
await writeFile(join(revision,'manifest.json'),JSON.stringify({version:1,createdAt:new Date().toISOString(),files:before,missing,newFilesAbsent:['src/route-policy.mjs','worlds-site/src/Space.jsx','worlds-site/src/space-scenes.mjs','worlds-site/src/public-styles.css']},null,2));
const originalLibrary=join(root,'assets/image-library');const desktop='C:/Users/Wang/Desktop/个站素材';
const library=await inventory((await walk(originalLibrary)).filter(p=>/\.(jpg|jpeg|png|jfif|webp)$/i.test(p)),originalLibrary);
const source=await inventory(await walk(desktop),desktop);const old=JSON.parse(await readFile(join(root,'docs/audits/assets-20261122/source-refresh.json'),'utf8'));
const previous=old.current||[];const byPath=new Map(previous.map(e=>[e.path,e]));const oldHashes=new Set(previous.map(e=>e.sha256));const libraryHashes=new Set(library.map(e=>e.sha256));
const report={createdAt:new Date().toISOString(),desktopRoot:desktop,desktop:source,library,desktopVsPrevious:{added:source.filter(e=>!byPath.has(e.path)),changed:source.filter(e=>byPath.has(e.path)&&byPath.get(e.path).sha256!==e.sha256),missing:previous.filter(e=>!source.some(f=>f.path===e.path)),sameHashRenamed:source.filter(e=>!byPath.has(e.path)&&oldHashes.has(e.sha256))},imageSourceWithoutIdenticalLibraryCopy:source.filter(e=>/\.(jpg|jpeg|png|jfif|webp)$/i.test(e.path)&&!libraryHashes.has(e.sha256)),libraryManifestMismatch:[]};
const lm=JSON.parse(await readFile(join(originalLibrary,'manifest.json'),'utf8'));for(const e of lm){const actual=library.find(f=>f.path===e.path);if(!actual||actual.sha256!==e.sha256)report.libraryManifestMismatch.push({path:e.path,expected:e.sha256,actual:actual?.sha256||null});}
report.webDerivatives=await inventory((await walk(join(root,'worlds-site/public/media'))).filter(p=>/\.(webp|jpg|png|jpeg)$/i.test(p)),join(root,'worlds-site/public'));
await writeFile(join(audit,'assets-baseline.json'),JSON.stringify(report,null,2));
const after=await inventory(files,root);const changes=after.filter((e,i)=>e.sha256!==before[i].sha256);await writeFile(join(audit,'revision-verification.json'),JSON.stringify({files:before.length,guides:before.filter(e=>/\/site-guide(?:-en)?\.md$/.test(e.path)).length,copiesVerified:true,sourceChangedDuringCopy:changes,missing},null,2));
console.log(JSON.stringify({audit,revision,files:before.length,guides:before.filter(e=>/\/site-guide(?:-en)?\.md$/.test(e.path)).length,sourceChanged:changes.length,desktopFiles:source.length,libraryImages:library.length,added:report.desktopVsPrevious.added.length,changed:report.desktopVsPrevious.changed.length,missing:report.desktopVsPrevious.missing.length,sourceWithoutCopy:report.imageSourceWithoutIdenticalLibraryCopy.length,libraryMismatch:report.libraryManifestMismatch.length,missingFiles:missing}));
