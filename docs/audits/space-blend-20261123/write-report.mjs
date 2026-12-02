import {readFile,writeFile} from 'node:fs/promises';
const base='docs/audits/space-blend-20261123',changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
let report='# 五个小空间：插图放大与背景融合\n\n2026-11-23。用户授权：适度扩大插图，去掉图片边框，让插图无痕融入按图片取色的背板。范围为四季archive与秋季projects。\n\n';
report+='实际效果：桌面图片上限由1000px增至1180px；窄屏图片宽96vw。取消边框、圆角、内衬和投影，四边柔和渐隐；整个空间及顶部共用该图片已有边缘采样背色，并辅以同图低透明度虚化衬底。主体仍按原比例显示，原始图片文件未修改。\n\n';
report+='本地五空间×1280/390共10个状态：图片加载成功、边框0px、内衬0px、投影none、无横向溢出，返回入口保留。静态冬季空间两尺寸与本地的背色、图片宽度、去框结果一致。101项既有测试通过；本地和静态构建通过，静态仍33页，158公开文件检查通过。浏览器截图及计算样式见本审计目录。\n\n';
report+='取色：春 #243649；夏 #105361；秋两个空间 #614c44；冬 #152336。仅这些小空间跟随图片换底色，其他页面保留原有配色。此次未改数据库、权限或原图，未部署。\n\n';
report+='操作前副本：`E:\\个站\\docs\\revisions\\space-blend-20261123`。下面行号均取本轮操作前副本；原句完整保留。新增的space-scenes.mjs仅集中现有五空间图片选择，并保留静态子目录前缀。\n\n';
for(const change of changes){const a=change.originalLines.map(l=>l.text),b=change.replacement.split(/\r?\n/),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue;}let start=i,removed=[],added=[];while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j])break;if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j]))added.push(b[j++]);else removed.push(a[i++]);}report+=`## ${change.path}：操作前第${start+1}行起\n\n完整原句：\n\n\`\`\`text\n${removed.length?removed.map((t,k)=>`${start+k+1}: ${t}`).join('\n'):'（插入位置，无原句）'}\n\`\`\`\n\n已修改为：\n\n\`\`\`text\n${added.join('\n')||'（删除）'}\n\`\`\`\n\n理由：落实插图放大、去框和按图取色衔接；共用图片选择以保持背景和插图一致。\n\n`;}}
await writeFile('docs/五个小空间插图融合_20261123.md',report);
console.log('Wrote space blend acceptance and original-line comparison.');
