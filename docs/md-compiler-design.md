# 面向个站的 Markdown 编译器：语法、架构与实现规格 v1.0

日期：2026-11-21。文档状态：设计交付；代码片段为实现参考和伪代码，尚未创建或执行编译器、安装依赖或运行测试。

**确定选择：Node.js 24+、TypeScript、unified/remark AST 管道；构建期生成框架无关的 SiteIR JSON；变量在 AST 上求值；数学和 Mermaid 保留语义占位节点。** 前端框架只影响适配器，不影响手稿或编译器。

## 0. 当前项目事实与交付边界

本次只读检查的原型根目录是 `C:\Users\Wang\Documents\Codex\2026-11-20\new-chat\outputs\luxun-site`。该项目已有 React/Vite、Node.js 24+ 声明及 `content/<world>/*.md`。README 和样稿显示它使用 `---` 包裹的 **JSON frontmatter**；`server/index.mjs` 的 `listContent` 用 `JSON.parse` 读取，`src/Pages.jsx` 的阅读页仍接收 HTML 字符串。它还包含后台写作与动态业务功能。

这些是迁移条件，不代表用户已经选定最终框架。本文不把现有前端约束带入 IR，也不把后台业务、SQLite 或站点服务迁入编译器。本设计文档交付在当前工作区 `E:\个站\docs\md-compiler-design.md`；原型未修改。

第一版同时读取规范 YAML 和现存 JSON 对象形式的 frontmatter；旧后台写入器要在后续集成中改造，不能仅更换正文渲染器就宣称迁移完成。

## 第一部分：手稿语法契约

### 1.1 支持范围与保留语法

| 类别 | v1 确定行为 |
| --- | --- |
| 基础 | CommonMark 标题、段落、强调、粗体、引用、有序/无序列表、代码、链接、图片、分隔线、硬换行、引用式链接 |
| GFM | 表格、删除线、任务列表、自动链接；由 remark-gfm 处理 |
| 脚注 | 由 remark-gfm 解析，输出 footnoteRef 和独立脚注定义 |
| HTML | 不执行；原始 HTML AST 转为 literalBlock 或 text，并给 W_HTML_LITERAL。`<br/>` 不获得特殊权限，作者用 Markdown 硬换行 |
| 元数据 | 文首 YAML 映射；兼容整个头部为 JSON 对象的旧格式 |
| 模板 | `{{ path }}`，只读路径，无 JS、过滤器、算术、条件、函数或递归替换 |
| 容器 | `:::note`、`:::warning`、`:::tip`、`:::details`、`:::card`、`:::grid`、`:::data-list`、`:::data-table`、`:::column` |
| 行内 | `:badge[文字]{variant="success"}`、`:component[文字]{name="SiteLink" href="/about"}` |
| 数学/图表 | `$...$`、独占行的 `$$` 数学块、语言标记恰为 `mermaid` 的围栏代码块 |
| 不支持 | MDX/JSX、任意组件导入、远程 include、HTML 短代码、运行时模板、任意 SQL/JS 数据查询 |

指令采用 remark-directive 的无空格形式 `:::note`；v1 不接受 `::: note`，遇到这个形似指令的行报 E_DIRECTIVE_SYNTAX，而不静默当正文。标准 Markdown 中 `:::note` 原本只是文本；这是本手稿方言明确保留的命名空间。要展示原文，用代码块或转义首个冒号 `\:::note`。

### 1.2 Frontmatter：位置、字段、变量

```yaml
---
title: 我的研究主页
description: 文章、项目与工作记录
layout: article
tags: [研究, 工具]
date: '2026-11-21'
lang: zh
status: published
vars:
  author: 陆循
  projectCount: 3
dataSources:
  projects: ./data/projects.json
---
# {{ page.title }}

作者：{{ vars.author }}；共有 {{ vars.projectCount }} 个项目。
```

边界规则：

1. UTF-8，容许文件最开始的 BOM；CRLF/LF 均支持。去 BOM 并统一 LF 后形成 canonical source，位置偏移均以此版本计。
2. 只有首行**精确为** `---` 才开始 frontmatter；关闭行也必须精确为 `---`。前面有空白行就不识别。后文的 `---` 按 CommonMark 处理。
3. 缺关闭符是 E_FRONTMATTER_UNCLOSED，头部直到 EOF；不猜测正文起点。预览保留全文 literalBlock，frontmatter 输出默认值。
4. YAML 必须为映射。禁用自定义标签、锚点/别名、merge key、重复键和原型敏感键；只接受 JSON 可表示的数据。JSON 兼容头部也检查重复键，不能直接 JSON.parse 后再查重。
5. `title/description` 为可选字符串，默认空串；`layout` 默认 article，只接受 article/page/home；`tags` 默认空数组，只接受字符串数组；`date/updatedAt` 若出现，必须为真实日历日期的 YYYY-MM-DD 字符串；不自动转换 Date 或时区。
6. `lang` 默认 zh，只接受 zh/en；`status` 默认 draft，只接受 draft/published。其他现有元数据 `kind/category/series/revisionStatus/revisionNote` 接受字符串。`summary` 是 description 的旧别名；若只有 summary，复制到 description；若两者不同，保留 description 并给 W_METADATA_ALIAS。
7. 未声明的顶层字段报 E_METADATA_FIELD；自定义正文数据放 `vars`。`vars` 必须是 JSON 对象。`dataSources` 是别名到相对 JSON 路径的映射，仅供编译。
8. 没有 frontmatter 也合法，包括完全空文件。布局或发布流程可以另加“已发布页面必须有标题”的站点校验，不污染语言解析规则。

输出 `frontmatter` 是校验与默认化后的公开元数据，包含 `vars`，**不包含 dataSources 文件路径**。vars 中不得存私密数据，因为它会进入公开 JSON。数据源别名采用 `[A-Za-z_][A-Za-z0-9_-]*`，禁止 `__proto__`、`prototype`、`constructor`。

### 1.3 数据绑定：编译期与作用域

```text
binding := '{{' ws path ws '}}'
path    := root ('.' segment)*
root    := 'page' | 'vars' | 'data' | 'item' | 'index'
segment := [A-Za-z_][A-Za-z0-9_-]* | '0' | [1-9][0-9]*
ws      := 零个或多个空格或制表符（不跨行）
```

`page.*` 读取规范化的公开元数据但排除 vars；`vars.*` 读取 frontmatter.vars；`data.<alias>.*` 读取声明的本地 JSON；`item.*` 和 `index` 只在 data-list 的模板中有效。必须显式写根命名空间，`{{ title }}` 不支持。数组使用 `data.projects.0.name`；数字段只能访问数组元素，其他段只能访问对象自有属性。

- 只有**正文行内文本、指令标签、声明允许绑定的属性、链接 URL/标题、图片 URL/alt/标题**支持绑定。标准 Markdown URL 中含空格的引用写成 `<{{item.url}}>`，例如 `[项目](<{{item.url}}>)`，避免 Markdown URL 词法拒绝空格。
- 代码块、行内代码、数学、Mermaid、原始 HTML、frontmatter 字符串内部均不求值。
- 字符串/数值/布尔可转为正文文本；null、缺失值、对象、数组用于正文时报 E_BINDING_VALUE。数值采用 JSON 十进制字符串，布尔采用 true/false；不把对象变成 `[object Object]`。
- 插入值永远为 text，不重新解析 Markdown，也不重新扫描 `{{...}}`。例如变量值 `**粗体**` 就显示星号；变量值 `{{vars.other}}` 不发生第二轮求值。
- 属性若整个值为一个 binding，保留 JSON 类型后按属性 schema 校验；混合字面量的属性只拼接标量为字符串。`cols="{{vars.cols}}"` 可得到数字，`source` 与 `key` 只接受静态路径，不能绑定。
- 源码 `\{{ vars.author }}` 显示字面量 `{{ vars.author }}`。binding 必须是 inline tokenizer 产出的独立内部节点；不能对 MDAST.text 二次正则扫描，否则 Markdown 解码后的转义失效。
- 缺失引用输出原始 `{{...}}` 文本并报错；属性解析失败使整个扩展节点降级。没有无声空串或默认 fallback。

数据读取只发生在构建阶段。每个数据源对 `dataRoot`（默认项目根）解析，realpath 后必须仍在根内，拒绝绝对路径、UNC、网络 URL、目录和通过 symlink/junction 逃逸的路径；Windows 检查大小写与卷边界，使用 `path.relative` 逐段判断而非字符串前缀比较。只读 `.json`，单文件最多 5 MiB；源手稿最多 1 MiB、容器嵌套最多 32 层、单 data-list 最多 1000 条、总输出节点最多 100000，超限报错。

### 1.4 容器统一文法与闭合

```text
open  := indent fence name label? attributes? trailingSpace EOL
close := indent fence trailingSpace EOL_or_EOF
indent := 在当前 Markdown 容器内容坐标中的 0..3 个空格
fence := 连续 N 个 ':'，N >= 3
name  := [a-z][a-z0-9-]*
label := '[' 行内标签 ']'
attributes := '{' key='"value"' (space key='"value"')* '}'
```

示例：`:::note[阅读提示]{variant="note"}` 不允许重复表达 variant；note 的名称已经决定 variant，所以这个例子应报 E_ATTRIBUTE_UNKNOWN。正确形式是 `:::note[阅读提示]`。属性一律双引号，无事件属性、class/id 快捷写法或任意 CSS。字符串转义沿用指令解析器规则；属性归一化只在名称对应的白名单中进行，重复键报 E_ATTRIBUTE_DUPLICATE。

严格规则：

- open/close 独占行；开头不能中断未以空行结束的段落。列表和引用内允许容器，但必须使用显式列表缩进/引用前缀，不接受 lazy continuation 指令行。
- 同一嵌套链中，**外层冒号数量必须严格大于内层**。外层用 `::::`，内层用 `:::`。关闭行必须与当前层 opening 的 N 完全相同，不接受“更多冒号也算闭合”。
- fence 匹配在 Markdown tokenizer 的容器上下文中执行；代码围栏、缩进代码、行内代码内的 `:::` 不参与容器栈；不能用对整篇文本执行的简单行正则替代 tokenizer。
- close 只关闭栈顶，不跨层搜索；孤立关闭行报 E_DIRECTIVE_ORPHAN。遗漏关闭符不接受 EOF 自动闭合；容器外部 Markdown 上下文结束也不能自动当作成功闭合。
- 容器正文为完整块序列，允许标准 Markdown 与合法子指令。容器可为空，但 details/card/column 的标签不能为空，data-list 模板和 data-table 列定义不能为空。
- 不支持的名称仍消费一个结构完整的容器，整体变为 literalBlock 并记录 E_DIRECTIVE_UNKNOWN，不将里面的已知指令偷偷执行。

这是基于 directive 词法的**严格网站方言**。不能直接安装 remark-directive 就宣称满足上述全部规则；v1 还需要微型 micromark 扩展记录闭合原因、fence 长度及原始属性键，并报告重复键/隐式闭合。这些信息在普通 MDAST 属性对象中可能已经丢失。

### 1.5 提示、折叠、卡片与网格

````markdown
:::note[阅读前]
这里支持 **Markdown** 与 {{ vars.author }}。
:::

:::warning
此操作会覆盖旧文件。
:::

:::tip[小技巧]
使用快捷键可以提高效率。
:::

:::details[实现细节]{open="false"}
可以有列表、代码和公式。
:::

::::grid{cols="2" gap="md"}
:::card[编译器设计]{href="/articles/compiler"}
手稿到组件之间的桥梁。
:::
:::card[实验记录]
本地构建与验证。
:::
::::
````

| 名称 | 标签 | 允许属性 | 正文约束 |
| --- | --- | --- | --- |
| note/warning/tip | 可选，解析为 Inline[] | 无 | 任意 Block[] |
| details | 必需，Inline[] | open，只有 true/false，默认 false | 任意 Block[] |
| card | 必需，Inline[] | href，可选安全 URL | 任意 Block[]；href 只给标题链接，不把整张卡包为 anchor，避免嵌套链接 |
| grid | 不允许 | cols=1..4，默认 2；gap=sm/md/lg，默认 md | 直属子节点只能为 card，空白不计入 |

网格的 cols 是宽屏期望列数；窄屏降到 1 列由前端决定，不将断点、像素值写入手稿。布尔与整数字面属性在 schema 层转换，拒绝 `yes`、`2.5`、`02`。

### 1.6 数据列表和数据表

项目根下 `data/projects.json` 示例：

```json
[{"id":"md-bridge","name":"MD Bridge","url":"/projects/md-bridge","summary":"Markdown 到组件"}]
```

````markdown
::::data-list{source="data.projects" key="id"}
:::card[{{item.name}}]{href="{{item.url}}"}
第 {{index}} 项：{{item.summary}}
:::
::::

::::data-table{source="data.projects"}
:::column[名称]{field="name"}
:::
:::column[简介]{field="summary"}
:::
::::
````

data-list：source 必须是静态 `data.<alias>(.<segment>)*` 路径并指向对象数组；key 是每条记录内的静态路径，必需，值必须为字符串或有限数值，且在本次列表内唯一。正文是一个或多个 Block 的 itemTemplate，支持 card、段落等；v1 禁止模板内再出现 data-list/data-table，避免隐式多层循环。`index` 从 1 开始，只在此模板有效。

编译器先保存未绑定模板，再逐条在 `{page,vars,data,item,index}` 下编译，产生 `items[].blocks`。**浏览器只渲染 items，不再读取 source 或执行模板。** 为保留语义，IR 同时带 source、keyField、itemTemplate；itemTemplate 使用源字符串与语法版本封装，不是可执行函数，也不是尚待浏览器解释的 AST。

data-table：正文只允许 column。每列必需非空标签与静态 field（记录内部路径），可选 align=left/center/right，默认 left；列数 1..32。column 正文必须为空。每个 cell 读取字段后转换为一个 text inline，拒绝对象/数组/null/缺失，0 和 false 可用。表格不支持任意 HTML、函数式列 renderer 或逐行 Markdown 模板。若需复杂卡片，使用 data-list。

空数据数组合法，列表 items 和表 rows 为空；组件展示统一的空状态。数据源不存在、非数组、字段缺失、重复 key 都是 error；预览将整个数据块降为字面量，避免展示半份列表。输出只序列化渲染结果，不自动复制完整原始数据集。

### 1.7 行内扩展与组件注册

```markdown
目前状态 :badge[已完成]{variant="success"}。
访问 :component[关于作者]{name="SiteLink" href="/about"}。
```

badge 的 variant 为 neutral/info/success/warning，默认 neutral，label 为 Inline[]，标签中禁止再次嵌套 badge/component。component 只允许构建配置的注册表；v1 注册 `SiteLink`，必需 href 和非空标签。IR 为 `componentRef`，`display:"inline"`，props 为 `{href}`，children 是标签。没有磁盘路径、包名导入或任意 props 透传。未知名称 E_COMPONENT_UNKNOWN，未知属性报错并降级为原始文本。叶块指令 `::name` 在 v1 不支持。

### 1.8 公式和图表

````markdown
行内公式 $E=mc^2$，价格写成 \$5。

$$
\hat y = \sum_j f_j(x_j)
$$

```mermaid
flowchart LR
  Manuscript --> SiteIR --> Components
```
````

启用 remark-math 的 singleDollarTextMath；行内分隔规则沿用该插件并以 fixtures 锁定。显示数学只接受独占行、数量恰为 2 的 `$$` 开/闭，额外严格校验闭合；未闭合是 E_MATH_UNCLOSED。代码中所有 `$` 原样保留。

`code.lang === "mermaid"` 转图表节点，大小写敏感，不带绑定；其他 lang 都是普通 code。数学保留 TeX，图表保留源码，不在编译器生成 SVG/HTML，也不引入 DOM 依赖。插件的 MDAST 内部 `data.hProperties` 等渲染提示不进入 SiteIR。

## 第二部分：编译器架构设计

### 2.1 三种方案比较与选择

| 方案 | 适配本任务的优势 | 本次不选的原因/确定取舍 |
| --- | --- | --- |
| A 自研 CommonMark | 全部词法与边界可控 | CommonMark 列表、引用、代码与转义维护面太大，个人站点无需承担完整兼容实现 |
| B markdown-it | 规则链成熟，适合现有 HTML 渲染器扩展 | 可以从 tokens 输出 JSON，但本项目需语义树、模板局部作用域和稳定公开 IR，需额外维护 token 到树的桥接 |
| **C unified/remark** | MDAST 保留块/行内层次及位置；能在 AST 上分阶段处理 | **选择 C**；接受若干 ESM 依赖，只为 binding 与严格指令写小型语法扩展 |

不把 remark 内部 AST 当公开格式；独立 SiteIR 让解析插件升级与前端换框架互不牵制。remark-directive 负责通用指令识别，不负责网站语义；remark-frontmatter 只识别头部节点，YAML 值解析另用 yaml 包。这与各插件官方职责一致。[remark-directive](https://github.com/remarkjs/remark-directive)、[remark-frontmatter](https://github.com/remarkjs/remark-frontmatter)。

### 2.2 编译阶段与输入边界

```text
UTF-8 source + fileId + build config
  → BOM/换行规范化与资源上限
  → micromark/MDAST 解析（frontmatter、GFM、directive、math、binding）
  → frontmatter 提取、YAML/JSON 值解析与字段校验
  → 从 MDAST.children 移除唯一文首 yaml 节点，保留其原始位置
  → 读取/校验 dataSources，构造只读求值环境
  → 结构与语义校验；data-list 模板在局部作用域内实例化
  → AST binding 求值、URL 校验、SiteIR 构造
  → ID/heading slug/脚注归一化；Schema 校验；diagnostics 排序
  → 稳定序列化 → 文件或对象（构建驱动决定是否发布）
```

不在解析前剥离头部或替换变量，因而正文位置天然包含 frontmatter 行数，不需要人工补行号。只有文首 frontmatter 被移除；正文里的 YAML 样式片段仍按 Markdown 处理。

块优先级由 micromark 的上下文与注册位置确定：文首 frontmatter 优先；已进入代码/数学块的内容不识别指令；在 flow 边界识别严格容器；其他交给 CommonMark。行内代码、转义先于 binding；binding 只在普通行内上下文构造内部节点。未知文本不能触发任意组件。

绑定 URL/标题和属性时也必须使用保留源码映射的专用字符串槽 tokenizer。不能直接扫描 Markdown 解码后的字符串，否则 `\{{...}}` 在 URL/标签中的转义含义会丢失。该 tokenizer 共享 binding 文法，但不会解析 Markdown。

在 AST 上绑定的代价是要实现内部 binding 节点与字符串槽处理器；收益是变量值不能注入标题、闭合符或代码，且 data-list 的 item 不会被全局替换提前消耗。替换前与替换后都保留原稿位置，不假造变量值对应的源码跨度。

### 2.3 SiteIR v1 Schema

以下 TypeScript 判别联合是 JSON 数据契约；所有字段可 JSON 序列化，禁止函数、undefined、Date、NaN 与 Infinity。实现阶段用 Zod 对同一结构生成 JSON Schema 2020-12，提交为 `schema/site-ir.schema.json`，构建与 renderer 合约测试均校验它；不能仅依赖 TS 编译检查外部 JSON。

```typescript
type Json = null | boolean | number | string | Json[] | {[key: string]: Json};
type Point = {line: number; column: number; offset: number};
type Position = {start: Point; end: Point}; // 1-based 行/列；0-based UTF-16 offset；end 排他
type Base = {id: string; position?: Position};
type Text = Base & {type: 'text'; value: string};
type Inline = Text
  | (Base & {type: 'emphasis' | 'strong' | 'delete'; children: Inline[]})
  | (Base & {type: 'inlineCode'; value: string})
  | (Base & {type: 'break'})
  | (Base & {type: 'link'; url: string; title?: string; children: Inline[]})
  | (Base & {type: 'image'; url: string; alt: string; title?: string})
  | (Base & {type: 'math'; display: false; tex: string; renderer: 'tex-v1'})
  | (Base & {type: 'badge'; variant: 'neutral'|'info'|'success'|'warning'; children: Inline[]})
  | (Base & {type: 'componentRef'; display: 'inline'; name: 'SiteLink';
      props: {href: string}; children: Inline[]})
  | (Base & {type: 'footnoteRef'; identifier: string});
type Cell = Inline[];
type Card = Base & {type: 'card'; title: Inline[]; href?: string; children: Block[]};
type Template = {syntax: 'site-markdown@1'; source: string};
type Block =
    (Base & {type: 'paragraph'; children: Inline[]})
  | (Base & {type: 'heading'; depth: 1|2|3|4|5|6; slug: string; children: Inline[]})
  | (Base & {type: 'thematicBreak'})
  | (Base & {type: 'blockquote'; children: Block[]})
  | (Base & {type: 'list'; ordered: boolean; start?: number; spread: boolean;
      items: (Base & {type: 'listItem'; checked: boolean|null; children: Block[]})[]})
  | (Base & {type: 'code'; lang: string|null; meta: string|null; value: string})
  | (Base & {type: 'table'; align: ('left'|'center'|'right'|null)[];
      header: Cell[]; rows: Cell[][]})
  | (Base & {type: 'callout'; variant: 'note'|'warning'|'tip';
      title: Inline[]; children: Block[]})
  | (Base & {type: 'details'; summary: Inline[]; open: boolean; children: Block[]})
  | Card
  | (Base & {type: 'grid'; columns: 1|2|3|4; gap: 'sm'|'md'|'lg'; children: Card[]})
  | (Base & {type: 'dataList'; source: string; keyField: string; itemTemplate: Template;
      items: {key: string|number; blocks: Block[]}[]})
  | (Base & {type: 'dataTable'; source: string;
      columns: {field: string; label: Inline[]; align: 'left'|'center'|'right'}[];
      rows: {cells: Cell[]}[]})
  | (Base & {type: 'math'; display: true; tex: string; renderer: 'tex-v1'})
  | (Base & {type: 'mermaid'; source: string; renderer: 'mermaid-v1'})
  | (Base & {type: 'literalBlock'; value: string; reason: string});
type Diagnostic = {
  severity: 'warning'|'error'; code: string; message: string;
  file: string; position?: Position;
  context?: {source?: string; itemKey?: string|number};
};
type Frontmatter = {
  title: string; description: string; layout: 'article'|'page'|'home';
  tags: string[]; lang: 'zh'|'en'; status: 'draft'|'published';
  date?: string; updatedAt?: string; summary?: string;
  kind?: string; category?: string; series?: string;
  revisionStatus?: string; revisionNote?: string; vars: {[key: string]: Json};
};
type SiteIR = {
  schemaVersion: '1.0.0'; documentId: string; valid: boolean;
  frontmatter: Frontmatter; blocks: Block[];
  footnotes: {identifier: string; blocks: Block[]}[];
  dependencies: {path: string; sha256: string}[];
  diagnostics: Diagnostic[];
};
```

补充不变量：

- 每种节点字段封闭，未知属性不穿透。position 可省略用于紧凑生产 JSON；诊断保留位置。生成节点 position 指向原模板，并用 diagnostic.context 标记失败的 itemKey。
- 有序列表才允许 start；表格所有行宽与 header/align 一致；dataTable 行宽与 columns 一致。
- `valid` 当且仅当没有 error；footnoteRef 必须对应唯一脚注定义，重复定义与未定义引用为 error。引用式链接解析到 link/image，未找到定义时按 CommonMark 保留文本。
- documentId 为 content 根内相对文件路径去 `.md`，如 `autumn/site-guide`；纯对象 API 必需显式传入 documentId。路径一律正斜杠，不泄露盘符。
- ID 由 `documentId + 语义树路径` 生成，例如 `autumn/guide:b0:c1`；数据展开路径加入 key 的类型和百分号编码。每篇内唯一，无随机数/时间戳；插入前文可改变后续 ID，**不保证跨编辑永久稳定**。
- 标题 slug 从求值后的可见文字得到：NFKC、转小写、空白变 `-`、剔除非字母/数字/连字符字符，空值用 section；按文档顺序消重 `标题`、`标题-2`。摘要、TOC 与搜索索引也从已编译语义节点派生。
- dependencies 只包含手稿与声明的数据文件，path 为构建根内相对路径，内容 SHA-256 用于失效；不包含构建时间或机器绝对路径。构建配置/编译器版本另加入缓存键。
- 语义变更升主版本；添加向后兼容可选字段升次版本；适配器拒绝不支持的主版本，不“尽力猜测”。

### 2.4 错误恢复与发布

编译对象 API 始终返回可检查的 IR 与 diagnostics；预期的作者错误不用异常中断遍历。文件无法读取等驱动错误映射成根级 diagnostic；内部程序错误抛异常并使 CLI 退出 2，不伪装成作者输入错误。

| 问题 | 预览恢复 | 正式构建 |
| --- | --- | --- |
| 缺失/非法文本绑定 | 保留原引用字面量 | 退出 1 |
| 未知指令、属性错误、数据错误 | 整个节点 literalBlock，保留原始 source slice | 退出 1 |
| 指令未闭合 | 从其 opening 到所属 Markdown 上下文末尾作为 literalBlock；之前节点保留；仍遍历可安全恢复的后续兄弟 | 退出 1 |
| 头部未闭合/非法 | 默认元数据，原始头部 literalBlock，能确定的正文继续；无关闭符时不猜正文 | 退出 1 |
| 不允许的 URL | 正文 link/image 降为可见字面文本；扩展块整体降级 | 退出 1 |
| HTML 字面显示 | warning + literal/text | 允许，退出 0 |

正式驱动先在 staging 中编译**全部页面**并收集全部诊断；任一 error 则不更新公开 manifest 与内容目录，保留上次成功产物，日志明确构建失败。有效预览另存 `.cache/md-preview/`，不能覆盖公开产物。诊断按相对 file、offset、code 排序以保证可重复。

URL 在变量求值后统一校验：link/card/SiteLink 接受 http/https/mailto、站内相对路径与 `#fragment`，image 只接受 http/https 或站内路径。拒绝 javascript/vbscript/data/file、协议相对 `//`、反斜杠和控制字符；检查解析结果而非仅检测前缀。配置 base URL 为站点 origin，不在编译器访问网络。

## 第三部分：给编码模型的实现规格

### 3.1 语言、依赖与模块

Node.js 24+ 与 TypeScript ESM。采用 unified、remark-parse、remark-frontmatter、remark-gfm、remark-directive、remark-math、yaml、zod；开发期 TypeScript、tsx 和 Vitest。首次安装后提交 pnpm-lock.yaml，CI 使用 frozen lockfile；本文不猜测或指定未经安装验证的依赖版本。

```text
packages/md-compiler/
  package.json                    # exports compile/compileFile；bin md-site
  src/index.ts                    # 公开 API
  src/parser.ts                   # 配置 processor，返回 MDAST 与词法元数据
  src/syntax/binding.ts           # micromark tokenizer + fromMarkdown 扩展
  src/syntax/strict-directive.ts  # directive fence/属性/显式关闭记录与约束
  src/frontmatter.ts              # 值解析、兼容与公开字段规范化
  src/data-loader.ts              # realpath 根约束、JSON 校验、依赖摘要
  src/variable-resolver.ts        # 只读路径、作用域与标量规则
  src/inline-handlers.ts          # Inline 映射、URL、badge/component
  src/block-handlers.ts           # 标准块分发、math、mermaid
  src/blocks/callout.ts
  src/blocks/details.ts
  src/blocks/layout.ts            # card/grid
  src/blocks/data.ts              # data-list/data-table/column
  src/ast-builder.ts              # 顺序构建 SiteIR、脚注、ID 与 slug
  src/schema.ts                  # Zod discriminatedUnion，导出 JSON Schema
  src/serializer.ts              # 键稳定化、两空格、LF、结尾换行
  src/diagnostics.ts             # 统一 code/severity/position
  src/cli.ts                     # 目录批量构建、staging 与 exit code
  schema/site-ir.schema.json
  test/fixtures/                 # .md + data/*.json + expected.json
  test/compiler.test.ts
  test/schema.test.ts
  test/security.test.ts
```

不建立通用插件加载平台；指令处理器是内部显式 registry。注册表缺项必须诊断，不把任意 MDAST 对象直接塞入 JSON。

```typescript
// API 契约，不是已经实现的函数。
type CompileOptions = {
  documentId: string;
  projectRoot: string;
  dataRoot: string;
  filePath: string;
  positions?: boolean;
};
declare function compile(source: string, options: CompileOptions): Promise<SiteIR>;
declare function compileFile(file: string, options: CompileOptions): Promise<SiteIR>;
```

### 3.2 Parser 与自定义 compiler 接口

下面是管道装配模式；`siteSyntax`、`bindAndLower`、`siteJsonCompiler` 是待实现的本项目插件，不是 npm 包。strict-directive 需要与所锁定版本的 directive 词法组合；不能同时注册两个互相抢占冒号的 tokenizer。

```typescript
const processor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter, ['yaml'])
  .use(remarkGfm)
  .use(remarkDirective)
  .use(remarkMath, {singleDollarTextMath: true})
  .use(siteSyntax)       // binding 及 strict directive 的组合/元数据
  .use(bindAndLower, options)
  .use(siteJsonCompiler);

function siteJsonCompiler() {
  this.compiler = (_tree, file) => stableSerialize(file.data.siteIR);
}
// compile API 可在 run 后直接返回 file.data.siteIR；CLI 用 process 取得 JSON 文本。
```

官方 unified 的 parser/transformer/compiler 分工允许最后一步输出自定格式，而不是必须生成 HTML。[unified](https://github.com/unifiedjs/unified)。

严格 directive 的解析伪代码：

```text
on flow-line(context, tokens):
  if context is code or math: delegate unchanged
  if directive-looking line is escaped: delegate as text
  if line has open marker:
    require flow boundary; parse name/label/ordered raw attributes
    reject duplicate keys before constructing attribute object
    require N >= 3 and (stack empty or N < stack.top.N)
    push {N, contextId, start, explicitClose:false}
  else if line has bare colon fence:
    if stack empty: diagnostic E_DIRECTIVE_ORPHAN
    else require same context and N == stack.top.N
    mark explicitClose; close top node
on container-context-end or EOF:
  for each remaining opening in that context:
    diagnostic E_DIRECTIVE_UNCLOSED
    preserve opening..contextEnd source for literalBlock recovery
```

这是词法事件逻辑，不是独立逐行预处理器。实现时必须在同一次 Markdown tokenizer 中处理代码和列表/引用上下文。显式闭合和重复属性的 golden tests 先于语义 handlers 完成。

### 3.3 关键块一：callout 的完整定义与转换

语法：`fence (note|warning|tip) [可选行内标题] EOL blocks close`，不接受属性；可嵌套，遵守冒号数量递减。无标题输出空数组。

```text
compileCallout(node, env):
  require node.explicitClose and no node.attributes
  require node.name in {note,warning,tip}
  return {
    type: 'callout', variant: node.name,
    title: compileInline(node.label or [], env),
    children: compileBlocks(node.body, env),
    ...baseFor(node)
  }
```

```json
{
  "id": "demo:b0",
  "type": "callout",
  "variant": "note",
  "title": [{"id":"demo:b0:t0","type":"text","value":"阅读前"}],
  "children": [{"id":"demo:b0:b0","type":"paragraph","children":[{"id":"demo:b0:b0:i0","type":"text","value":"请先准备数据。"}]}]
}
```

### 3.4 关键块二：details 的完整定义与转换

语法：`fence details [必需行内标题] {open="true|false"}? EOL blocks close`。只允许 open 属性，默认 false，不接受空标题。

```text
compileDetails(node, env):
  assertAllowedAttributes(node, ['open'])
  summary = compileInline(node.label, env)
  require visibleText(summary).trim() != ''
  open = parseStrictBoolean(resolveAttribute(node, 'open', env) ?? 'false')
  return {type:'details', summary, open,
          children:compileBlocks(node.body,env), ...baseFor(node)}
```

```json
{
  "id":"demo:b1","type":"details","open":false,
  "summary":[{"id":"demo:b1:t0","type":"text","value":"实现细节"}],
  "children":[{"id":"demo:b1:b0","type":"paragraph","children":[{"id":"demo:b1:b0:i0","type":"text","value":"构建时完成绑定。"}]}]
}
```

### 3.5 关键块三：data-list 的完整定义与转换

语法：`fence data-list {source="data.path" key="record.path"} EOL templateBlocks close`；无标签，两个属性均必需且静态。数组元素必须是 JSON 对象，模板不得含数据循环指令。

```text
compileDataList(node, env):
  require exactly source,key attributes and no label
  records = resolveStaticDataPath(node.attributes.source, env)
  require array of objects and length <= 1000
  require nonempty template and no nested data-list/data-table
  validate every key value and uniqueness before expanding
  template = {syntax:'site-markdown@1', source:originalBodySlice(node)}
  items = []
  for each (record, zeroIndex) in records:
    local = env with immutable item=record, index=zeroIndex+1
    blocks = compileBlocks(deepClone(node.body), local, idScope=typedKey(record))
    items.push({key:readOwnPath(record,key), blocks})
  if any expansion error: recover entire original data-list as literalBlock
  return {type:'dataList',source,keyField:key,itemTemplate:template,items,...baseFor(node)}
```

```json
{
  "id":"demo:b2","type":"dataList","source":"data.projects","keyField":"id",
  "itemTemplate":{"syntax":"site-markdown@1","source":"{{item.name}}\n"},
  "items":[{"key":"md-bridge","blocks":[{"id":"demo:b2:k-string-md-bridge:b0","type":"paragraph","children":[{"id":"demo:b2:k-string-md-bridge:b0:i0","type":"text","value":"MD Bridge"}]}]}]
}
```

### 3.6 关键块四：data-table 的完整定义与转换

语法：`fence data-table {source="data.path"} EOL column+ close`；column 语法为 `fence column [列标签] {field="record.path" align="left|center|right"?} EOL close`。只允许直属 column，column 不能独立放在正文。

```text
compileDataTable(node, env):
  records = requireObjectArray(resolveStaticDataPath(source, env))
  require 1..32 direct column nodes and no other body nodes
  columns = each column -> validate field/align, empty body, compile label
  rows = each record -> {
    cells: each column -> [text(scalarToText(readOwnPath(record,column.field)))]
  }
  if any error: recover entire original data-table as literalBlock
  return {type:'dataTable',source,columns,rows,...baseFor(node)}
```

```json
{
  "id":"demo:b3","type":"dataTable","source":"data.projects",
  "columns":[{"field":"name","label":[{"id":"demo:b3:c0:l0","type":"text","value":"名称"}],"align":"left"}],
  "rows":[{"cells":[[{"id":"demo:b3:r0:c0:i0","type":"text","value":"MD Bridge"}]]}]
}
```

### 3.7 数据绑定完整链路与核心求值器

1. YAML/JSON 解析与 schema 校验，得到公开 metadata、vars、私有 dataSources 声明。
2. data-loader 校验根边界，读 JSON 并创建不含原型键的只读 data 映射，记录文件哈希。
3. parser 已将 `{{vars.author}}` 记为 `{type:'binding',path:['vars','author'],raw,position}` 内部节点，尚未求值。
4. 全局环境只含 page/vars/data；进入 data-list 时，复制作用域并加 item/index。
5. 所有 handler 明确接收 env；data-list.body 不走全局普通 visitor，防止 item 被提前报未定义。
6. binding 节点变为 text 或属性 JSON 值；失败调用 diagnostics，并按文本或整块策略恢复。
7. 链接、组件 props 等再按目标字段 schema 校验；公开 IR 不出现 binding 节点。

```typescript
// 求值核心参考；调用者先按契约将表达式词法解析为 segments。
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
function readPath(root: unknown, segments: string[]): unknown {
  let value = root;
  for (const segment of segments) {
    if (forbidden.has(segment)) throw new Error('E_BINDING_PATH');
    if (Array.isArray(value)) {
      if (!/^(0|[1-9][0-9]*)$/.test(segment)) throw new Error('E_BINDING_PATH');
      const n = Number(segment);
      if (!Number.isSafeInteger(n) || n >= value.length) throw new Error('E_BINDING_MISSING');
      value = value[n];
    } else {
      if (value === null || typeof value !== 'object' ||
          !Object.hasOwn(value, segment)) throw new Error('E_BINDING_MISSING');
      value = (value as Record<string, unknown>)[segment];
    }
  }
  return value;
}
function scalarText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  throw new Error('E_BINDING_VALUE');
}
```

这里的 Error 只是参考函数的内部信号，handler 必须捕获并加原稿位置后转为 Diagnostic；不能让作者的一个缺失字段直接中断整个目录的诊断收集。

### 3.8 数学/图表代码路径与接手契约

```text
inline-handlers:
  inlineMath(value) -> {type:'math',display:false,tex:value,renderer:'tex-v1'}
block-handlers:
  math(value) -> {type:'math',display:true,tex:value,renderer:'tex-v1'}
  code(lang='mermaid',value) -> {type:'mermaid',source:value,renderer:'mermaid-v1'}
  code(other,value) -> {type:'code',lang,meta,value}
```

上述节点均添加 Base。编译器验证边界与大小，不承诺 TeX/Mermaid 本身语法正确；前端组件必须捕获渲染错误，显示可复制原文与错误提示。renderers 由站点打包，浏览器不访问 CDN。纯静态站也可在构建适配层使用同样组件生成 HTML/SVG，编译器本身仍只输出 JSON；该优化不是 v1 的实现前提。

tex-v1 约定禁用受信任 HTML/URL 宏（例如 KaTeX trust=false），使用 display 决定块/行内样式；mermaid-v1 约定禁止手稿内 init/config 指令覆盖配置、禁用 HTML 标签与点击回调、采用严格安全配置。若底层版本行为不同，由适配器版本与测试明确，不直接将 source 插进 innerHTML。

### 3.9 可执行实现清单与验收命令

以下是实施顺序；本轮仅交付规格，未勾选的项尚未执行。每一阶段都由 fixture 断言进入下一阶段的条件。

1. **包与 Schema**：创建模块目录、ESM exports、tsconfig；实现 schema.ts 与 serializer；以空手稿 fixture 锁定默认 JSON，验证 schemaVersion/valid。
2. **基础解析**：接入 remark-parse/frontmatter/GFM/math；完成标准节点、引用式链接、脚注映射；非法/未闭合头部 fixture 验证保留原稿位置。
3. **严格语法**：实现 binding 和 strict-directive 词法组合；先覆盖转义、代码隔离、重复属性、冒号嵌套、EOF/上下文隐式关闭，再接业务 handler。
4. **求值**：实现 data-loader/readPath 与 URL 槽；先做路径逃逸和原型键 fixture，再做 vars/data 成功/失败；确认值不重新解析。
5. **扩展块**：逐一实现 callout/details/card/grid/data-list/data-table/badge/SiteLink；每个 handler 都有合法与错误 fixture，数据块验证全成或全降级。
6. **对象 API 与 CLI**：实现目录遍历、依赖哈希、诊断排序、staging 与发布；非法页面不会更新上次成功 manifest，退出码按 2.4 执行。
7. **独立前端适配示例**：创建 React 节点 dispatcher 与 renderer 合约测试；验证 IR 不需要浏览器重新执行模板或请求 JSON 数据源。
8. **接入旧站**：按 4.4 分步迁移元数据、读取链路和阅读页；保留已发布样稿的路由、搜索、脚注、TOC 与后台编辑信息。

预定包脚本：build=`tsc -p tsconfig.json`；test=`vitest run`；schema:check=从 schema.ts 生成 Schema 后与提交文件比较；CLI bin=`dist/cli.js`。以下命令在**实现并安装依赖后**应可运行：

```powershell
pnpm --dir packages/md-compiler install
pnpm --dir packages/md-compiler run build
pnpm --dir packages/md-compiler run test
pnpm --dir packages/md-compiler run schema:check
node packages/md-compiler/dist/cli.js --content content --data-root . --out .generated/content
```

CLI 的 content/data-root/out 均相对调用 cwd；--out 不允许指向源码/content/dataRoot 根或其父目录。构建只替换自己管理的输出子目录和 manifest；不使用不受约束的递归删除。

## 第四部分：与网站渲染层的对接契约

### 4.1 构建产物

```text
content/autumn/guide.md
data/projects.json
    ↓ md-site（本地构建）
.generated/content/autumn/guide.json
.generated/content/manifest.json
    ↓ 任意站点构建器/适配器
React / Vue / Svelte / 静态 HTML
```

manifest 包含 schemaVersion 以及 pages 数组，每项为 `{documentId, irPath, title, description, date?, tags, layout, lang, status}`。只包含 valid=true 且 status=published 的页面。IR 可通过 JSON import、静态资源读取或静态生成器读文件消费；目录遍历与 fs API 不进入浏览器。所有页面身份来自 content 相对路径，不从可变 title 推导。

生产静态资源目录仅复制 manifest 所引用的 IR；draft 与预览诊断 JSON 不进入公开目录。若需阅读草稿，在本地预览进程显式读取独立缓存。

### 4.2 组件形状

| IR type | 组件输入与职责 |
| --- | --- |
| callout | Callout({variant,title,children})；children 已递归映射；决定图标、颜色和语义区块 |
| details | Details({summary,open,children})；语义使用 details/summary |
| card | Card({title,href?,children})；标题链接与正文分离 |
| grid | Grid({columns,gap,children})；响应式布局 |
| dataList | DataList({source,keyField,itemTemplate,items})；仅 items 是渲染输入；其余供调试与溯源，不执行 |
| dataTable | DataTable({source,columns,rows})；输出有列标题和对齐的表格 |
| badge | Badge({variant,children})；文字标签，不拼接 HTML |
| componentRef | ComponentRegistry[name]({props,children})；只允许已声明的 SiteLink |
| math | MathView({tex,display,renderer})；本地 TeX renderer，失败显示原文 |
| mermaid | MermaidView({source,renderer})；本地图表 renderer，失败显示原文 |
| literalBlock | LiteralBlock({value,reason})；预览字面文本，必须转义 |

其余标准节点直接映射 p/h1..h6/blockquote/ol/ul/pre/code/table 等。footnotes 单独渲染为页尾列表，footnoteRef 生成带回跳的链接。前端不识别手稿语法，不访问 YAML，不再次做 `{{...}}` 替换。

### 4.3 React 映射模式

```tsx
// 模式片段：renderStandardBlock/renderInline 也须穷尽各自的判别联合。
function Blocks({nodes}: {nodes: Block[]}) {
  return <>{nodes.map(node => <BlockView key={node.id} node={node}/>)}</>;
}
function BlockView({node}: {node: Block}) {
  switch (node.type) {
    case 'callout':
      return <Callout variant={node.variant} title={renderInline(node.title)}>
        <Blocks nodes={node.children}/>
      </Callout>;
    case 'dataList':
      return <ul>{node.items.map(item =>
        <li key={`${typeof item.key}:${item.key}`}><Blocks nodes={item.blocks}/></li>
      )}</ul>;
    case 'math': return <MathView tex={node.tex} display={node.display} renderer={node.renderer}/>;
    case 'mermaid': return <MermaidView source={node.source} renderer={node.renderer}/>;
    case 'literalBlock': return <pre>{node.value}</pre>;
    default: return renderStandardBlock(node);
  }
}
```

实际 DataList 可抽成组件并传完整节点；这里展示的是其“只迭代已编译 items”的实现。未知 type 或不支持的 schemaVersion 显示明确错误并停止该页渲染，不静默消失。Vue 使用组件表与递归组件；Svelte 使用类型分支，消费同一个 IR。纯静态输出由 AST visitor 递归生成转义 HTML，逻辑一致。

### 4.4 当前原型的迁移方案

1. 将 md-compiler 作为独立包与 CLI 放入最终选定的项目根；本轮不复制或修改原型。给现有八份双语样稿建立旧输入 fixtures，确认 JSON frontmatter 和脚注保留。
2. 新增 build:content，在 Vite build 前执行；React 只消费 SiteIR。替换 Pages.jsx 中 Marked/HTML 字符串注入的正文链路，不让新旧解析器同时解释同一篇正文。
3. server/index.mjs 的 listContent 不再独立正则+JSON.parse 解释格式；列表读取 manifest，文章读取已编译 IR。留言、会员等业务接口可以继续运行，它们不参与编译。
4. 后台编辑仍保存原始 Markdown；保存草稿不自动公开，发布动作必须显式触发本地构建驱动。编译成功后更新公开产物，失败把诊断返回后台。构建驱动是本地工具，不要求在生产服务内安装或运行编译器。
5. 迁移完成前新 YAML 页面不能交给旧 listContent，否则会被当前 JSON.parse 链路忽略。旧后台需要能读取/保留 vars/dataSources 及受支持元数据；避免编辑后丢失新字段。
6. TOC、搜索、RSS 摘要改从 SiteIR/manifest 派生；以语义等价验证旧文，不要求新旧 HTML 字节完全一致。确认无调用者后再移除 Marked 相关依赖；KaTeX 等可留在适配层。

## 第五部分：测试策略

### 5.1 必须通过的用例

| # | 输入/场景 | 预期断言 |
| --- | --- | --- |
| 1 | 合法 YAML、tags、真实日期、vars | 默认值补全，公开字段正确，dataSources 不输出 |
| 2 | 旧 JSON frontmatter | 与等价 YAML 产物语义相同，summary 兼容 |
| 3 | 无头部/空手稿 | frontmatter 默认值、blocks=[]、valid=true、diagnostics=[] |
| 4 | 重复 YAML/JSON 键、别名、非法类型/日期 | 精确 code/position，valid=false，保留原稿 |
| 5 | page/vars/data 的标量绑定 | 正确文本；0/false 不被当缺失 |
| 6 | 缺失路径、null、对象用于文本 | 原 binding 保留，error；不输出空串/对象字符串 |
| 7 | 值为 `**x**` 或 `{{vars.x}}` | 只输出 text，不生成 strong 或第二轮绑定 |
| 8 | `\{{...}}`、行内代码、代码块、math、Mermaid | 转义保持；禁用区域无绑定求值 |
| 9 | note 正常闭合 | callout.variant/title/children 与 source position 正确 |
| 10 | `::::details` 内 `:::note` | 合法嵌套；外层不能被内层 close 提前关闭 |
| 11 | 未闭合容器/不同长度 close/孤立 close | 明确诊断，literal 恢复；strict 构建失败 |
| 12 | 代码内 `:::`、列表和引用内指令 | 不误闭合；位置和上下文准确 |
| 13 | 未知容器/未知行内组件/重复属性 | 不执行后代，原文完整，正确错误码 |
| 14 | grid 内 card 与非法 paragraph | 前者通过，后者整体降级 |
| 15 | data-list 正常、空数组、局部 index | 保留 source/template；items 已展开；index 从 1 开始 |
| 16 | data-list 重复 key、缺字段、非数组 | 全块降级，没有半份 items；含 itemKey 的诊断 |
| 17 | data-table 列定义与缺字段 | 列标题/顺序/单元格正确，失败全块降级 |
| 18 | `$x$`、闭合 `$$`、未闭合显示数学 | inline/block math 占位准确；未闭合报错 |
| 19 | mermaid 与其他代码块 | 只按精确 lang 分流；source 无修改 |
| 20 | binding 后 javascript URL、原始 HTML | URL 错误；HTML 字面显示且有 warning |
| 21 | `../`、绝对路径、junction、原型链字段 | 根边界与自有属性约束有效；不读根外文件 |
| 22 | 脚注、任务列表、引用式链接、GFM 表格 | 全部映射，无 MDAST 节点意外丢失 |
| 23 | 超大文件/过深嵌套/1001 条数据 | 有限资源下明确失败，不堆栈溢出 |
| 24 | 一次构建一篇成功一篇失败 | 收集全部诊断；退出 1；上次公开产物完整保留 |
| 25 | CRLF/LF、BOM 与无 BOM | canonical 产物相同；position 定义一致 |
| 26 | 同一输入连续构建/不同根绝对路径 | JSON 完全一致；无时间戳或机器路径 |

### 5.2 Snapshot 与独立断言

每个 fixture 提交 `.md`、声明的数据 JSON 与 `expected.json`。snapshot 比较完整 SiteIR，不能只断言某个节点包含 type。保留 diagnostics 的 code/severity/位置，也保留模板 source、items、脚注与依赖摘要；所有路径先由编译器产生相对路径，不通过快照清洗掩盖路径泄漏。

```typescript
// 测试模式示例，compile 实现后执行。
const ir = await compile(source, fixtureOptions);
expect(siteIRSchema.safeParse(ir).success).toBe(true);
expect(stableSerialize(ir)).toMatchFileSnapshot('./expected.json');
expect(ir.valid).toBe(!ir.diagnostics.some(d => d.severity === 'error'));
```

ID 与位置采用确定性生成，不在测试里随机删除字段。新依赖版本若改变 AST，review 快照差异，确认公开语义再有意更新；不在 CI 自动接受 snapshot。除快照外独立断言关键不变量（data-list 不含 binding、URL 安全、表宽、节点唯一 ID、错误不发布），避免把错误实现照录为“正确输出”。

渲染器合约测试直接喂固定 IR，不重新编译手稿；至少验证 callout.variant、details.open、dataList.items、math.display、未知主版本、错误 renderer fallback 与文本转义。这样编译器和组件可以各自升级并定位责任边界。

## 参考与证据边界

本文语法约束、SiteIR 和恢复策略是为该个站制定的设计，不声称来自 CommonMark 标准。插件的职责与扩展方式参考官方项目：[remark-directive](https://github.com/remarkjs/remark-directive)、[mdast-util-directive](https://github.com/syntax-tree/mdast-util-directive)、[remark-frontmatter](https://github.com/remarkjs/remark-frontmatter)、[remark-math](https://github.com/remarkjs/remark-math)、[unified](https://github.com/unifiedjs/unified)。其中 strict-directive、binding tokenizer、Schema、CLI 与渲染适配层均为待实现工作，不能因本设计包含伪代码就当作已运行或已通过测试。
