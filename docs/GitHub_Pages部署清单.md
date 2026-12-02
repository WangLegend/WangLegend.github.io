# GitHub Pages 部署清单

所有安装、测试和构建命令都在主机本地目录 `E:\Codex项目\个站` 执行，勿在 SMB 共享路径运行。需要 Node 24 和 pnpm 10.11.0。Pages 只发布公开只读前台，登录、留言提交和管理操作留在本地。

## 1. 首次初始化和推送

在 GitHub 创建空仓库，以下命令由你在主机 PowerShell 执行（替换远程地址）：

```powershell
cd E:\Codex项目\个站
pnpm install --frozen-lockfile
pnpm --dir worlds-site install --frozen-lockfile
pnpm test
pnpm --dir worlds-site test
pnpm build
pnpm run check:dist
git init -b main
git check-ignore worlds-site/data/site.sqlite .generated/public/site-data.json .env .env.local backups/example.zip worlds-site/dist/index.html node_modules/example
git add .
git diff --cached --name-only
# 此命令必须没有输出；有输出就停止，先从暂存区移除相应文件。
git diff --cached --name-only | Select-String '(^|/)(data|node_modules|dist|backups|\.generated|\.git)(/|$)|(^|/)\.env|\.sqlite'
# 人工检查 publication/、公开文章、records.json 和媒体是否确实适合公开。
git diff --cached -- publication worlds-site/public/records.json
git commit -m "chore: prepare GitHub Pages"
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```

已有 Git 仓库时跳过 `git init`，已有 origin 时用 `git remote -v` 核实地址。`.gitignore` 不会自动移除已经被跟踪的私密文件；若自检发现这些文件，先用 `git rm --cached <具体文件>` 移出版本控制，并检查历史记录。仓库内容也可被有仓库访问权的人读取，草稿与公开媒体同样需要人工复核。

## 2. 开启自动部署

在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。首次推送若因尚未启用 Pages 失败，设置后到 **Actions → Verify and deploy Pages → Run workflow** 重跑。

工作流安装锁文件指定依赖，运行两套测试、构建和 `check:dist`，通过后上传 `dist/` 并部署；输出包含 `.nojekyll`。CI 没有本地数据库与私密知识稿，使用版本控制内的 `publication/knowledge.json`、`publication/subscriptions.json`、`publication/public-data.json`。不要把本地 `dist/` 或 `worlds-site/data/` 上传进 Git。

## 3. 子路径与自定义域名

- **项目仓库**：默认访问 `https://USERNAME.github.io/REPO/`；工作流读取 Pages 的 `origin`、`base_path`，自动设置 `PUBLIC_SITE`、`PUBLIC_BASE`。名为 `USERNAME.github.io` 的用户站仓库自动使用根路径 `/`。
- **自定义域名**：在 **Settings → Pages → Custom domain** 填入域名，按照 GitHub 的 DNS 指引配置记录；子域名通常使用指向 `USERNAME.github.io` 的 DNS CNAME，顶级域名使用 GitHub 指定的 A/AAAA 或 DNS 服务商支持的 ALIAS/ANAME。验证 DNS 后开启 **Enforce HTTPS**。在 `worlds-site/public/CNAME` 写一行裸域名（例如 `www.example.com`，不带协议和路径），提交后会复制到 `dist/CNAME`。DNS 的 CNAME 记录与仓库里的 CNAME 文件是两件事。
- **切回默认地址**：清除 Settings 中的 Custom domain，移除仓库的 `worlds-site/public/CNAME`，按实际需要调整 DNS，然后重新运行工作流。

通常无需设置变量。需要覆盖时在 **Settings → Secrets and variables → Actions → Variables** 设置 `PUBLIC_SITE` 为 HTTPS 源站（如 `https://www.example.com`），`PUBLIC_BASE` 为 `/` 或 `/REPO/`。变量优先于 Pages 输出；切换域名时清理过期覆盖值，保持域名、CNAME 文件、DNS 与变量一致。自定义域名的 Pages 输出为空 `base_path` 时会正确使用 `/`。

上线前可在主机验证两个模式：

```powershell
$env:PUBLIC_SITE = 'https://USERNAME.github.io'
$env:PUBLIC_BASE = '/demo-site/'
pnpm build
pnpm run check:dist
$env:PUBLIC_SITE = 'https://www.example.com'
$env:PUBLIC_BASE = '/'
pnpm build
pnpm run check:dist
Remove-Item Env:PUBLIC_SITE, Env:PUBLIC_BASE
```

首次部署后检查 `/spring/records/`、`records.json`、封面与唱片内页，以及秋季彩蛋、知识目录、RSS 和页面刷新；项目站检查时保留 `/REPO/` 前缀。部署是否成功以 Actions 及实际线上访问为准。

## 4. 日常更新

1. 更新文章：编辑 `content/` 或 `worlds-site/content/` 下的 Markdown，确认应公开的文章为 `status: published`。
2. 更新知识库或订阅：在主机本地管理端维护，再运行 `pnpm build` 刷新 `publication/` 快照。私密知识正文不发布，但标题、标签和关联等目录信息会公开；提交前复核快照。
3. 更新唱片：编辑 `worlds-site/public/records.json`，封面和可选 `gatefold` 放到 `worlds-site/public/media/spring/records/`，JSON 中使用 `/media/spring/records/文件名.webp`，不要加仓库前缀或使用外站封面。`appleMusicUrl` 仅供内嵌播放器使用，页面不提供跳转按钮；当前虚构唱片及 `todo` 是公开占位，可逐项替换。
4. 在主机运行 `pnpm test`、`pnpm --dir worlds-site test`、`pnpm build`、`pnpm run check:dist`，检查暂存文件与快照后提交并推送 `main`。Actions 自动上线，失败时查看首个失败步骤，修正后再推送。

```powershell
git status --short
git add .
git diff --cached --stat
git diff --cached -- publication worlds-site/public/records.json
git commit -m "content: update public site"
git push origin main
```

Pages 配置输出说明见 [actions/configure-pages](https://github.com/actions/configure-pages/blob/v5/action.yml)；DNS 操作见 [GitHub 自定义域名文档](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)。
