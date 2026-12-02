import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const base='docs/audits/page-illustrations-20261123',changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
const usage='docs/audits/assets-20261122/usage-current.json';changes.push({path:usage,originalLines:(await readFile('docs/revisions/page-illustrations-20261123/'+usage,'utf8')).split(/\r?\n/).map((text,i)=>({line:i+1,text}))});
let diff='# 栏目插图修改：操作前原句与逐处对照\n\n行号取本轮操作前的私密副本。原图未修改；本记录覆盖源码、样式及素材去向。\n\n';
for(const change of changes){const after=await readFile(change.path,'utf8'),a=change.originalLines.map(l=>l.text),b=after.split(/\r?\n/),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));change.afterSha256=createHash('sha256').update(after).digest('hex');change.replacement=after;for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue;}const start=i,removed=[],added=[];while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j])break;if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j]))added.push(b[j++]);else removed.push(a[i++]);}diff+=`## ${change.path}：操作前第${start+1}行起\n\n完整原句：\n\n\`\`\`text\n${removed.length?removed.map((t,k)=>`${start+k+1}: ${t}`).join('\n'):'（插入位置，无原句）'}\n\`\`\`\n\n修改后：\n\n\`\`\`text\n${added.join('\n')||'（删除）'}\n\`\`\`\n\n理由：落实本轮齐宽取色、自然边缘、知识库局部放大要求；保持鉴权、数据与其他页面行为。\n\n`;}}
await writeFile(base+'/changes-final.json',JSON.stringify(changes,null,2));await writeFile('docs/栏目插图原句与修改对照_20261123.md',diff);
const checks=JSON.parse(await readFile(base+'/browser-checks.json','utf8')),staticChecks=JSON.parse(await readFile(base+'/static-checks.json','utf8'));
const report=`# 栏目插图与边缘修正验收

2026-11-23。用户授权新增四页的齐宽插图与连续取色背板，知识库仅放大现有插图；随后指出五个旧空间的四边渐隐仍显勉强，本轮一并修正。

| 页面 | 插图 | 背板与下方底色 |
|---|---|---|
| 秋季文字 /autumn/articles | 中式古建原图 | #dbd6d1 |
| 春季订阅备忘录 /spring/memberships | 树荫下的夏日人物原图 | #485962 |
| 冬季碎碎念 /winter/notes | 手绘雪景木屋原图 | #f9f9fa |
| 春季服务探针 /spring/monitor | 月夜花枝原图 | #243649 |

四页插图与实际页面内容视口同宽，无图框、内衬和投影；保持原比例，上下衔接到图片已采样的背色。四季其他页面配色没有统一重做。正文/业务功能区位于图片下方并保留可读宽度。

订阅看板iframe内外背景均为#485962，卡片保留其正常明暗主题。集成底色从同一采样表传给集成构建；上游独立构建没有对应环境变量时保持原表现。标题与空态保留，没有设置真实密码、保存订阅或修改业务数据库。

知识库保留两图左右拼接、左文右图、手机上图下文及原底色，只扩大图像显示范围。1280宽窗口实际页面1265px，知识图652.86px；390宽窗口实际页面375px，知识图315px，均未变成页面齐宽。

五个旧空空间改为图片向页面左右边界延展，取消四边均匀的矩形渐隐带；使用同图柔化延色作为下层，只在上下作较缓过渡。原始素材、空间返回和世界切换保留。审美改善仍以用户实际观感反馈为准，未记录为用户已认可最终效果。

## 核验

- 根52项、世界49项既有测试通过，共101项；没有为外观调整修改断言。
- VIP前端类型检查与构建、本地Vite构建、33页Astro构建通过；check-dist验证158个公开文件和1篇真实文章路由通过。
- 浏览器本地10路由×2尺寸共${checks.length}个状态；静态6路由×2尺寸共${staticChecks.length}个状态，图片成功加载、无横向溢出。四页图宽在1280窗口为1265px，在390窗口为375px，与实际页面宽度一致。
- 服务探针仍显示访客私人面板边界；知识库仍保留现有正文权限。真实私人详情、实体手机未在本轮操作。
- 会员iframe实测背景rgb(72,89,98)，标题“陆循的会员看板”、0记录和“暂无会员记录”保留。
- 当前预览 http://localhost:4313/autumn/articles 。临时静态预览检查后停止；未部署、推送、重新打包。浏览器临时尺寸已复位。

截图、计算样式与构建日志：E:\\个站\\docs\\audits\\page-illustrations-20261123。

操作前副本：E:\\个站\\docs\\revisions\\page-illustrations-20261123。逐处完整原句、操作前行号、修改后文本及理由：E:\\个站\\docs\\栏目插图原句与修改对照_20261123.md。恢复对应副本后重新构建即可回退；无需覆盖业务数据库。
`;
await writeFile('docs/栏目插图与边缘修正验收_20261123.md',report);
console.log('Saved acceptance report and original-line comparison for',changes.length,'files.');
