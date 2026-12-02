# 第三方来源与素材说明

## WebGL Fluid Simulation

- 原项目：https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
- 作者：Pavel Dobryakov
- MIT 许可证，完整副本：`public/vendor/fluid-LICENSE.txt`
- 改动：移除宣传、GUI 和分析代码，改为按下时注入流体；加入 React 生命周期清理、像素比例限制、两套调色与颜料着色、透明背景。

## 字体

- Google Sans Code：https://github.com/googlefonts/googlesans-code
- 字体发布来源：https://github.com/google/fonts/tree/main/ofl/googlesanscode
- SIL Open Font License 1.1：`public/fonts/OFL-GoogleSansCode.txt`
- 本地加载；中文主要使用设备的系统宋体、楷体和无衬线字体，各世界标题采用不同组合。
- KaTeX 所带数学字体随依赖和构建产物保留其原许可。

## 软件依赖

React、Vite、Marked、DOMPurify、KaTeX、highlight.js。具体版本见 `package.json` 与 `pnpm-lock.yaml`；各包许可在相应 `node_modules` 包内。原始 UI、后端和图片粒子程序为本项目实现；没有直接移植 vip-manager 的源码或其资产。

## 视觉参考

世界切换参考 Divergence，未闻花名参考 GX404，夏日重现参考 Iris，文字档案参考 Miao，First Love 的滚动开场参考 Kallka，友链申请参考 Suffine。站点地址已放入单向参考链接列表；不声称已与这些站点交换友链或获得背书。

## 用户提供素材

当前图片、音频来自用户提供的桌面“个站素材”目录，源文件未被覆盖。清单保存在 `public/media.json`。原作者、授权范围和署名信息尚未全部提供；公开部署前应补充来源与相应使用权限。不将用户提供的第三方配图、歌曲声明为本项目原创。
