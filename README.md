# 陆循 · 四个世界

Astro + React 静态前台与本地 Node / SQLite 管理端共用四世界界面。公开构建只包含已发布文章、知识库公开目录与明确公开的正文。

## 本地添加笔记

直接打开 http://127.0.0.1:4313/autumn/admin?tab=knowledge 。第一次由站长设置至少12字符的管理密码，然后在「知识库 / Knowledge」新建 Markdown 笔记。正文默认私密，单篇可设置公开。

服务未启动时，双击项目根目录「启动本地笔记.cmd」。脚本会先检查已有服务；不存在时构建管理界面并启动4313。保持命令窗口开启，Ctrl+C停止。已有服务时不会重复启动。

查看目录：http://127.0.0.1:4313/autumn/knowledge 。检查秋季首页：http://127.0.0.1:4313/autumn 。这是真实本地后台；4321的Pages预览为只读。

## 公开站点开发与验证

Node 24，pnpm 10.11.0。重新安装需分别运行根目录和worlds-site的冻结锁安装。

```powershell
pnpm install --frozen-lockfile
pnpm --dir worlds-site install --frozen-lockfile
pnpm dev
# 修改编译器、手稿、知识库或媒体后自动重建公开内容
pnpm verify
pnpm preview
```

`pnpm verify` 执行两套测试与完整构建。构建先写临时目录，校验草稿/私密数据、静态路由和本地资源链接后才替换dist，失败保留原版。上一版公开产物保存在被忽略的.generated/dist-previous。

## 内容与发布

- `content/posts/`：独立编译器示例；`worlds-site/content/<world>/`：四世界文章。保留`/world/read/slug/`。
- `worlds-site/data/knowledge/`：本地私密知识源；SQLite、私人账号与探针信息不导出。
- `publication/knowledge.json`：本地构建同步的公开目录和公开正文，供无本地数据库的CI使用。撤回后先本地构建，再提交更新后的公开清单。
- `publication/public-data.json`：人工确认的公开友链；`publication/subscriptions.json`由本地构建只同步订阅名称，供CI读取。金额、日期、套餐及账号不导出。留言、登录、监测、管理需要本地服务；Pages明确提示只读。
- `worlds-site/public/media/`：版本管理需包含的实际配图和音乐。字体与许可一起发布。

公开元数据采用白名单；vars只参与构建期绑定，不写入IR。支持脚注及回链、提示、折叠、数学公式与GFM；HTML按原文显示。Mermaid仍显示源码，实验性卡片、外部数据源等未实施。

`PUBLIC_SITE`设置站点origin，`PUBLIC_BASE`设置`/`或`/仓库名/`。GitHub Pages工作流自动按仓库推导，生成60个静态页面及RSS、sitemap、404。首次需在仓库Settings → Pages选择GitHub Actions。尚未绑定远端或实际上线；不应直接把包含私密稿源和备份的整个本地目录推送。

操作与回滚详见 [发布与维护](docs/发布与维护.md)，本轮证据详见 [验收记录](docs/发布补齐验收_20261121.md)。

## 2026-11-23 整改结果

现行页面政策见 `src/route-policy.mjs`。29个旧页面直接404；四个archive和秋季projects仅为空间，不提供归档列表、筛选或收藏入口。介绍、双语说明和致谢仅在秋季。旧ZIP及旧文案总表不代表本轮版本，详见 `docs/整改续跑验收_20261123.md`。
