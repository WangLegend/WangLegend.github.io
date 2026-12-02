import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const base='docs/audits/spring-glow-20261123',changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
let diff='# 春季流光调整：操作前原句与逐处修改\n\n行号取本轮操作前私密副本。用户授权去掉颜料风格，首页只留流光，中央文案待机改为透明或更有质感的效果。\n\n';
for(const c of changes){const after=await readFile(c.path,'utf8'),a=c.originalLines.map(l=>l.text),b=after.split(/\r?\n/),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));c.replacement=after;c.afterSha256=createHash('sha256').update(after).digest('hex');for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue;}const start=i,removed=[],added=[];while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j])break;if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j]))added.push(b[j++]);else removed.push(a[i++]);}diff+=`## ${c.path}：操作前第${start+1}行起\n\n完整原句：\n\n\`\`\`text\n${removed.length?removed.map((t,k)=>`${start+k+1}: ${t}`).join('\n'):'（插入位置，无原句）'}\n\`\`\`\n\n已修改为：\n\n\`\`\`text\n${added.join('\n')||'（删除）'}\n\`\`\`\n\n理由：移除颜料选择/实现，保留既有流光交互；降低待机字面亮度，以透明填色、细轮廓和低亮反光形成玻璃质感。\n\n`;}}
await writeFile(base+'/changes-final.json',JSON.stringify(changes,null,2));await writeFile('docs/春季流光原句与修改对照_20261123.md',diff);
await writeFile('docs/春季流光与透明标题_20261123.md',`# 春季首页：只留流光与透明标题

2026-11-23。按用户明确授权完成。

- 首页固定流光；移除颜料样式、切换按钮、对应CSS以及渲染器中的颜料分支。保留按住拖动、静止/恢复开关与减少动态偏好的既有处理。
- LuXun主标题使用透明字面、0.65px低透明度描边和低亮反光，取消原白色亮面渐变及循环扫光；中央副文案同步降低亮度，待机保持安静。
- 首页两功能入口、四世界切换、私人提醒和其他页面保留。原始素材、数据库与权限未修改。

## 核验

- 根52项、世界49项现有测试通过，共101项，未修改测试断言。
- 本地Vite与33页Astro构建通过；产物检查158文件与1篇真实文章路由通过。
- 浏览器本地/静态 × 1280×800与390×844四状态：均为spring-home glow，风格选择器0、无静态回退提示、无横向溢出；canvas尺寸随窗口适配。
- 计算样式：标题text-fill为rgba(0,0,0,0)，stroke为rgba(185,217,229,0.24)，标题动画none。静态与本地相同。
- 本地实际拖动出现彩色流光，已保存交互截图；静态版本的静止/恢复按钮实际切换成功。浏览器错误日志为空。没有声称实体触屏设备或系统减少动态设置已实测。
- 当前预览：http://localhost:4313/spring 。临时静态预览在检查后停止；浏览器临时尺寸已复位。未部署或重打包。

证据：E:\\个站\\docs\\audits\\spring-glow-20261123。操作前副本：E:\\个站\\docs\\revisions\\spring-glow-20261123。逐处完整原句、操作前行号与修改后文本：E:\\个站\\docs\\春季流光原句与修改对照_20261123.md。

回退：恢复本次副本中的6个源码/样式文件，重新构建本地与静态产物；无需恢复数据库。MIT流体原始许可保留。
`);
console.log('Saved spring glow acceptance and original-line comparison.');
