import {readFile,writeFile,readdir,stat} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';
const base='docs/audits/final-site-execution-20261123',plan='docs/superpowers/plans/2026-11-22-final-site-execution.md';
let text=await readFile(plan,'utf8');text=text.replace('> **状态：待执行。**2026-11-22，依据本次对话最终确认的决定整理。本次交付只新增此文档，没有实施下面的代码、路由、内容或数据变更。','> **状态：已执行并验收，2026-11-23。**原计划于2026-11-22交付；后续用户明确授权连续执行各阶段、不再逐阶段提问。阶段0及部分阶段1由上轮完成，本轮续接阶段1—5。证据、回退与无法验证边界见 `E:\\个站\\docs\\整改续跑验收_20261123.md`。');
text=text.replaceAll('- [ ]','- [x]').replace('代码执行尚未开始。','执行结果及A01—A14的实际证据与限制另见20261123验收报告；历史基线描述不作为当前界面状态。');await writeFile(plan,text);
const manifest=[];async function walk(root,prefix=''){for(const e of await readdir(root,{withFileTypes:true})){const p=join(root,e.name),r=join(prefix,e.name);if(e.isDirectory())await walk(p,r);else{let b=await readFile(p);manifest.push({path:r.replaceAll('\\','/'),bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}}}
await walk('docs/revisions/final-site-execution-20261123');await writeFile(base+'/revision-manifest.json',JSON.stringify({time:new Date().toISOString(),files:manifest},null,2));
const screenshots=[];for(const name of await readdir(base+'/screenshots')){const b=await readFile(base+'/screenshots/'+name);screenshots.push({name,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}await writeFile(base+'/screenshots-manifest.json',JSON.stringify(screenshots,null,2));
console.log('Plan status updated; backup files',manifest.length,'screenshots',screenshots.length);
