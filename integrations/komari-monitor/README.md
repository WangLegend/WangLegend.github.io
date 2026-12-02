# Komari + SAO 已部署

部署日期：2026-11-23（北京时间）。

- 公开面板：https://83047295.xyz:2053/
- 管理后台：https://83047295.xyz:2053/admin
- 站内入口：http://localhost:4313/spring/monitor
- 私人归档：E:\VPS\服务探针。

用户已授权公开展示。访客无需登录，管理后台使用独立账号；公开节点接口未包含 IP 或 Agent token。

VPS 上运行 Komari 1.6.2、Agent 1.6.20、SAO 2.0.2。Nginx 在 HTTPS 2053 端口转发至 127.0.0.1:25774，并支持 WebSocket。现有代理服务与端口保留。无需本地 SSH 隧道。

已核验真实指标、节点详情、实时及历史图表；重启监控服务后配置与记录保留，节点重新上线。三个新增服务设置了开机启动；未做整机重启或完整恢复演练。三网 Ping、丢包及通知尚未配置。

前端、Astro 构建通过，49 项站点测试与 52 项根目录测试通过。备份使用 SQLite 在线 backup API，并通过 integrity_check；本地备份与 VPS 原件 SHA-256 相同。

## 本目录文件

- release-lock.json：官方固定版本、URL 和 SHA-256。
- download-releases.ps1：下载并校验三个产物，输出到私有的 .maintenance。
- preflight.sh：只读环境检查。
- install-server.sh：首次安装，拒绝覆盖已有服务。
- bootstrap.py：新实例初始化；已有节点时拒绝重复创建。
- publish.sh：首次安装 HTTPS 转发；2053 被占用时拒绝运行。
- backup.py：在线备份数据库，打包主题与必要配置。
- 使用与维护.md：访问、服务管理、证书、备份与恢复边界。

这些脚本是部署留档，不要对已经运行的服务器重复执行首次安装。管理凭据和数据库不在本目录内，保存在 E:\VPS\服务探针。临时部署公钥已从 VPS 撤销。