---
{
  "title": "全局代理开着，也能低延迟共享键鼠：Tailscale、Deskflow 与 Windows 主机路由",
  "description": "一次校园网双机键鼠共享排查记录：保留全局代理和 TUN，通过精确主机路由改善 Tailscale 路径，并给出持久化、验证和完整撤销方法。",
  "summary": "从约 450 毫秒到 1–3 毫秒，问题出在隧道外面的路。记录适用条件、两端分工、逐步命令与恢复方法。",
  "date": "2026-11-21",
  "updatedAt": "2026-11-21",
  "layout": "article",
  "lang": "zh",
  "status": "published",
  "world": "autumn",
  "kind": "tutorial",
  "category": "网络与桌面工具",
  "tags": [
    "Windows",
    "Tailscale",
    "Deskflow",
    "全局代理",
    "路由",
    "键鼠共享"
  ]
}
---

# 全局代理开着，也能低延迟共享键鼠

我想用笔记本上的键盘和鼠标控制旁边的台式机。两台机器都需要保持代理客户端的“全局代理”和 TUN 虚拟网卡开启；台式机没有无线网卡，也不方便重新布线。

最后跑通的组合是：**Deskflow 共享键鼠，Tailscale 连接两台机器，在笔记本上增加一条只指向台式机校园网地址的 Windows 路由。**

本次调整后，笔记本发起的 Tailscale 探测从约 450 毫秒降到了 1–3 毫秒，实际键鼠操作也明显流畅。这个结果有明确的环境前提，下面同时记录怎样操作、为什么有效，以及不用时如何撤销。

> 本文是 2026 年 11 月 21 日的实操记录，已按公开技术文章处理。所有设备名称和设备 IP 均已替换为 example 示例；命令、拓扑和输出使用同一套示例值。延迟数字保留当时的测量记录，带地址的输出则是脱敏重排示意，不是原始日志。重启后的效果和双向长期稳定性尚未验证。

如果是第一次阅读，建议先读第 1–3 节，弄清是否适用于自己的网络；第 4–8 节按顺序操作。已经部署过、只是想撤销配置，可以直接读第 11 节。第 9 节保留实验边界，第 10 节用于日常排查。

**示例不能直接当成自己的配置。** 文中 `example-laptop`、`example-desktop` 是虚构设备名；`10.20.30.40`、`192.168.50.1` 和 `100.100.10.x` 等是教学用替代值，不指向作者的真实设备，也不保证在读者网络中有效。端口 `24800` 是 Deskflow 默认值，`41641` 是本次端点端口的示意，不需要照着为 Tailscale 另开一个固定端口。

## 1. 先看清两台电脑怎么连接

“摆在一起”不代表“处于同一个可互访的局域网”。下面保留本次连接关系，使用 example 地址重画：

```text
笔记本：192.168.50.20
    │ Wi-Fi
    ▼
自己的路由器：192.168.50.1
    │ 接入校园网，经过 NAT
    ▼
校园网络
    │
    ▼
台式机：10.20.30.40，有线接入
```

笔记本的 `192.168.50.20` 位于自己路由器的内侧。台式机直接访问这个地址，未必能找到笔记本。本次早期排查也遇到了这个方向不通的问题。

两台电脑加入同一个 Tailscale 网络后，各自又有了一个虚拟地址：

| 项目 | 笔记本 | 台式机 |
| --- | --- | --- |
| 设备名称（example） | example-laptop | example-desktop |
| 物理网络 | Wi-Fi，适配器名称为 WLAN | 有线校园网 |
| 物理 IPv4 | 192.168.50.20 | 10.20.30.40 |
| 物理默认网关 | 192.168.50.1 | 10.20.0.1 |
| Tailscale IPv4 | 100.100.10.1 | 100.100.10.2 |
| Deskflow 角色 | 服务器：提供键盘和鼠标 | 客户端：接收控制 |

本次记录的软件版本为 Deskflow 1.27.0、Tailscale 1.104.7；不同版本的菜单可能有变化。主机名、网卡名称和地址应以操作时查询的结果为准。

### 私有地址、网关和 NAT 各是什么？

可以把自己的路由器理解为一个有门卫的小区。笔记本的 `192.168.50.20` 是小区内部的门牌，`192.168.50.1` 是笔记本出门时先找的门卫，也就是默认网关。路由器把笔记本发出的连接转换成外侧地址，这个过程称为 NAT。

台式机在小区外。它直接发送到 `192.168.50.20`，网络未必知道这个“内部门牌”指的是哪一家。反过来，笔记本先向外建立连接，路由器通常可以记录连接并把返回包送回来。因此，两个方向的主动连接条件可能不同。

这也解释了为什么“笔记本能访问台式机”和“台式机能直接访问笔记本的 Wi-Fi 地址”不能相互推出。还要考虑校园网隔离、防火墙以及路由器策略，NAT 只是这里的一部分原因。

Tailscale 提供的是另一套双方可以识别的地址和连接机制。它不要求把笔记本的 `192.168.50.20` 直接暴露给台式机，也不要求为了本方案在路由器上配置端口转发。但能否直连、是否需要中继，仍然取决于实际网络。

### 服务器由键鼠所在的位置决定

Deskflow 里的“服务器”，是**实际连接着你要使用的键盘和鼠标的电脑**。它不要求是性能更强的机器，也不要求是台式机。

这里使用笔记本的键鼠，所以笔记本是服务器，台式机是客户端。以后如果改用台式机的键鼠，Deskflow 角色也要相应调整；本文的单侧路由优化不能据此直接镜像套用。

## 2. 三层分工：键鼠、隧道、隧道外面的路

可以把整个方案理解成“信件、信封、运输路线”：

| 层次 | 做什么 | 本次实例 |
| --- | --- | --- |
| Deskflow | 传递按键、鼠标移动等应用数据 | 台式机连接笔记本 100.100.10.1 的 TCP 24800 |
| Tailscale | 把应用数据放进加密隧道，连接两台设备 | 应用使用 100.x 虚拟地址 |
| Windows 路由 | 决定隧道外层网络包从哪个网卡出去 | 发往 10.20.30.40 的包走 WLAN 和 192.168.50.1 |

Deskflow 默认使用 TCP 24800，见其官方[配置说明](https://github.com/deskflow/deskflow/blob/master/docs/Configuration.md)。Tailscale 会尝试建立设备间直连，也可能使用中继，连接类型可通过 `tailscale ping` 或 `tailscale status` 检查，见官方[连接类型说明](https://tailscale.com/docs/reference/connection-types)。

### 一次鼠标移动实际上经过了什么？

按本次角色安排，可以顺着一次输入看完整过程：

1. 手在笔记本上移动鼠标。Deskflow 服务器读取输入，判断指针是否进入了台式机对应的屏幕区域。
2. 台式机的 Deskflow 客户端已经连接笔记本的 Tailscale 地址。服务器通过这个连接传递输入事件；“客户端主动连接服务器”和“输入主要由服务器发给客户端”并不矛盾。
3. Tailscale 处理指向对端虚拟地址的数据，并通过实际网络端点传输加密后的外层数据。
4. Windows 为外层数据选择出口。在优化后的笔记本上，发往示例目标 `10.20.30.40` 的流量匹配专门的主机路由，交给 Wi-Fi 网关。
5. 台式机收到数据后，Tailscale 交付给 Deskflow，Deskflow 再把事件作用到台式机的桌面。

显示器画面仍由台式机自己输出。这个方案主要共享输入，不是把台式机视频画面远程传回笔记本；屏幕共享、视频流畅度也不是本文测量的内容。

### TUN、TURN 和全局代理不要混在一起

本文涉及的是 **TUN 虚拟网卡**：它把系统中的部分 IP 流量引入代理程序。Tailscale 本身也提供虚拟网络接口，所以一台电脑上可能同时有多个“虚拟出口”。

TURN 是另一种用于中继的协议名，不能用来代称 TUN。Tailscale 文档里的 DERP 是它自己的中继机制，也不应仅因为“都有转发功能”就与 TURN 混为一谈。

“全局代理”通常描述进入代理程序的流量如何处理，不等于程序必然接管操作系统中每一个网络包。在本次路由方式下，目标主机的外层包能够通过 Windows 的物理网卡路线传输；如果某个客户端使用不同的拦截机制、强制策略或自动改写路由，效果可能不同。官方也说明，Tailscale 与其他 VPN 能否共存取决于路由、接口等配置，参见 [Tailscale 与其他 VPN 共存说明](https://tailscale.com/docs/reference/faq/other-vpns)。

### 为什么已经有 Tailscale，还会卡？

因为加密隧道也必须借助实际网络传输。应用把包交给 Tailscale 后，外层包仍然需要经过 Windows 的网络出口。如果外层流量又被代理 TUN 接管，就可能跟着代理线路绕远路。

本次观察到：两端代理 TUN 开启时延迟很高；关闭后明显降低。但日常工作依赖代理，因此长期关闭不符合使用要求。随后只改变笔记本到台式机物理地址的路由，就获得了低延迟路径。这支持“代理相关路径绕行是本次主要影响因素”的判断；没有进行完整抓包，不能把每一跳的行为都写成已证实事实。

### “direct”为什么不等于“一定很快”？

Tailscale 的 `direct` 说明连接没有经过它的中继，并不保证外层流量没有再经过其他 VPN 或代理。判断时要同时看**连接端点和延迟**。本次有价值的输出形如下面这样，设备名和地址已用 example 值替换：

```text
pong from example-desktop (100.100.10.2) via 10.20.30.40:41641 in 2ms
```

这里三个数字的含义不同：

- `100.100.10.2`：台式机的 Tailscale 虚拟地址。
- `10.20.30.40:41641`：本次探测选中的实际传输端点及端口；端口不是所有设备永远固定的值。
- `2ms`：这一轮探测的往返时间，不等于对所有应用延迟的测量。

### 为什么给 10.20.30.40 加路由，而不是只给 100.x 加规则？

`100.x` 是应用在隧道内使用的地址，`10.20.30.40` 是本次隧道外实际要抵达的目标。只照顾内层地址，不一定解决外层包仍走代理的问题。

这也是为什么“已经加了 Tailscale 的 DIRECT 规则”不一定有效。普通代理规则是否参与匹配，取决于客户端和运行模式；即使一条规则处理到了虚拟地址，也不能仅据此认定外层通信已经避开代理。本方案没有通过切换智能分流来达成目的，而是验证 Windows 主机路由的作用。

本次在笔记本上增加：

```text
目标：10.20.30.40/32
出口：WLAN
下一跳：192.168.50.1
路由跃点：1
```

`/32` 表示只匹配一个 IPv4 地址。它比默认路由的匹配更具体，因此 Windows 会优先考虑这条主机路由；不是单纯靠把跃点改成 1 来压过所有路由。同样长度的候选路由才进一步比较相关跃点。

通俗地说，就是告诉笔记本：“去这台台式机，请把包交给我自己的 Wi-Fi 路由器。”它仍然经过路由器和校园网，没有创造新的物理链路，也不能让原本被隔离的两张网络自动互通。

**影响范围是笔记本发往这个目标 IP 的流量，不限于键鼠软件。** 代理客户端仍保持全局模式，其他目的地址不受这条 `/32` 路由直接影响。这是一项 Windows 网络出口设置，不是代理客户端里的普通分流规则。

### 为什么是 `/32`，而不是整个校园网段？

`10.20.30.40/32` 只代表 `10.20.30.40` 一台主机。像 `10.0.0.0/8` 这样的规则会覆盖非常多的地址，可能改变其他校园服务、工作系统和虚拟网络的走向。既然只需要到一台台式机，就没有必要扩大范围。

同时，这条路由没有区分 TCP、UDP 或进程：同一个目标地址上的浏览器访问、文件共享等，也可能使用该路线。如果你只想让某个应用的某个端口直连，这是另一个需求，不能把本文的主机路由当成进程级分流。

## 3. 复现前，确认适用条件

本方案适合“同一校园或园区网络中，两台机器底层其实有一条可达路径，但代理影响了选路”的情况。它不保证适用于完全不同的外网、访客隔离网络、强制拦截流量的 VPN 或其他网络策略。

操作前准备好：

1. 两台 Windows 电脑，各自安装 Tailscale 与 Deskflow。
2. 两端登录同一个有权访问的 Tailscale 网络，设备显示在线。
3. 能在笔记本打开**管理员 PowerShell**；本地修改路由需要管理员权限。
4. 知道台式机当前物理 IPv4，以及两台电脑各自的 Tailscale 地址。
5. 保留两台电脑的本地输入方式。调试时可能暂时失去跨机控制。

本方案**不需要**启用 Tailscale 出口节点，不需要发布整个校园网的子网路由，也不需要为键鼠单独再叠加一条 VPN 隧道。它使用已经建立的 Tailscale 网络，只调整其中一个实际端点的 Windows 出口。

本次验证只覆盖 IPv4。如果实际探测使用了 IPv6 外层端点，添加一条 IPv4 主机路由不会强制所有连接改用 IPv4。先看输出，不要把“存在路由”误当成“所有连接都在使用路由”。

软件从官方入口获取：[Tailscale 下载](https://tailscale.com/download)、[Deskflow 发布页](https://github.com/deskflow/deskflow/releases)。保持 Deskflow 的加密连接；若出现证书信任提示，核对另一端显示的信息后再信任。

下面所有 PowerShell 代码块均为**单条物理行**。屏幕自动换行没有关系；一次复制一个代码块，粘贴后按回车。不要复制 `PS C:\...>` 提示符。如果看到 `>>` 且没有输出，可能是引号、括号或管道尚未闭合；按 `Ctrl+C` 取消当前输入，再从完整命令开始。

## 4. 第一步：记录参数和修改前的状态

### 4.1 先填好自己的参数表

把下面的“我的值”填写到自己的本地笔记里。后续每一条命令都要使用自己的值，尤其别把物理 IP 和 Tailscale IP 填反。

| 参数 | example 值 | 怎样获取 | 我的值 |
| --- | --- | --- | --- |
| 笔记本屏幕名称 | example-laptop | 笔记本 Deskflow 主界面 | 自行填写 |
| 台式机屏幕名称 | example-desktop | 台式机 Deskflow 主界面 | 自行填写 |
| 台式机物理 IPv4 | 10.20.30.40 | 台式机的以太网配置 | 自行填写 |
| 笔记本 Tailscale IPv4 | 100.100.10.1 | 笔记本运行 tailscale ip -4 | 自行填写 |
| 台式机 Tailscale IPv4 | 100.100.10.2 | 台式机运行 tailscale ip -4 | 自行填写 |
| 笔记本物理网卡名称 | WLAN | 笔记本的网络适配器配置 | 自行填写 |
| 笔记本 Wi-Fi 网关 | 192.168.50.1 | 笔记本物理 Wi-Fi 配置 | 自行填写 |

`C:\Program Files\Tailscale\tailscale.exe` 是常见安装位置的示例，不包含作者的个人用户目录。如果实际装在别处，需要修改路径；路径中的 `&` 是 PowerShell 调用带引号程序路径的运算符，要保留。

### 4.2 打开正确权限的 PowerShell

在开始菜单搜索 PowerShell，右键“以管理员身份运行”，接受 Windows 的权限提示。在**笔记本本机**打开它，后面创建路由的操作都在这个窗口进行。管理员权限只用于更改网络配置，并不要求用管理员身份登录所有软件。

只读查询可以先做；真正新增或删除路由时，如果出现 Access denied / 拒绝访问，先检查窗口权限，不要反复粘贴同一条修改命令。

### 4.3 查询物理与虚拟地址

在台式机运行 `ipconfig`，找到实际联网的以太网适配器，记下 IPv4。本文将其记作 example 值 `10.20.30.40`。不要误用虚拟交换机、代理 TUN 或 Tailscale 适配器的地址。

在两台机器分别运行下面的命令，确认各自 Tailscale IPv4：

```powershell
& 'C:\Program Files\Tailscale\tailscale.exe' ip -4
```

在笔记本的管理员 PowerShell 查看 Wi-Fi 配置：

```powershell
Get-NetIPConfiguration -InterfaceAlias 'WLAN' | Format-List InterfaceAlias,InterfaceIndex,IPv4Address,IPv4DefaultGateway
```

若找不到 `WLAN`，先运行 `Get-NetIPConfiguration` 查看真实网卡名称，然后替换后续命令里的网卡名称。

**预期结果：** Wi-Fi 网卡显示正在使用的 IPv4 和默认网关。若没有 IPv4 默认网关，先解决物理网络连接问题；后面不能拿空网关创建路由。`WLAN` 或 `Wi-Fi` 是网卡名称，不是无线网络的 SSID。

### 4.4 留下可以撤销的基线

记录修改日期、网卡名称、台式机物理 IP、Wi-Fi 网关、两台机器的 Tailscale 地址。还应记下 Deskflow 原来的角色、服务器地址、是否开机启动，以及服务启动类型。可以在两端用下面的只读命令记录服务状态：

```powershell
Get-Service -Name Deskflow -ErrorAction SilentlyContinue | Select-Object Name,Status,StartType
```

下面的路由查询也属于基线。截屏可以留作个人档案，公开分享时需要遮盖真实设备信息。基线的意义是将来能判断“哪些是我加的”，而不只是知道怎样删除。

在第一次添加路由前，分别检查是否已有相同目标的活动与持久路由，并保存输出或截图：

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore ActiveStore -ErrorAction SilentlyContinue | Format-List DestinationPrefix,InterfaceAlias,NextHop,RouteMetric,PolicyStore
```

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore PersistentStore -ErrorAction SilentlyContinue | Format-List DestinationPrefix,InterfaceAlias,NextHop,RouteMetric,PolicyStore
```

没有输出表示未查询到对应记录。若已经有记录，先分清它的用途，不要覆盖或删除来源不明的路由。本文后续持久化命令只用于“没有预存路由，或明确知道已有活动路由就是本方案刚创建的临时路由”的情况。

> 本次机器已经完成持久化，重新查询应当能看到记录。存档读者不需要为了跟着文章操作而删除、重建一遍。

本次活动路由中原有的临时记录与持久化后的记录，都属于同一次方案的不同阶段，不是要求读者创建两套互不相关的路由。

## 5. 第二步：先让 Deskflow 通过 Tailscale 连上

### 笔记本：服务器

1. 打开 Deskflow，选择“使用此计算机的键盘和鼠标”，设为服务器。
2. 打开服务器配置，添加台式机屏幕。名称应与台式机 Deskflow 窗口显示的名称一致，本次为 `example-desktop`。
3. 按真实摆放位置排列屏幕。例如台式机在笔记本右侧，就把对应屏幕放在右侧。
4. 启动服务器，确认进入等待连接状态。

这里填写的是 Deskflow 的屏幕名称，不一定等于你平时给电脑起的备注。最稳妥的做法是复制客户端主界面显示的名称，核对后再保存。名称、物理 IP、Tailscale IP 分别解决不同问题，不能彼此替代。

服务器屏幕布局决定从哪条边越过去。例如笔记本在左、台式机在右，指针应从笔记本右边缘进入台式机。网络已连接却总是移不过去时，先检查排列和边界方向，而不是马上改网络。

### 台式机：客户端

1. 选择“使用另一台计算机的鼠标和键盘”，设为客户端。
2. 服务器地址填写**笔记本的 Tailscale IPv4**，本次为 `100.100.10.1`。
3. 使用双方一致的端口，默认是 TCP `24800`，启动连接。
4. 查看日志是否已连接；再实际移动鼠标越过配置的屏幕边界，测试按键输入。

**本步通过标准：** 两端 Deskflow 都没有持续重试连接的错误，笔记本输入确实能作用到台式机。速度可能暂时还不理想，这一步只验证“能用”，后面才比较“是否低延迟”。如果日志一直连接超时，先查两端是否在线、服务器是否监听和端口是否放行。

这时不需要填写台式机物理 IP 作为客户端的服务器地址。客户端要找的是笔记本服务器，因此使用笔记本的 Tailscale 地址；台式机物理 IP 留到后面的 Windows 路由步骤使用。

如果怀疑端口不通，可以在台式机测试：

```powershell
Test-NetConnection 100.100.10.1 -Port 24800
```

`TcpTestSucceeded : True` 只说明此次 TCP 建连成功，还要结合 Deskflow 的连接日志与实际输入判断。尤其是经过代理 TUN 的普通端口测试，不能单独当作端到端应用正常的证明。

如日志提示防火墙阻止服务器连接，在笔记本检查现有 Deskflow 入站规则。确实缺少规则时，可只允许台式机 Tailscale 地址访问服务器端口，避免为排查而关闭整个防火墙：

```powershell
New-NetFirewallRule -Name 'Deskflow-Tailscale-Example' -DisplayName 'Deskflow over Tailscale example' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 24800 -RemoteAddress 100.100.10.2 -Profile Any
```

这是**按需补充步骤**，不是本次低延迟修复的必要新增操作。创建前先运行 `Get-NetFirewallRule -Name 'Deskflow-Tailscale-Example' -ErrorAction SilentlyContinue`，避免重复创建。若 Tailscale 的设备访问策略本身不允许通信，还需检查相应权限，添加 Windows 规则不能绕过它。

## 6. 第三步：只在笔记本添加临时路由，先试效果

保持代理的全局模式与 TUN 开启，避免测试条件变化。先在笔记本记录一组优化前结果：

```powershell
& 'C:\Program Files\Tailscale\tailscale.exe' ping --c 5 --until-direct=false 100.100.10.2
```

接着在笔记本管理员 PowerShell 获取网卡对象：

```powershell
$wifi = Get-NetIPConfiguration -InterfaceAlias 'WLAN' -ErrorAction Stop
```

这条命令只是把 Wi-Fi 配置保存到当前 PowerShell 窗口的 `$wifi` 变量里，没有修改网络。可以展开核对：

```powershell
$wifi | Format-List InterfaceAlias,InterfaceIndex,IPv4Address,IPv4DefaultGateway
```

后续使用的 `$wifi.InterfaceIndex` 是网卡编号，`$wifi.IPv4DefaultGateway.NextHop` 是下一跳网关地址。让命令读取它们，可以避免把网卡编号手写错；但你仍然要确认选中的是正确的物理网卡。新开 PowerShell 窗口后，必须重新获取 `$wifi`。

确认上面查询到的网关是当前 Wi-Fi 网关，再创建仅在当前系统运行期间有效的路由：

```powershell
New-NetRoute -DestinationPrefix '10.20.30.40/32' -InterfaceIndex $wifi.InterfaceIndex -NextHop $wifi.IPv4DefaultGateway.NextHop -RouteMetric 1 -PolicyStore ActiveStore -ErrorAction Stop
```

如果提示对象已存在，不要反复执行；先回到第四节检查当前路由。出现其他红色报错时也应先处理，不要继续假定创建成功。

成功时通常会显示包含目标前缀、下一跳、跃点和 `ActiveStore` 的记录。再查一次活动路由，核对目标和网关：

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore ActiveStore | Format-Table DestinationPrefix,InterfaceAlias,NextHop,RouteMetric
```

**本步不修改的内容：** Wi-Fi 自己的 IP、默认网关、DNS 和代理全局模式都不需要改。不要把 `10.20.30.40` 设为笔记本 IP，也不要把 `192.168.50.1` 填成 Tailscale 服务器地址。

再做同一组探测：

```powershell
& 'C:\Program Files\Tailscale\tailscale.exe' ping --c 5 --until-direct=false 100.100.10.2
```

本次开始时仍有约 459、486 毫秒的结果，随后切换到 `10.20.30.40:41641`，降到 1–3 毫秒；再测五次仍为 1–3 毫秒。不要只凭第一次探测判断失败，也不要只挑最好的一次记录。

读输出时可以按下面三种情况判断：

| 看到什么 | 说明什么 | 下一步 |
| --- | --- | --- |
| 目标为预期校园网物理地址，延迟明显降低 | 当时找到了目标的较短传输路径 | 再测一组并测试实际输入 |
| 仍是陌生出口地址或中继，延迟仍高 | 路由可能没有被采用，或直连条件不满足 | 检查目标、网卡、当前活动路由和网络隔离 |
| 超时或命令直接报错 | 不能据此判断优化成功 | 保留错误，先查基础连接，必要时撤销临时路由 |

不要只看到地址属于 `10.x` 就认定成功。它必须是你自己的台式机当前物理地址，且低延迟结果能重复出现。

本次排查也使用过以下调试命令来促使 Tailscale 刷新网络状态。它们不是每次开机都要运行的常规设置；如果已经低延迟，就无需再执行。`debug` 子命令可能随版本变化，可先用 `tailscale debug --help` 核对支持情况。

```powershell
& 'C:\Program Files\Tailscale\tailscale.exe' debug rebind
```

```powershell
& 'C:\Program Files\Tailscale\tailscale.exe' debug restun
```

确认探测改善后，实际操作 Deskflow。测试鼠标移动、连续打字，以及屏幕来回切换是否正常。若没有改善，删除本节临时路由即可；不要急于持久化。

## 7. 第四步：把验证有效的临时路由保存下来

Windows 将路由区分为当前生效的 `ActiveStore` 和重启后保留的 `PersistentStore`。微软说明，`New-NetRoute` **省略 `-PolicyStore` 时，默认写入两者**；本方案利用这一行为完成持久化，见 [New-NetRoute 官方文档](https://learn.microsoft.com/en-us/powershell/module/nettcpip/new-netroute)。

下面在笔记本执行。第一条重新获取网卡，避免更换 PowerShell 窗口后变量丢失：

```powershell
$wifi = Get-NetIPConfiguration -InterfaceAlias 'WLAN' -ErrorAction Stop
```

为了便于看清每一步，这里将持久化拆成“检查、删除临时项、重新创建、验证”，不使用很长的一行条件脚本。这期间键鼠连接可能有短暂波动，应在笔记本本地操作。

### 7.1 先检查：是否已经保存过？

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore PersistentStore -ErrorAction SilentlyContinue | Format-Table DestinationPrefix,InterfaceAlias,NextHop,RouteMetric
```

如果已有正确网卡、正确网关、跃点 1 的持久路由，就**跳过下面的删除和创建**，直接进入 7.4 验证。存在一条来源不明或网关不符的持久路由时，也先停下来确认来源，不要覆盖它。

没有对应持久路由，并且第六节临时路由已验证有效，才继续。

### 7.2 删除刚才亲自创建的临时活动项

下面只删除第六节对应的精确记录。若你跳过了第六节，本来就没有临时项，则不需要执行这条删除。

```powershell
Remove-NetRoute -DestinationPrefix '10.20.30.40/32' -InterfaceIndex $wifi.InterfaceIndex -NextHop $wifi.IPv4DefaultGateway.NextHop -RouteMetric 1 -PolicyStore ActiveStore -Confirm:$false -ErrorAction Stop
```

这样做是为避免下一步创建同一条活动记录时出现“已存在”冲突。删除成功通常没有输出；如果出现意外错误，先查询现状再继续。

### 7.3 重新创建，同时写入活动和持久存储

```powershell
New-NetRoute -DestinationPrefix '10.20.30.40/32' -InterfaceIndex $wifi.InterfaceIndex -NextHop $wifi.IPv4DefaultGateway.NextHop -RouteMetric 1 -ErrorAction Stop
```

注意它与临时命令的区别：**去掉了 `-PolicyStore ActiveStore`，其余目标、网卡、网关和跃点保持一致。** 按微软文档，这时默认保存到两种存储。如果本步失败，不能认定持久化完成；需要立即恢复低延迟时，可重新运行第六节的临时创建命令，再另行排查保存失败的原因。

### 7.4 分别确认“已保存”和“现在生效”

最后单独查询持久存储：

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore PersistentStore | Format-Table DestinationPrefix,InterfaceAlias,NextHop,RouteMetric
```

本次查询得到的字段结构如下，地址已替换为 example 值：

```text
DestinationPrefix    InterfaceAlias NextHop       RouteMetric
-----------------    -------------- -------       -----------
10.20.30.40/32      WLAN           192.168.50.1              1
```

**这能确认配置已经保存，不能替代重启测试。** 下次方便重启笔记本时，再查询一次上述持久路由，并重复第六节的 Tailscale 探测和实际键鼠测试。若仍使用本地端点且低延迟，才能补充记录“重启验证通过”。

再查询 `ActiveStore`，确认当前会话也有正确记录：

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore ActiveStore | Format-Table DestinationPrefix,InterfaceAlias,NextHop,RouteMetric
```

活动记录和持久记录各出现一次是正常的，代表“现在用”和“以后保留”两个状态，不是两条相互争抢的不同规则。

### 7.5 下次重启时怎样验收？

1. 保持日常使用条件一致：代理仍是全局模式，TUN 仍开启。
2. 等待 Wi-Fi 连上、Tailscale 在线，再查询持久和活动路由。
3. 从笔记本向台式机做两组 Tailscale 探测，记录实际端点和每次延迟。
4. 启动 Deskflow，移动指针跨屏、连续打字，再切回笔记本。
5. 确认日常依赖代理的服务仍能使用，记录日期、是否有异常和是否修改过其他设置。

如果路由保留但端点又绕远了，说明“持久化写入”和“当前路径选择”需要分别排查。不要用“文件里有配置”替代网络测试。

持久路由本身不需要定时任务或每次登录执行脚本。它也不会自动保证 Tailscale 在线或 Deskflow 已启动，这些是另外两项启动条件。

## 8. 台式机要做什么，日常如何启动？

台式机不用照抄笔记本的路由。`10.20.30.40` 本来就是台式机自己的地址，照抄不解决反方向问题。

保留以下设置即可作为当前方案的运行基础：

| 设备 | 日常需要保持的状态 |
| --- | --- |
| 笔记本 | Tailscale 在线；Deskflow 服务器运行；本方案持久路由存在 |
| 台式机 | Tailscale 在线；Deskflow 客户端连接 100.100.10.1 |
| 两端代理 | 按日常需要维持全局代理与 TUN，不必为本方案切换智能分流 |

在各软件界面中核对随系统启动或登录启动的选项。若采用 Deskflow 的 Windows 服务模式，可以在两端查询：

```powershell
Get-Service -Name Deskflow | Select-Object Name,Status,StartType
```

若服务已安装但被此前排查停掉，在相应电脑管理员 PowerShell 恢复启动：

```powershell
Start-Service -Name Deskflow
```

`Stop-Service` 只是停止服务；要恢复运行，用 `Start-Service`，不需要重装。只有明确采用服务模式且希望自动启动时，才设置：

```powershell
Set-Service -Name Deskflow -StartupType Automatic
```

服务自动启动、图形界面启动和当前用户的配置加载不应混为一谈。实际重启后仍应检查 Deskflow 是否使用正确角色和地址。Tailscale 在线也要实际确认，不能只以后台进程存在判断。

### 一次正常使用的启动顺序

先让两台机器各自连上网络和代理，再确认 Tailscale 在线；启动笔记本的 Deskflow 服务器，然后让台式机客户端连接。在已经配置好服务和启动项的环境中，这些过程可以自动完成，但首次仍建议人工逐项核对。

台式机客户端先启动而笔记本服务器还未就绪时，出现短暂重试并不必然是故障。持续重试才需要按第十节排查。笔记本休眠或关机后，服务器不再提供输入，不能期望台式机继续接收它的键鼠控制。

### 为什么暂时不改台式机的反向路由？

本次已验证的是从笔记本发起的路径。台式机若要添加另一条物理路由，需要知道笔记本在它那一侧真正可达的端点，而不是简单使用笔记本的内网地址。把“台式机到笔记本”的包指向一个无法到达的 `192.168.50.20`，不会绕过 NAT。

反向优化应另做一次有基线、临时测试和撤销记录的实验。当前实际控制已经改善时，不为追求形式上的对称而添加未经验证的路由。

## 9. 本次实测记录与结论边界

| 检查项 | 本次记录 | 能支持的结论 |
| --- | --- | --- |
| 调整前笔记本发起的 Tailscale 探测 | 约 450 毫秒，曾有 459、486 毫秒输出 | 当时路径延迟明显偏高 |
| 临时主机路由生效后 | 端点 `10.20.30.40:41641`，1–3 毫秒，重复五次仍在该范围 | 当时笔记本发起的探测已获得低延迟路径 |
| 实际键鼠操作 | 使用者反馈“比较流畅” | 当前使用体验改善，未量化端到端输入延迟 |
| 持久化查询 | PersistentStore 中存在 WLAN、192.168.50.1、跃点 1 的目标路由 | 持久配置写入成功 |
| 重启后验证 | 尚未执行并记录 | 不能声称已通过重启验收 |
| 台式机主动发起的反向探测 | 排查阶段仍曾出现约 450–540 毫秒 | 不能声称两端主动选路均已优化 |
| 长时间、休眠恢复、网络切换 | 尚无完整记录 | 不能保证所有场景持续低延迟 |

“笔记本发起的探测变快”和“反向主动发起探测也变快”是不同检查项。每条探测结果本身是往返测量；这里区分的是发起方及其当时选中的路径。当前只对成功验证的范围下结论。

早先尝试过 PowerToys 无界鼠标、Deskflow 直接访问物理地址、ShareMouse 等方式。这些尝试帮助暴露了网络互访和路径问题，但不足以证明相关软件本身不稳定。本方案的关键收获是：**更换上层共享软件之前，先检查底层到底走了哪条路。**

## 10. 出问题时，按这个顺序查

可以先按下表定位故障处在哪一层：

| 症状 | 优先检查哪层 | 先做什么 |
| --- | --- | --- |
| 两端 Tailscale 看不到或离线 | 网络接入、登录及访问权限 | 确认物理网络和同一 tailnet 中的设备状态 |
| Tailscale 超时或很慢 | 实际网络路径 | 查看 ping 输出端点，再核对活动路由 |
| Tailscale 正常，Deskflow 连接不上 | 应用连接、防火墙、证书 | 检查服务器地址与 TCP 24800，再看两端日志 |
| Deskflow 已连上，但鼠标过不去 | 屏幕配置及输入层 | 检查名称、相邻位置与跨屏方向 |
| 只有闲置时指针转圈 | Windows 指针或后台程序状态 | 做暂停共享的对照观察，不直接归因于路由 |

### 突然又卡了

先在笔记本执行 Tailscale 探测，查看是否仍走 `10.20.30.40`。如果端点变成代理出口或中继，再核对路由和物理网络。不要一开始就重新安装 Deskflow。

检查活动路由：

```powershell
Get-NetRoute -DestinationPrefix '10.20.30.40/32' -PolicyStore ActiveStore | Format-Table DestinationPrefix,InterfaceAlias,NextHop,RouteMetric
```

再查笔记本当前网关和台式机当前 IPv4。如果改连手机热点、换了路由器，或者校园网重新分配了台式机地址，旧持久路由就可能失去作用。它不会自动追踪这些变化。先按第十一节删除旧规则，再用新参数重新做临时测试。

这里有一个容易忽略的细节：**删除旧规则时，要用旧记录的网关和目标；创建新规则时，才用当前的新值。** 如果直接把撤销命令里的网关换成新网关，它就可能匹配不到旧记录。

需要长期移动办公时，固定网关的持久路由存在维护成本。本文没有部署开机或联网自动修复脚本，也没有验证按网络环境自动启停规则的行为。更换网络后应重新判断适用性。

### Tailscale 低延迟，但键鼠仍不能用

转到应用层检查：Deskflow 服务器是否运行、客户端地址是否正确、屏幕名称和布局是否匹配、证书是否被信任、服务器端防火墙是否允许 TCP 24800。把问题分层，避免反复调整已正常的路由。

### 端口测试 True，却仍不能控制

端口连通不等于 Deskflow 协议握手和屏幕注册成功。以 Deskflow 日志和实际输入测试为准，必要时保留日志中的错误行。分享日志前去掉凭据和无关个人信息。

### 系统提示命令不完整，或者脚本顺序乱了

按 `Ctrl+C` 返回正常的 `PS ...>` 提示符。重新按章节顺序逐个复制单行命令，不要把多段文字和提示符一起粘贴。本次确实发生过多行输入顺序异常；看到 `>>` 并不意味着持久化已成功。

### 笔记本闲置后，鼠标指针出现转圈

本次使用中还出现过另一个现象：笔记本闲置时箭头旁出现蓝色小圆圈，但仍能操作，移到台式机时不转。暂停 Deskflow 后仍然出现，桌面和记事本窗口中都能看到。

后续使用者定位到 Clipboard Sync 的输入服务反复启动。官方当前源码中的 `InputAgentSupervisor` 确实包含输入代理退出后的自动重启逻辑，可以在 [InputAgentSupervisor.cs](https://github.com/qiudaomao/clipboardSync/blob/main/win/ClipboardSyncInputService/InputAgentSupervisor.cs) 中查看。这是共享输入组件的另一个问题，不需要通过修改本方案路由来处理。导致输入代理最初退出的具体错误，尚未取得笔记本日志确认；也未核对其安装版本与官方当前源码是否完全一致。

Windows 有“后台工作”和“忙碌”等不同指针状态，可参见微软的[标准指针说明](https://learn.microsoft.com/en-us/windows/win32/menurc/about-cursors)。如果是箭头旁的小圆圈，和整个指针变成等待图标，排查入口可能不同。先观察它出现在哪个屏幕、哪个窗口，以及恢复移动后是否消失。

建议在不依赖跨机输入的时刻做一组对照：

1. 暂停 Deskflow 的输入共享，使用笔记本自己的输入设备，保持 Tailscale 和代理状态不变。
2. 按与平时相同的等待时间观察。如果仍然出现，不能只归因于共享软件。
3. 恢复 Deskflow，用相同方式再观察。如果只有共享开启时稳定复现，再优先检查 Deskflow 的版本、日志和指针状态处理。
4. 转圈持续时，在笔记本本地打开任务管理器观察是否有明显持续工作的进程。CPU 或磁盘忙只能提供线索，不能凭一张截图认定具体原因。

不要为了消除图标就删除已经验证有效的路由，也不要把“隐藏忙碌指针动画”当作故障修复。本例说明：网络流畅度和系统忙碌指针可以是两件事，应分别寻找证据。

## 11. 弃用时如何恢复原状

恢复可以分两级：**只撤销低延迟路由优化**，或者**停用整套键鼠共享方案**。前者无需卸载软件，后者也不需要关闭日常代理。

### 11.1 只撤销这条主机路由

这种恢复适用于“我还想保留 Tailscale 和 Deskflow，只是不想要这个出口例外”。它只撤销 Windows 主机路由，**不会**退出 tailnet、删除 Deskflow 配置、恢复旧服务器地址或改动代理运行模式。

以下命令都在笔记本管理员 PowerShell 执行，参数对应本次已经确认的记录。若你使用的是其他地址或网卡，先替换成自己的值。

先查询第四节的活动、持久路由，确认目标确实是本方案创建的那一条。若添加前就有同样的记录，不应把它当成新建配置删除，而应按之前保存的状态恢复。

先删除持久存储中的精确匹配记录：

```powershell
Remove-NetRoute -DestinationPrefix '10.20.30.40/32' -InterfaceAlias 'WLAN' -NextHop '192.168.50.1' -RouteMetric 1 -PolicyStore PersistentStore -Confirm:$false -ErrorAction SilentlyContinue
```

再删除活动存储中可能仍存在的同一记录，让撤销立即生效：

```powershell
Remove-NetRoute -DestinationPrefix '10.20.30.40/32' -InterfaceAlias 'WLAN' -NextHop '192.168.50.1' -RouteMetric 1 -PolicyStore ActiveStore -Confirm:$false -ErrorAction SilentlyContinue
```

这两条限制了目标、网卡、下一跳和跃点。不要将其简化为不带筛选条件的 `Remove-NetRoute`；微软说明该命令不带参数会删除全部路由，包括默认路由，见 [Remove-NetRoute 文档](https://learn.microsoft.com/en-us/powershell/module/nettcpip/remove-netroute)。

删除后，分别重跑第四节的两个查询，确认本方案对应的记录消失。删除命令没有输出不等于已经删除成功；若查询仍有记录，先检查权限、参数及残留记录，不要清空整个路由表。

撤销后 Windows 将按原有其他路由选路。Tailscale 的现有连接可能需要重新探测或重连才能反映变化，延迟也可能回到优化前水平。这不表示撤销失败。

撤销验收要看三件事：本方案的活动和持久记录都已消失；日常网络和代理仍正常；如果继续使用 Deskflow，其连接行为与撤销后的网络条件一致。不要把“鼠标还是能用”误当成路由没删掉，也不要把“延迟变高”误当成电脑网络被破坏。

### 11.2 停止共享，但保留软件

在两端 Deskflow 界面停止连接或服务，并按需关闭它的自动启动。若两端采用服务模式，可在各自管理员 PowerShell 执行：

```powershell
Stop-Service -Name Deskflow
```

如果你曾专门把服务改成自动启动，现在希望保留安装但手动启用，可执行：

```powershell
Set-Service -Name Deskflow -StartupType Manual
```

这不是恢复此前任意状态的万能命令。若修改前记录的是其他启动类型，应恢复原来记录的值；图形界面的登录启动项也需单独取消。

Tailscale 如果还用于其他任务，可以继续运行。只有确定不再需要时，才在界面断开、退出或卸载，避免影响其他设备连接。

如果要恢复“改用 Tailscale 前”的 Deskflow 连接地址，在台式机客户端界面填回第四节记录的旧值。例如示例旧值可能是 `192.168.50.20`，但它是否可达取决于网络拓扑；恢复旧值只表示配置恢复，并不保证旧方案本来就能工作。若目标是完全不用共享，直接停止客户端即可，无需填回一个已知不通的地址。

### 11.3 清理由本文按需创建的防火墙规则

只有你确实在第五节创建了这个固定名称的规则，才在笔记本管理员 PowerShell 删除：

```powershell
Remove-NetFirewallRule -Name 'Deskflow-Tailscale-Example' -ErrorAction SilentlyContinue
```

不要批量删除所有名称带 Deskflow、Tailscale 或其他共享工具的防火墙规则。历史排查中还可能存在不同名称的规则，应先查询来源与用途，逐条确认后处理。本文路由撤销不要求改动这些历史规则。

### 11.4 处理旧方案留下的配置

这部分属于历史清理，不属于低延迟主机路由的必需恢复步骤：

- 如果代理客户端里只为本次尝试添加过 `tailscale.exe`、`tailscaled.exe` 的 DIRECT 规则和 `100.64.0.0/10` 的 DIRECT 规则，可在不再需要时逐条删除自己新增的项目。本次已验证的修复依据是 Windows 主机路由，不能把效果全部归因于这些附加规则。
- 早先为无界鼠标添加过 `10.20.30.40 example-desktop` 的 hosts 映射。若确定其他任务不依赖它，可用管理员文本编辑器打开 `%SystemRoot%\System32\drivers\etc\hosts`，只删除自己添加的这一行，保留其余内容，再运行 `ipconfig /flushdns`。使用数字地址的本方案不依赖该主机名映射。
- 停用整套方案后，可通过 Windows“已安装的应用”卸载 Deskflow 和不再需要的 Tailscale。卸载与退出 tailnet 是不同动作；要撤销设备在 tailnet 中的身份，还需在 Tailscale 管理界面移除相应设备。

此前共享软件的开机启动项也应按实际需要处理，避免多个软件同时接管键鼠。不要为了清理本方案去重置全部代理设置、网络设置或防火墙。

### 11.5 撤销项目对照表

| 修改项目 | 在哪里恢复 | 恢复后的检查 |
| --- | --- | --- |
| 主机路由 | 笔记本，删除精确匹配的 PersistentStore 与 ActiveStore 项 | 两种存储都没有本方案条目 |
| Deskflow 客户端地址 | 台式机 Deskflow 界面 | 填回先前记录，或停用客户端 |
| Deskflow 服务运行状态 | 两端各自操作 | 恢复到基线记录的运行状态 |
| Deskflow 服务启动类型及界面启动项 | 两端分别恢复 | 重启后不再自动启用已停用的共享 |
| 本文可选防火墙规则 | 仅在创建过它的笔记本删除 | 固定 example 规则名查询不到 |
| Tailscale 设备身份 | 按需在管理界面移除 | 确认不影响其他用途后再移除 |
| 旧 DIRECT 规则、hosts 条目 | 仅清理亲自新增的历史项 | 保留所有无关配置 |

如果修改前没有做基线，能可靠撤销的是明确知道由本次新增的项目；无法仅凭本文推断某台电脑所有软件的原始状态。这也是从第一步开始记录比事后“全部重置”更可靠的原因。

## 12. 作为网站文章维护这份记录

这份稿源使用 Markdown，正文不依赖本机截图、账号页面或外部图床。网络示意采用纯文本，方便在当前网站阅读器和其他 Markdown 环境之间迁移。

公开稿已经将设备名称和设备地址替换为 example 值，不嵌入真实账号、tailnet 名称、个人用户目录和原始桌面截图。`100.64.0.0/10` 等协议网段以及默认端口属于技术说明，没有替换成无效占位符。真实设备参数如需留档，应另外保存在自己的私密记录中，不与网站稿源混放。

发布前重新检查版本与官方链接，确认没有在后续补充日志时把真实名称、地址、密钥或账号带回正文。调整示例时需同时修改拓扑、参数表、命令、预期输出和撤销步骤，确保整篇文章仍能对上。

后续维护优先补充：重启后复测、休眠恢复、代理重连、台式机主动发起的反向探测，以及网络地址变化后的更新记录。没有执行的检查继续标为待验证。

本文属于秋季的技术记录与分享文章，位于秋季文章目录，以 `status: published` 纳入站点构建；冬季保留为个人空间。后续修改后重新构建并检查文章代码块、表格和链接，再进入网站既有发布流程。文章路径为 `/autumn/read/tailscale-deskflow-global-proxy/`。源码的发布状态与远端部署是两件事，网站是否已上线仍以实际部署结果为准。

## 13. 留一张可持续补充的验收表

地址全部使用自己本地参数；若将这张表公开，应先脱敏。对尚未完成的项目保留“待测”，不替换成默认通过。

| 检查项 | 怎样检查 | 本次档案状态 |
| --- | --- | --- |
| 基础连接 | Deskflow 日志与真实跨屏输入 | 已记录成功 |
| 临时路由效果 | 相同代理状态下前后各两组 Tailscale 探测 | 已记录明显改善 |
| 当前活动路由 | 查询 ActiveStore | 已记录对应条目 |
| 持久配置 | 查询 PersistentStore | 已记录对应条目 |
| 重启恢复 | 重启后复查两个存储与输入 | 待测 |
| 休眠恢复 | 两端休眠唤醒后复查 | 待测 |
| 代理重连 | 保持全局模式，重连后复查路径 | 待测 |
| 反向主动探测 | 从台式机另做一组测量 | 未确认同样改善 |
| 转圈指针 | 暂停与恢复共享做对照，再检查其他输入组件 | 使用者已定位到 Clipboard Sync 输入服务反复启动；最初退出原因未确认 |
| 撤销演练 | 删除本方案项后查两种存储及日常网络 | 本文提供步骤，未执行并记录演练 |

## 14. 官方资料与查阅入口

以下资料用于核对工具行为，本文的具体延迟来自本次记录，不是官方给出的性能保证。

- [Tailscale：连接类型](https://tailscale.com/docs/reference/connection-types)：区分直连与中继。
- [Tailscale：Ping 类型](https://tailscale.com/docs/reference/ping-types)：理解 Tailscale 探测与普通系统 ping 的区别。
- [Tailscale：与其他 VPN 共存](https://tailscale.com/docs/reference/faq/other-vpns)：理解路由与接口的相互影响。
- [Deskflow：配置说明](https://github.com/deskflow/deskflow/blob/master/docs/Configuration.md)：查询应用参数与端口。
- [Microsoft：New-NetRoute](https://learn.microsoft.com/en-us/powershell/module/nettcpip/new-netroute)：查询主机路由创建与默认保存行为。
- [Microsoft：Remove-NetRoute](https://learn.microsoft.com/en-us/powershell/module/nettcpip/remove-netroute)：查询限定删除参数。
