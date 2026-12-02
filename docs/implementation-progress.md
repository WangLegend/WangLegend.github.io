# 示例帖端到端实现

本轮按用户最新要求，先交付一个具体帖子，同时把它作为真实编译测试；不迁移原站的后台和四个世界。

- [x] 建立 Astro + React 独立示例项目。
- [x] 先写测试：元数据、绑定、嵌套块、错误恢复、示例快照。
- [x] 实现 Markdown → JSON 编译模块与构建脚本。
- [x] 写示例帖并由 React 组件消费 JSON，在 Astro 中显示。
- [x] 运行测试、静态构建和本地页面验证。

此示例先覆盖文章需要的语法；前期完整设计文档是后续扩展目标，不代表所有语法已实现。

2026-11-21 续跑完成：原占位实现的 14 项测试首次执行为 2 通过、12 失败；补齐编译、构建、React 组件、Astro 路由和样式后，最终 `pnpm test` 19/19 通过，`pnpm build` 成功生成首页、帖子页及 JSON。Edge 中确认折叠按钮由 collapsed 变为 expanded，列表和嵌套 tip 出现；HTTP 检查帖子返回 200，JSON valid=true。未进行移动端浏览器实测。

预览入口：http://127.0.0.1:4321/posts/one-manuscript/ 。使用说明和未实现范围见项目 README.md。原清单备份为 revisions/implementation-progress-before-20261121.md。

本次状态修改对照（行号为本次修改前版本）：

| 文件与行号 | 完整原句 | 修改后文本 | 理由 |
| --- | --- | --- | --- |
| implementation-progress.md:5 | - [ ] 建立 Astro + React 独立示例项目。 | - [x] 建立 Astro + React 独立示例项目。 | 配置和页面已构建验证 |
| implementation-progress.md:6 | - [ ] 先写测试：元数据、绑定、嵌套块、错误恢复、示例快照。 | - [x] 先写测试：元数据、绑定、嵌套块、错误恢复、示例快照。 | 已观察失败并运行通过 |
| implementation-progress.md:7 | - [ ] 实现 Markdown → JSON 编译模块与构建脚本。 | - [x] 实现 Markdown → JSON 编译模块与构建脚本。 | JSON 生成和失败保护测试通过 |
| implementation-progress.md:8 | - [ ] 写示例帖并由 React 组件消费 JSON，在 Astro 中显示。 | - [x] 写示例帖并由 React 组件消费 JSON，在 Astro 中显示。 | 浏览器显示实际帖子 |
| implementation-progress.md:9 | - [ ] 运行测试、静态构建和本地页面验证。 | - [x] 运行测试、静态构建和本地页面验证。 | 19 项测试、构建及页面检查完成 |
