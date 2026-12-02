# 一篇手稿，如何成为网站里的文章

这是 `E:\个站` 中的独立示例：Markdown → SiteIR JSON → Astro + React → 静态阅读页。

```powershell
cd E:\个站
pnpm test
pnpm build
pnpm preview
```

打开 <http://127.0.0.1:4321/posts/one-manuscript/>。首页为 <http://127.0.0.1:4321/>，中间产物为 <http://127.0.0.1:4321/content.json>。预览服务只监听本机；Ctrl+C 停止服务。Node.js 24+；依赖已安装时可直接执行，重新安装使用 `pnpm install --frozen-lockfile`。

## 修改帖子

编辑 `content/posts/one-manuscript.md` 后执行 `pnpm build`，刷新预览。也可以运行 `pnpm dev`；手稿修改后需另执行 `pnpm build:content` 更新 JSON，Astro 再加载新内容。手稿解析没有接入 Astro 默认 Markdown 处理器。

正文用 `{{vars.author}}` 引用顶部变量，`{{page.title}}` 引用元数据。变量在语法树上求值，仅插入普通文字。代码与转义引用不求值。

当前支持 YAML/旧 JSON frontmatter、段落、标题、强调、列表、链接、图片、GFM 表格、note/warning/tip 提示块、details 折叠块、公式和代码。公式在 React 静态渲染时由 KaTeX 排版；Mermaid 保留节点，并显示源码，尚未绘图。React 只在构建阶段渲染，折叠使用原生 details，无需浏览器加载 React。

`scripts/build-content.mjs` 按稳定顺序读取 content 下手稿，输出 `src/generated/content.json`。只有所有手稿均无 error 时才原子替换 JSON；错误时退出 1，保留上次成功产物。页面仅列出 published 帖子，但 JSON 包含 draft，故示例 JSON 接口只适合本地检查，公开部署前应删除该接口或过滤草稿。未知指令/不支持节点拒绝发布；HTML 以原文显示，不执行。

## 验证与范围

`tests/compiler.test.mjs` 检查编译规则；`tests/pipeline.test.mjs` 检查真实帖子的 React 输出、快照和失败构建保护。快照在 `tests/fixtures/one-manuscript.json`，修改语义时必须先审阅 JSON 差异，再更新基准。

完整设计在 `docs/md-compiler-design.md`，当前实现只是示例帖需要的子集。尚未实现外部 JSON 数据源、data-list/data-table、grid/card、badge/component、脚注、完整 JSON Schema、资源上限及完整严格指令 tokenizer。当前容器校验依赖 remark-directive 的 AST 和原始边界，不能宣称覆盖设计中所有复杂容器上下文与重复属性。尚未迁移原站后台、音乐或四个世界，也未部署公网。

Astro 启动封装仅对当前进程关闭遥测，避免 CLI 向用户配置目录写入。测试使用 Node 的无隔离模式，适配当前禁止测试子进程的环境。
