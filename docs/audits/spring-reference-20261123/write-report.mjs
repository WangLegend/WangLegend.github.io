import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const base='docs/audits/spring-reference-20261123',backup='docs/revisions/spring-reference-20261123',changes=JSON.parse(await readFile(base+'/changes.json','utf8'));
let diff='# 春季参考站校准：操作前原句与修改\n\n用户授权：核对原参考个站的字体质感，并去掉“静止画面”。行号均取本轮操作前副本。\n\n';
for(const c of changes){const after=await readFile(c.path,'utf8'),a=c.originalLines.map(l=>l.text),b=after.split(/\r?\n/),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));c.afterSha256=createHash('sha256').update(after).digest('hex');for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue;}const start=i,removed=[],added=[];while(i<n||j<m){if(i<n&&j<m&&a[i]===b[j])break;if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j]))added.push(b[j++]);else removed.push(a[i++]);}diff+=`## ${c.path}：操作前第${start+1}行起\n\n完整原句：\n\n\`\`\`text\n${removed.length?removed.map((t,k)=>`${start+k+1}: ${t}`).join('\n'):'（插入位置，无原句）'}\n\`\`\`\n\n已修改为：\n\n\`\`\`text\n${added.join('\n')||'（删除）'}\n\`\`\`\n\n理由：依据现场核对的GX404标题材质恢复实心渐变、扫光及difference混合；保留冷银待机色，移除手动暂停入口。\n\n`;}}
const oldHome=await readFile(backup+'/worlds-site/src/Homes.jsx','utf8'),home=await readFile('worlds-site/src/Homes.jsx','utf8'),oldEffects=await readFile(backup+'/worlds-site/src/effects/Effects.jsx','utf8'),effects=await readFile('worlds-site/src/effects/Effects.jsx','utf8');
const unchanged={otherHomes:oldHome.slice(oldHome.indexOf('function Summer()'))===home.slice(home.indexOf('function Summer()')),winterParticles:oldEffects.slice(oldEffects.indexOf('export function ParticlePortrait'))===effects.slice(effects.indexOf('export function ParticlePortrait'))};
await writeFile(base+'/unchanged-regions.json',JSON.stringify(unchanged,null,2));await writeFile(base+'/changes-final.json',JSON.stringify(changes,null,2));await writeFile('docs/春季参考字体原句与修改对照_20261123.md',diff);
await writeFile('docs/春季参考字体校准_20261123.md',`# 春季首页参考字体校准

2026-11-23。用户反馈上一轮字面质感不如原先，要求回看原指定个站并去掉“静止画面”。本轮现场打开并读取 [GX404首页](https://gx404.com/) 及其实际加载的 styles.css?v=20261116-restore 的匹配规则，证据见本审计目录gx404-reference.json。

## 实际找到的参考做法

- Trebuchet MS / Arial无衬线，字重700；桌面clamp(76px,11.2vw,168px)，手机clamp(66px,18vw,108px)。1280窗口实算143.36px、390窗口70.2px。
- 115度实心渐变，以background-clip:text显示；230%宽背景在15秒内缓慢扫光，字本身没有空心描边。
- 父容器mix-blend-mode:difference，让流光经过时文字随背景反色。text-fill透明是让渐变显现的技术设置，不代表只有空心轮廓。

## 本次落实

恢复参考的字体、字重、字号、字距、扫光速度和difference叠加；取消上一轮淡描边与低透明空心感。按用户此前不喜欢待机纯白的要求，渐变颜色独立调整为冷银灰/冷蓝色，而非原站白色渐变。姓名、文案和功能入口仍为陆循自己的内容，未导入参考站身份或素材。

完全撤掉“静止画面”按钮、相关状态和无效样式；首页仍只有流光，保留按住拖动的既有交互及系统减少动态偏好的处理。未引入参考站其他流体触发行为。夏秋冬首页正文与冬季粒子组件逐字比较不变，详见unchanged-regions.json。

## 核验

- 101项既有测试通过（根52、世界49）；本地Vite、33页Astro构建及158公开文件检查通过。
- 本地/静态 × 1280×800及390×844四状态：字体字号与参考相同，stroke=0px，父容器difference，扫光15s，暂停按钮0、风格选择器0，无横向溢出或效果回退提示。
- 实际拖动出现彩色流光及实心字面反色；浏览器错误日志为空。截图包含新待机态、拖动后效果及参考站手机画面。
- 未改业务数据库、权限或原始图片；未部署/推送/重打包。实体手机和系统减少动态设置未实测。浏览器尺寸已复位，临时4321停止，4313/spring保留预览。

原句/行号/替换理由：E:\\个站\\docs\\春季参考字体原句与修改对照_20261123.md。备份：E:\\个站\\docs\\revisions\\spring-reference-20261123。证据：E:\\个站\\docs\\audits\\spring-reference-20261123。
`);
console.log('Saved reference evidence and source comparison.',JSON.stringify(unchanged));
