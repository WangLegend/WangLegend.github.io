import {readFile,writeFile,access} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const base='docs/audits/final-site-execution-20261123',old='docs/revisions/final-site-execution-20261122-225948/files',current='docs/revisions/final-site-execution-20261123';
const manifest=JSON.parse(await readFile('docs/revisions/final-site-execution-20261122-225948/manifest.json','utf8'));
const changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
const added=['src/route-policy.mjs','worlds-site/src/public-styles.css','tests/final-public-routes.test.mjs','worlds-site/tests/retired-pages.test.mjs','tests/fixtures/retired-pages.json','docs/superpowers/plans/2026-11-22-final-site-execution.md'];
const files=[...new Set([...manifest.files.map(f=>f.path),...changes.map(f=>f.path),...added])].filter(p=>/\.(mjs|jsx|css|ts|tsx|astro|md|json|cmd|ps1)$/.test(p)&&!p.startsWith('src/generated/'));
const maybe=async p=>{try{return await readFile(p,'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}};
const sha=s=>createHash('sha256').update(s).digest('hex');
let report='# 逐处源码与文案修改对照\n\n本轮操作前的原句优先取20261123私密修订副本；承接上轮阶段1的文件取阶段0副本，逐项标明。行号属于该操作前版本。新文件没有原句。保留用户编辑的旧文案总表，不覆盖。\n\n';const result=[];
for(const file of files){let before=await maybe(join(current,file)),origin='本轮操作前副本';if(before===null){before=await maybe(join(old,file));origin='阶段0副本（承接上轮变更）';}const after=await maybe(file);if(before===after)continue;if(before===null&&after===null)continue;
 result.push({path:file,origin,before:before===null?null:sha(before),after:after===null?null:sha(after)});
 report+=`## ${file}\n\n原句来源：${origin}。\n\n`;
 if(before===null){report+='原句：无（新增文件）。\n\n修改后：\n\n```\n'+after+'\n```\n\n理由：提供本执行文档要求的共享政策、样式入口或独立验收。\n\n';continue;}
 const a=before.split(/\r?\n/),b=(after??'').split(/\r?\n/),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
 let i=0,j=0;
 while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue;}const oi=i,nj=j,del=[],ins=[];while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j])break;if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j]))ins.push(b[j++]);else del.push(a[i++]);}
 report+=`### 操作前第${oi+1}行${del.length>1?'起，共'+del.length+'行':''}\n\n完整原句：\n\n\`\`\`text\n${del.length?del.map((t,k)=>`${oi+k+1}: ${t}`).join('\n'):'（此处插入，无原句）'}\n\`\`\`\n\n修改后（当前第${nj+1}行起）：\n\n\`\`\`text\n${after===null?'（退出活动稿源；原文保留于私密修订备份）':ins.length?ins.join('\n'):'（删除）'}\n\`\`\`\n\n理由：${changes.findLast(c=>c.path===file)?.reason||'落实最终执行文档的路由、栏目、图片或回归要求；保留无关内容。'}\n\n`;
 }
}
await writeFile('docs/整改文案与源码逐处对照_20261123.md',report);
await writeFile(base+'/source-changes.json',JSON.stringify(result,null,2));
console.log('Compared changed files:',result.length);
