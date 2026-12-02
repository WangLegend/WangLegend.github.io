# Apple Music 收藏导入指南

这个工具在本机调用免费的 iTunes 公开搜索、查询接口，获取专辑资料和封面，再生成本站唱片数据；不需要每年 99 美元的 Apple Developer 会员、MusicKit token、密钥或账号密码。它不会读取云端个人资料库：收藏范围由你提供的公开歌单、链接清单或导出的 XML 决定，重新运行即可更新这些专辑。

资料导入免费。全曲播放仍由 Apple Music 提供：在浏览器登录具有有效订阅的 Apple Music 账号后，通过唱片架的 Apple Music 入口听全曲；内嵌播放器能否直接播放全曲取决于 Apple 的登录、地区和浏览器支持，无法完整播放时打开官方页面。本站不会下载音频或取得播放授权。

## 准备

在项目根目录使用 Node 24。正常导入需要项目依赖中的 `sharp` 来转换封面；工具会优先加载普通依赖，再寻找根目录 pnpm 存储中的 sharp。无需安装新的 XML 库。依赖安装和站点构建请在本地磁盘的项目副本进行，不要在 SMB 共享目录运行。

以下 PowerShell 命令先用 `--dry-run` 核对：这仍会联网查询专辑资料，但不下载图片、不加载 sharp、不写任何文件。确认后去掉该参数再次执行。

## 方式一：公开歌单链接（最简单）

在 Apple Music 中将歌单设为公开，通过“共享 / 拷贝链接”复制 `https://music.apple.com/地区/playlist/歌单名/pl.…` 链接。将下面的示意链接换成你的实际歌单链接，在本地磁盘的项目副本中运行：

```powershell
node scripts/import-apple-music.mjs --playlist-url "https://music.apple.com/cn/playlist/你的歌单/pl.u-你的歌单编号" --replace-placeholders --dry-run
```

默认按网页中专辑首次出现的顺序去重，最多导入 18 张专辑。新加入的专辑轮流放入“雨天、午后、深夜”三个心情架；已有专辑保留人工设置的心情和其他精选字段。每张专辑采用歌单中首次出现的歌曲编号作为推荐曲，而不是默认采用专辑第一首；已有人工推荐曲仍保留。

用 `--limit` 调整专辑数量，用 `--moods` 自定心情列表（英文逗号分隔）：

```powershell
node scripts/import-apple-music.mjs --playlist-url "https://music.apple.com/cn/playlist/你的歌单/pl.u-你的歌单编号" --limit 18 --moods "雨天,午后,深夜" --replace-placeholders --dry-run
```

核对结果后去掉 `--dry-run` 再运行。若现有真实收藏尚无对应标记，会在本次新加入的专辑中给前 2 张标记“新入库”、前 3 张标记“喜欢”，并给前 3 张添加由封面强调色生成的半透明唱片色；显式传入的标记或颜色优先。重复导入保留已有人工设置，不会反复添加初始标记。

工具读取公开网页中的专辑链接，不登录账号，也不读取私人歌单。只能导入网页实际包含的条目；若页面没有专辑链接，工具会报错，届时请改用下方的链接清单。歌单链接、单个专辑、清单和 XML 四种输入方式每次只能选择一种。

## 方式二：单个链接

在 Apple Music 中选择专辑的“共享 / 拷贝链接”。支持中国区和其他地区的专辑链接，链接中的 `?i=歌曲编号` 会选择对应推荐曲目；没有歌曲编号则选专辑第一首。

```powershell
node scripts/import-apple-music.mjs --url "https://music.apple.com/cn/album/1440857781" --mood "雨天" --favorite --new --vinyl "#9ab3c7" --dry-run
```

`--favorite` 标记喜欢，`--new` 标记新入库，`--vinyl` 设置唱片颜色，`--accent "#8397a7"` 可指定强调色，`--featured-track "曲名"` 可指定推荐曲。省略的人工字段会保留；全新专辑默认心情为“未分类”。

## 方式三：批量 JSON 或 TXT

复制示例并换成自己的收藏。示例使用真实专辑链接演示格式，不能代表你的个人收藏，地区可用性以接口返回为准。

```powershell
Copy-Item scripts/apple-music-sources.example.json scripts/apple-music-sources.json
node scripts/import-apple-music.mjs --from scripts/apple-music-sources.json --replace-placeholders --dry-run
```

JSON 顶层为数组，每项包含 `url`、`mood`，可选 `featuredTrack`、`isNew`、`favorite`、`vinyl`、`accent`，也支持 `gatefold` 内页图片路径。JSON 不支持注释；示例第一项演示颜色与布尔值，第二项演示推荐曲，第三项演示取消新入库。写入 `false` 可取消标记，`vinyl: ""` 或 `gatefold: ""` 可清空对应值。未填写的字段保持原值，新专辑未指定强调色时从封面主色提取。

TXT 每行一个专辑链接，可留空行或以 `#` 开头写注释。需要为不同专辑分别设定心情时使用 JSON；TXT 可用 `--mood` 统一指定。

```powershell
node scripts/import-apple-music.mjs --from scripts/apple-music-sources.txt --mood "夜晚" --dry-run
```

`--replace-placeholders` 只移除仍带 `todo` 字段的占位唱片，不删除未列入本次清单的真实收藏。JSON 成功更新后，也会清理这些旧占位条目关联、且新 JSON 已不再引用的 `worlds-site/public/media/spring/records/` 内 WebP 封面或内页；其他旧图片保留。省略此参数则保留其他占位唱片及图片，`--dry-run` 不删除任何文件。

## 方式四：Library.xml

在支持导出 XML 的桌面 Apple Music 或 iTunes 中，使用“文件 → 资料库 → 导出资料库”，保存 `Library.xml`。菜单可能随客户端版本不同；没有该入口时直接使用链接清单。

```powershell
node scripts/import-apple-music.mjs --library-xml "C:\path\to\Library.xml" --mood "未分类" --limit 30 --replace-placeholders --dry-run
```

工具从歌曲条目的 `Album`、`Artist`、`Year` 提取资料，按歌手和专辑去重，再到中国区 iTunes Search API 查找专辑。`--limit 30` 限制去重后的专辑数量，适合先小批核对；省略会处理全部。匹配要求专辑名和歌手一致，优先采用年份相同的版本；地区缺失、合辑歌手或名称差异可能导致失败，请改为手动提供官方链接，不会猜测并写入错误专辑。XML 保留在本机，无需提交 Git。

## 更新、预览和发布

正常导入会更新 `worlds-site/public/records.json`，将 600×600 WebP 封面保存到 `worlds-site/public/media/spring/records/`。专辑以 Apple Music 编号或 slug 合并，人工心情、推荐曲、喜欢、新入库、唱片色、内页和强调色仅在新来源明确指定时覆盖。旧封面仅在上述占位替换条件下清理。批量查询之间至少间隔约 250 毫秒；网络、地区或封面转换失败时会报错，专辑资料全部成功后才更新 JSON。

在本地磁盘项目副本刷新预览：

```powershell
pnpm dev
# 打开 http://127.0.0.1:4321/spring ，刷新唱片架
```

已有开发服务时，刷新页面即可；服务未同步时重启。`pnpm preview` 展示构建产物，先执行 `pnpm build` 才能看到最新导入。发布前按 [发布与维护](发布与维护.md) 检查公开资源和项目子路径。

仅在已经设置远端的 Git 发布副本中执行，先核对暂存内容：

```powershell
git add -- worlds-site/public/records.json worlds-site/public/media/spring/records
git diff --cached --stat
git commit -m "Update Apple Music collection"
git push origin main
```

仓库 Pages 的 Source 需设为 GitHub Actions；推送后在 Actions 确认构建和部署成功，再刷新线上春季唱片架。不要上传完整私人工作目录或 `Library.xml`；首次尚未初始化 Git / 配置远端时，先按现有发布指南建立发布副本。

离线检查导入逻辑：

```powershell
node --test tests/apple-music-import.test.mjs
```
