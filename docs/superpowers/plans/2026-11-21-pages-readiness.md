# 个站发布链路补齐 Implementation Plan

> For agentic workers: use subagent-driven-development to execute and independently review this plan.

**Goal:** 补齐全流程审查中可在本地完成的关键缺口；保留已确认的四世界视觉与交互。
**Architecture:** 独立 Markdown 编译器生成仅公开内容的 SiteIR；Astro 输出可直接访问的四世界页面与静态数据，React 保持现有交互。私人数据仍由本地 Node 后台管理，不导出 Pages。
**Tech Stack:** Node 24, pnpm, Astro, React, remark, SQLite local service.

## Tasks
1. 编译器兼容与严格性：先增加失败用例，覆盖原8篇内容、脚注、元数据白名单、坏语法、URL变量及有限资源；完善渲染和Schema验证。
2. 公开数据构建：只导出published与公开知识正文；保留目录；统一world/lang/slug路由；失败保留前次产物。
3. 四世界接入Astro：真实深链页面、静态数据适配、Pages base、保留阅读器与视觉；静态模式明确告知动态功能不可提交。
4. 发布运维：站点URL/base配置、Pages Actions、产物检查、开发监听、媒体与备份还原说明、SEO/404/feed/sitemap。
5. 独立审查与验证：全量测试、构建、隐私扫描、桌面/窄屏/深链验证；记录远端未验证项。

## Boundaries
不推送公网、不伪造留言成功、不发布私人正文或账号/探针数据。无GitHub仓库/域名时通过标准GITHUB_REPOSITORY配置部署；实际远端发布留待具备凭据时进行。P2实验组件只在真实内容需要时实现。
