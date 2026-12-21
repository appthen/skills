# AppThen 扩展开发规范

这是 AppThen Workbench 外部扩展的详细规范。Agent 开发任务优先加载 `skills/appthen-extension/SKILL.md`，再按需查阅本文档；扩展开发应使用离线扩展工作区和稳定扩展契约 v1，不再使用旧的宿主内部插件流程。

**不知道先看哪篇**：从 [INDEX.md](INDEX.md)（场景路由表）进。接自有后端（换票 / 多身份）见 [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md)。

宿主或扩展变更后的回归验收，以 [SKILL.md](../SKILL.md) 的 **Completion Checklist** 加本文 §10 的五道门为准（发布 / 安装 / 挂载是三个独立动作）。宿主侧完整回归由平台方执行；扩展方按本技能给出的清单完成自己的验收。

## 1. 快速开始

如果已经拿到工作区：

```bash
cd extension-workspace
pnpm install
pnpm doctor
pnpm dev
```

如果使用已发布的 CLI（无需先克隆任何仓库）：

```bash
pnpm dlx @appthen/vibe-workspace init extension-workspace --template full
cd extension-workspace
pnpm install
pnpm dev
```

- `--template full` 生成 5 个示例扩展（侧边栏 / 多视图 / 前端工具 / Workbench Kit / remote-html 沙箱），`--template basic` 只生成空骨架。**新团队建议先 `full` 跑通再删样例**。
- 包内只有一个可执行入口，名为 `appthen-extension`。`pnpm dlx @appthen/vibe-workspace <子命令>` 会直接调用它；工作区安装依赖后本地等价于 `pnpm exec appthen-extension <子命令>`（`package.json` 的 scripts 已封装常用命令）。
- 自检：`pnpm dlx @appthen/vibe-workspace --help` 应打印完整命令面（与 §3 一致）。

`pnpm install` 是首次准备依赖的步骤。依赖缓存准备好后，`dev`、`validate`、`test`、`build` 和 `pack` 不依赖 marketplace，可以离线完成。

如果同时修改 `@appthen/vibe-workspace` 本身，不要为了本地调试发布 npm。可以在 SDK 仓库运行 `pnpm run build:lib -- --watch`，然后从扩展工作区运行：

```bash
pnpm dev -- --package-root /path/to/vibe-workspace
```

`--package-root` 会让本地 Workbench、扩展构建、打包和模板运行时使用指定目录的 `dist`。例如：

```bash
pnpm dev -- --package-root /path/to/vibe-workspace
pnpm build -- --package-root /path/to/vibe-workspace
pnpm pack -- --package-root /path/to/vibe-workspace
```

只有要交付给其他开发者时才发布 npm。
调试 SDK 改动时必须先在该目录运行 `pnpm run build:lib`，再重启扩展 Workbench；如果默认端口被占用，要打开命令输出的实际端口，不要继续使用旧的 `5177` 页面。

SDK 的 `dist` 同时包含运行时代码和 `dist/vibe-workspace.css`。两者必须来自同一次构建；如果只更新了 JS 而继续使用旧 CSS，抽屉的响应式定位类可能缺失，表现为桌面抽屉残留在底部或右下角。`pnpm pack` 和 `pnpm publish` 会自动执行 `pnpm run build:lib`。

## 2. 工作区结构

```text
extension-workspace/
├── AGENTS.md
├── README.md
├── package.json                      # 7 个标准脚本，见 §3
├── appthen-extension-workspace.json  # 工作区配置，见下表
├── extensions/
│   └── acme.example/
│       ├── manifest.json
│       └── src/index.tsx
├── themes/
│   └── acme-sales.json               # 本地主题定义（离线开发用）
└── .appthen/                         # 构建产物与本地调试产物（不要提交）
    ├── build/
    ├── packages/                     # pack 产出的 .appthen-extension.json
    └── dev-workbench/                # dev 生成的本地 Workbench 宿主工程
```

一个工作区可以同时开发多个扩展。每个 `extensions/*/manifest.json` 都是一个独立扩展入口；`dev` 会扫描**整个目录**，所以「新增一个扩展」只需要新建目录，不用改配置（除非你想限制加载哪些）。

### `appthen-extension-workspace.json` 全字段

`init --template full` 生成的文件原样如下（可据此对照自己工作区缺了什么）：

```json
{
  "extensionsDir": "extensions",
  "themeCatalog": [],
  "devWorkbench": {
    "tenantId": "local-tenant",
    "workbenchId": "local-extension-dev",
    "name": "Local Extension Dev",
    "theme": "acme.sales",
    "enabledExtensionIds": [
      "acme.workbench-kit",
      "acme.sidebar-basic",
      "acme.remote-html-sandbox",
      "acme.frontend-tool-basic",
      "acme.multi-view-basic"
    ]
  },
  "actor": {
    "subjectId": "local-subject",
    "subjectClassId": "developer",
    "userId": "local-user",
    "role": "admin"
  }
}
```

| 键 | 作用 | 缺省行为 | 什么时候必须改 |
|---|---|---|---|
| `extensionsDir` | 扩展源码目录（相对工作区根） | `extensions` | 想用 `packages/` 等别的目录名，或工作区里放了别的子工程 |
| `themeCatalog` | 本地主题定义数组（也可直接用 `themes/*.json`） | `[]`，只加载 `themes/` 目录 | 主题不从文件加载、要内联进配置时 |
| `devWorkbench.tenantId` / `workbenchId` / `name` | 本地 Workbench 的租户与工作台标识 | `local-tenant` / `local-extension-dev` | 要把扩展挂到真实租户的调试上下文时 |
| `devWorkbench.theme` | 默认主题 id | `acme.sales` | 换默认外观、验证主题联动 |
| `devWorkbench.enabledExtensionIds` | 只加载这些扩展 id | 空数组 = 加载 `extensions/` 下全部 | 示例太多、想只跑自己那一个 |
| `actor.subjectId` / `subjectClassId` / `userId` / `role` | 离线 Workbench 的**假 actor**（`ctx.auth.getActor()` 返回它） | 见上例 | 扩展按主体类型/角色分支时，要造出对应身份 |

`actor` 是离线环境专用的：它让扩展在**不登录真实平台**的情况下拿到可预测的 actor。切换到真实 Workbench 后，`ctx.auth.getActor()` 返回的是真实主体，不要在扩展里写死「`actor.role === 'admin'` 就显示管理面板」——真实主体的 role 取值不由你控制（见 [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md) §8）。

> 主题属于 Workbench 配置，**不属于扩展激活副作用**。扩展只消费主题 token（`var(--workbench-*)` 等），不要在代码里切换主题。

## 3. 标准命令

工作区 `package.json` 只封装 7 个**日常**脚本：

```bash
pnpm doctor       # 检查依赖、配置、扩展和标准脚本
pnpm dev          # 启动完全离线的本地 Workbench
pnpm validate     # 校验所有 Manifest 和扩展 ID
pnpm test         # 本地 smoke test：校验、构建、打包、入口和完整性
pnpm build        # 构建 UMD 运行时产物
pnpm pack         # 生成 .appthen-extension.json 包
pnpm run publish  # 发布（参数见 §10）。⚠️ 必须带 run：`pnpm publish` 是 pnpm 自己的发包命令
```

可以通过扩展 ID 只操作一个扩展：

```bash
pnpm test -- acme.example
pnpm build -- acme.example
pnpm pack -- acme.example
```

### 完整命令面（CLI 全量，含未封装进 scripts 的）

`appthen-extension`（= `pnpm dlx @appthen/vibe-workspace`，见 §1）：

| 命令 | 关键参数 | 用途 | 工作区有脚本？ |
|---|---|---|---|
| `init [dir]` | `--id <app.id>`、`--template basic\|full` | 生成新工作区 | ✗（一次性） |
| `doctor` | `--json` | 依赖 / 配置 / 扩展 / 脚本自检 | ✅ `pnpm doctor` |
| `dev` | `--port 5177`、`--no-watch`、`--package-root <dir>` | 离线 Workbench + HMR | ✅ `pnpm dev` |
| `validate` | — | 校验全部 manifest 与扩展 ID 唯一性 | ✅ `pnpm validate` |
| `test [extensionId]` | — | 校验 → 构建 → 打包 → 入口与完整性 smoke | ✅ `pnpm test` |
| `build [extensionId]` | `--package-root <dir>` | 构建 UMD 产物（含 `cssFiles`） | ✅ `pnpm build` |
| `serve [extensionId]` | `--port 5178`、`--no-watch` | 以 HTTP 提供构建产物，**给在线工作台的「本地调试」覆盖用** | ✗（调试期手动跑） |
| `pack [extensionId]` | `--out .appthen/packages` | 生成 `.appthen-extension.json` 包 | ✅ `pnpm pack` |
| `publish [extensionId]` | `--server --tenant [--install-tenant] [--tag] [--token] [--skip-build]` | 发布到**某个租户** | ✅ `pnpm run publish` |
| `install <package-file>` | `--server --tenant [--workbench] [--token]` | 把**离线包文件**直接装进租户扩展池 | ✗ |
| `assembly list` / `add <appId>` / `set <appId> --enabled` / `remove <appId>` | `--server [--token]`、`--note` | 维护**官方装配清单**（平台管理员） | ✗ |

这几条容易误解，先记住边界：

- **`serve` ≠ `dev`**：`dev` 起一个完整的离线 Workbench；`serve` 只吐构建产物，用来把**线上工作台**指向你的本机（扩展中心「本地调试」）。两者都会打印实际端口（端口被占用时自动顺延），**务必用打印出来的那个**。
- **`publish` 默认只上传**，不安装、不挂载（见 §10 五道门）。
- **`install <package-file>` 是离线包安装**：不经过市场、不给别的租户看，适合外包交付或内网批量分发。
- **`assembly` 维护的是平台默认集**：进装配清单后所有租户默认可见，直到该租户接管自己的安装记录。慎用。

## 4. Manifest v1

```json
{
  "id": "acme.example",
  "name": "Example Extension",
  "version": "0.1.0",
  "manifestVersion": 1,
  "apiVersion": "1",
  "main": "./src/index.tsx",
  "sourceType": "umd",
  "icon": "data:image/svg+xml,%3Csvg ...%3E%3C/svg%3E",
  "runtime": {
    "sidebarViewId": "sidebar.acme.example"
  },
  "mcp": {
    "enabled": true,
    "uiResources": [],
    "frontendTools": []
  }
}
```

`mcp` 块用于 MCP Apps / 前端工具；**agent 能力面（连接器、领域资源、消息卡片、领域技能、权限说明）统一走 `capabilities` 块**——声明后由平台自动聚合注入数字成员，无需手写提示词。字段、样例与端到端验收见 [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md)。

稳定字段：

- `id`：全局稳定扩展 ID，建议使用反向域名格式。
- `version`：用于发布和安装版本识别。
- `main`：源码开发时指向入口；`build` 后会自动改成 bundle 入口。
- `manifestVersion` / `apiVersion`：当前都必须分别是 `1` 和 `"1"`。
- `sourceType`：当前稳定运行时使用 `umd`。
- `runtime.sidebarViewId`：声明扩展侧边栏视图；它同时也是活动栏入口的唯一来源——未声明该字段的扩展不会出现在活动栏，`installed` 只表示挂载、不产生入口。
- `runtime.autoActivate`：只用于必须在 Workbench 启动时注册的扩展能力，普通扩展不要开启；纯能力型扩展（无模块首页，见 §5「能力型扩展」）必须开启它，否则挂载后没有任何激活触发点，能力不会生效。
- `accessPolicy`：声明扩展自身的访问策略，会与租户和工作台策略合并。
- `icon`：侧边栏和移动端导航图标。v1 使用小型 `data:image/svg+xml` 或 HTTPS 图片 URL；暂不支持从扩展包引用相对路径静态资源。

图标建议使用不超过 32x32 的单色或双色 SVG data URL。需要多文件图片、字体或本地资源目录时，先上传到可信 CDN，再把 HTTPS URL 写入 Manifest；这样不会引入未定义的资源打包和 CDN 路径问题。

## 5.1 工作台主题

主题属于 Workbench 配置，不属于扩展激活副作用。离线工作区可以在 `themes/*.json` 定义主题，并在 `appthen-extension-workspace.json` 指定默认主题：

```json
{
  "devWorkbench": {
    "theme": "acme.sales"
  }
}
```

`pnpm dev` 会自动加载 `themes/` 下的 JSON。主题可通过 `extends` 继承 `vercel`、`dracula` 等内置主题；设置菜单中的主题替换会写入浏览器 localStorage，刷新后仍会保留。修改主题文件后重启 `pnpm dev` 以重新载入。

## 5. 编写扩展

入口使用 `activate(ctx)`，并返回清理函数：

```tsx
import type { PluginContext } from '@appthen/vibe-workspace/plugins/base';

function Sidebar() {
  return <div>Extension sidebar</div>;
}

export function activate(ctx: PluginContext) {
  return ctx.capabilities.registerSidebarView({
    id: 'sidebar.acme.example',
    title: 'Example Extension',
    component: Sidebar,
  });
}
```

实际扩展通常会同时注册侧边栏和编辑器页签：

```tsx
ctx.capabilities.registerEditorView({
  id: 'editor.acme.example.members',
  routeKey: 'members',
  title: 'Members',
  component: MembersView,
});

ctx.views.openEditor({
  viewId: 'editor.acme.example.members',
  title: 'Members',
  key: 'members',
  props: { filter: 'active' },
});
```

### 能力型扩展（无模块首页）

有些扩展不提供业务首页，只向 Workbench 注册能力：画布节点类型、编辑器 provider、菜单贡献等（例如思维导图节点、流程画布节点）。这类扩展的形态是：

- manifest 不声明 `runtime.sidebarViewId`，因此不出现在活动栏、不占用入口，挂载后静默提供能力；
- 必须声明 `runtime.autoActivate: true`，否则没有可点击的入口，能力永远不会被激活；
- `activate` 里只注册能力，不注册侧边栏视图。

```json
{
  "id": "acme.canvas-nodes",
  "name": "Acme Canvas Nodes",
  "version": "0.1.0",
  "manifestVersion": 1,
  "apiVersion": "1",
  "main": "./src/index.tsx",
  "sourceType": "umd",
  "runtime": { "autoActivate": true }
}
```

有完整业务面的扩展不要用这个模式：模块主面板应注册为侧边栏视图（模块首页），否则用户没有任何途径进入模块。

### 扩展 Badge（侧边栏入口与页签提示）

扩展可以给自己的侧边栏入口按钮和编辑器页签设置 badge（数字、短文本或圆点提示）。badge 只能挂在扩展自己注册的视图上，跨视图写入会被静默忽略：

```tsx
import type { ExtensionBadge } from '@appthen/vibe-workspace/plugins/base';

// 侧边栏入口（Activity Bar 按钮）显示未读数
ctx.capabilities.setSidebarBadge({
  viewId: 'sidebar.acme.example',
  badge: { count: 5 },
});

// 编辑器页签显示圆点/文本提示；key 必须与 openEditor 时传的 key 一致
// （宿主会对 key 做统一规范化：字母数字与 :_- 以外的字符替换为 _，
//   因此 key 建议只使用字母数字、冒号、下划线、连字符）
ctx.capabilities.setEditorTabBadge({
  viewId: 'editor.acme.example.members',
  key: 'members',
  badge: { dot: true, tone: 'warning' },
});

// 清除：badge 传 null，或调用返回的 dispose
ctx.capabilities.setSidebarBadge({ viewId: 'sidebar.acme.example', badge: null });
```

`ExtensionBadge` 支持 `count`（>99 显示 `99+`，0 视为不显示）、`text`（建议 ≤4 字符）、`dot`（圆点）、`tone`（`default` 跟随主题 badge 色，另有 `danger` / `warning` / `success` / `info`）。同一入口重复设置会覆盖旧值；扩展停用后宿主负责清理其 badge。

## 6. 稳定 API

优先使用以下 API：

- `ctx.capabilities.registerSidebarView`
- `ctx.capabilities.registerEditorView`
- `ctx.capabilities.registerContribution`
- `ctx.capabilities.registerFrontendToolHandler`
- `ctx.capabilities.setSidebarBadge`
- `ctx.capabilities.setEditorTabBadge`
- `ctx.views.openEditor`
- `ctx.views.closeEditor`
- `ctx.views.setCloseGuard`
- `ctx.views.setTitle`
- `ctx.links.create`
- `ctx.links.createAbsolute`
- `ctx.links.open`
- `ctx.runtime`
- `ctx.auth`

不要依赖以下宿主内部 API：

- `extensionRegistry`
- `eventBus`
- `workspaceEditorService`
- view ID 字符串前缀推断
- 旧的 `open` 查询参数

外部扩展不应注册或打开 `mainView`。完整业务页面统一用编辑器页签承载。

### 6.1 图片、音频与语音（媒体能力索引）

媒体需求先分清**两档**，别一上来就找宿主能力：

| | 浏览器基线（永远可用） | 宿主原生能力（更好，按端不同） |
|---|---|---|
| 依赖 | 标准 Web API（`<input type=file>` / `<img>` / `<audio>` / `MediaRecorder` / `AudioContext`） | `window.appthenHost` + 握手 `capabilities` |
| 在哪些端生效 | **全部**：网页版、桌面端、移动端 WebView | 仅客户端壳。**纯浏览器没有 `appthenHost`**（`localhost:3000` 实测 `window.appthenHost === undefined`） |
| 体验 | 文件选择器、网页播放器、自绘浮层 | 相册 / 相机 / 系统级看图 / 窗口切走也照播 |
| 契约稳定性 | 稳定（Web 标准） | ✅ 已纳入扩展稳定契约：经 `@appthen/vibe-workspace/host` 使用，见 §6.1.5 |

**判据**：功能必须能用 → 走浏览器基线；要让体验像原生 App → 先探测宿主能力再增强，探测不到静默回落。**不要把原生能力当唯一路径**，否则网页版用户会看到一个点了没反应的按钮。

**但「回落」不该由每个扩展各写一遍。** 这两档在扩展侧由**一个统一入口**代理，你只写一份代码：

```ts
import { mediaClient, appthenRequest, humanInteractionTimeoutMs } from '@appthen/vibe-workspace/host';
```

同一行调用，有宿主的端走 native（相册 / 相机 / 系统播报），没有宿主时由 SDK **自动**落到浏览器实现（`<input type=file>` / `speechSynthesis` / `navigator.clipboard` / `webkitSpeechRecognition`）。**不要**自己装 `@appthen/host-sdk`，也**不要**手拼 `window.appthenHost.request` —— 手拼会绕过降级层，于是同一件事在浏览器里「不能用」，每个扩展只好各自再写一遍浏览器版，这正是需要避免的重复实现。

**看大图（点开图片）只有一个入口，不要自己写浮层**：

```ts
// activate(ctx) 里直接拿到；组件里没有 ctx 就从 @appthen/vibe-workspace/host 引同名函数
ctx.ui.openImagePreview({
  url,                            // http(s) 或 data:image；宿主要能独立取到（blob: 不行）
  name: '现场照片.png',
  caption: 'image/png · 181.4 KB', // 可选
});
```

`openImagePreview` 是宿主看图能力的**跨端统一封装**：移动端走原生 `media.previewImage`（捏合 / 双击 / 下拉关闭 / 物理返回键），桌面端与纯浏览器走宿主内置查看器（缩放 / 下载 / 标题）。扩展只写这一行 —— 不用探测端、不用判断有没有宿主，**也不要**自己套 Dialog + `<img>` 或自己装 `yet-another-react-lightbox`。等价入口：`@appthen/vibe-workspace/host` 的 `openImagePreview`（组件里没有 ctx 时用，与 `ctx.ui.openImagePreview` 同一实现）。

⚠️ 这个入口是 2026-12-21 才补的：此前只在 SDK 层有 `mediaClient.previewImage` 且只有移动端实装，宿主自己的统一看图封装也没公开，于是各扩展只能自己画预览（例如用 Dialog + `<img>` 自建一个看图框）。老代码里的自建看图浮层请迁到 `openImagePreview`。

**其余宿主能力：`ctx.host` 是 npm `@appthen/host-sdk` 的全量透传。** 绝大多数产品功能由扩展实现，宿主能做的能力都应经这里拿得到 —— 宿主创建 `ctx` 时把同一个 SDK 命名空间注入进来，扩展不用再猜该 import 哪个包；SDK 以后新增的导出这里自动可见：

```ts
// activate(ctx) 里直接可用；组件里拿不到 ctx 时从 @appthen/vibe-workspace/host 引（同一份 SDK）
const { mediaClient, clipboardClient, scanClient, voiceAsrClient, voiceTtsClient, desktopClient } = ctx.host;
await clipboardClient.tryWrite(text);
if (await ctx.host.hasCapability('scan.start')) await scanClient.start({});
// 未单独封装成客户端的方法走原始桥：
await ctx.host.appthenRequest('notifications.show', { title: '构建完成', body: '…' });
```

| 需求 | 入口（`ctx.host.*`；等价 `@appthen/vibe-workspace/host` 的同名导出） |
|---|---|
| 选图 / 拍照 | `mediaClient.pickImage` / `mediaClient.captureImage` |
| 看大图 | `ctx.ui.openImagePreview`（三端统一；别直接调 `mediaClient.previewImage`） |
| 剪贴板 | `clipboardClient.write` / `read` / `tryWrite` / `tryRead` |
| 扫码 | `scanClient.start`（先 `hasCapability('scan.start')`；没有 ctx 的组件可用 `@appthen/vibe-workspace/host` 的 `captureScanWithHost`，已把取消 / 不可用 / 权限拒绝分好类） |
| 产品语音 | `voiceAsrClient` / `voiceTtsClient`（录音、播放、转写一体化的 hooks 仍在 `@appthen/vibe-workspace/voice`） |
| 桌面端 | `desktopClient`（`getVersion` / `dialog.chooseDirectory` / `daemon.*` / `updater.*` …，调用前先探测） |
| 其它宿主方法 | `appthenRequest` / `appthenSubscribe`（应用版本、通知、外链、daemon、updater…全在 SDK 导出里） |
| 能力探测 | `ctx.host.capabilities({ refresh? })` / `ctx.host.hasCapability(method)`（握手 `host.info` 的 capabilities，会话内缓存、失败不缓存；组件里可用 `@appthen/vibe-workspace/host` 的同名导出） |

**用法口径（记这一条就够）**：`activate(ctx)` 里用 `ctx.host.*` / `ctx.ui.openImagePreview`；React 组件里（拿不到 ctx）从 `@appthen/vibe-workspace/host` 引 —— SDK 全量导出与 `openImagePreview` / `getHostCapabilities` / `hasHostCapability` / `captureScanWithHost` 都在那儿；`@appthen/vibe-workspace/host-services` 只放宿主共享 UI / 状态（`cn`、`FileTree`、`themeService` …），不是宿主能力入口。任何情况下都**不要**自己装 `@appthen/host-sdk`。

⚠️ 以下属于**宿主壳自己的职责**，扩展不要直接调：`auth.logout`、`navigation.back.*`、`settings.open`、`keepalive.*`、`push.register`、`events.publish`（会破坏返回键栈 / 登录态 / 保活策略）。`updater.*`、`daemon.*`、`logs.openDirectory` 仅在明确做桌面运维面板时使用。

#### 6.1.1 能力矩阵（按端，已核对各端源码）

⚠️ **先读符号定义**。同一个「不可用」有四种成因，处理方式完全相反 —— 只用一个 ❌ 会让人误判成「桌面端很残、浏览器什么都没」：

| 符号 | 含义 | 该怎么办 |
|---|---|---|
| ✅ | **native 已注册实装** | 直接调 |
| 🌐 | **只有 web 降级**：宿主回 `method_not_found` / `not_yet_implemented` 后，由 SDK 的 `client.ts` 兜到 `webCapabilityProviders`（浏览器原生 API） | 走 `@appthen/vibe-workspace/host` 就能用；**手拼 `window.appthenHost.request` 拿不到** |
| 🚧 | 契约声明了、native 没实现（`dispatcher` 的 `notYetImplemented` 占位） | 调了必失败（`not_yet_implemented`）；经 SDK 会转降级 |
| ⛔ | 没有这条路径。分三种成因，别混：**端上不成立**（硬件/语义） · **平台刻意不做**（有明确理由） · **平台还没做**（可以提需求） | 走浏览器基线或产品自己的通道，或提平台需求 |

| 方法 | 用途 | Android | 桌面 Electron | 纯浏览器 |
|---|---|---|---|---|
| `media.pickImage` | 相册/磁盘选图，**返回 dataURL** | ✅ expo-image-picker | ✅ `dialog.showOpenDialog` + `nativeImage` | 🌐 `<input type=file>` + canvas 重编码（2026-11 补的降级，默认值/校验/格式裁决与两端同一套） |
| `media.captureImage` | 调起相机拍一张 | ✅ expo-image-picker | ⛔ **平台没做**：注释口径是「没摄像头就不声明」，但 Electron 用 `getUserMedia` 拍得到 | ⛔ 刻意不做（`getUserMedia` 拿到的是视频流，不是「拍一张给我文件」的语义） |
| `media.previewImage` | **宿主界面**全屏看大图（**扩展请用 `openImagePreview`，见上**） | ✅ react-native-image-viewing | ⛔ 原生方法未接；由 `openImagePreview` 落宿主内置查看器 | ⛔ 无宿主界面；由 `openImagePreview` 落宿主内置查看器 |
| `voice.speak` / `voice.stopSpeaking` | 系统 TTS 播报（音色随设备走） | ✅ expo-speech | 🌐 **`speechSynthesis`**（桌面壳 `grep -r voice` 零命中，靠降级） | 🌐 `speechSynthesis` |
| `voice.listen` / `voice.stopListening` | 系统听写（说话→文字） | 🚧 声明了但 `modules/appthen-stt` 零 `.kt`，恒失败 | 🌐 `webkitSpeechRecognition`（⚠️ Electron 缺 Google API key，多数机器实际不可用） | 🌐 `webkitSpeechRecognition`（Chrome 可用） |
| `voice.tts.speak` / `voice.tts.stop` | 产品 TTS（后端合成，音色统一） | ✅ 仅 Android 且 `AppthenVoiceTts` 模块在 | ⛔ 未实现，且**刻意不做 web 降级** | ⛔ 刻意不做：让 `speechSynthesis` 兜底会骗用户以为在听产品音色；页面自走 `product-web`（直连 `/voice-runtime/tts` 取音频自己播） |
| `voice.asr.*` | 产品级流式 ASR | ✅ 仅 Android 且 `AppthenVoiceAsr` 模块在 | ⛔ 未实现 | ⛔ 故意无降级 |
| `voice.wakeup` | 常驻唤醒 | 🚧 声明了未实现 | ⛔ | ⛔ |
| **播放已有音频文件** | 播 mp3/m4a/wav | 无宿主方法 → 页面能力，`./voice` 的 `useAttachmentAudio` 已封装（含租约） | 同左 | 同左 |
| **录一段音频拿到字节** | 当附件发出去 | 无宿主方法 → 页面能力，`./voice` 的 `useVoiceMessage` 已封装（内部 `MediaRecorder`） | 同左 | 同左 |

两端前提：移动端的媒体与语音能力**只在原生模块真挂上时才进握手**（`appthenHostCapabilitiesForRuntime()`）—— 声明与实装必须配对，否则就是「页面显示入口、点下去必失败」的假能力。**目前没有 iOS 壳**（全仓零 `.swift`），所以按端只有 Android / 桌面 / 浏览器。

**对扩展最要紧的一条：走统一入口，上面 🌐 那一档就都是可用的。**

```ts
import { mediaClient, appthenRequest } from '@appthen/vibe-workspace/host';
```

`@appthen/vibe-workspace/host` re-export 的是宿主发布的那份 SDK（扩展构建时 alias 到宿主 packageRoot，版本同源）。它带来三件事：

1. **降级生效** —— 宿主没有的能力自动落到浏览器实现，扩展不用写第二套；
2. **默认值/错误码统一** —— 5 分钟人类超时、`file_too_large` 文案、PNG/JPEG 裁决只有一份；
3. **版本由宿主决定** —— 扩展不装 `@appthen/host-sdk`，契约升级不用跟着改依赖。

所以现在扩展**拿不到**的只剩下面这些「端上真的没有」的：

| 能力 | 拿不到的原因 | 你的替代方案 |
|---|---|---|
| `media.captureImage`（桌面 / 浏览器） | 桌面壳未注册；浏览器刻意不做（`getUserMedia` 是视频流，不是「拍一张给我文件」） | 桌面/网页里退化成「选图」；确实要拍照就自己用 `getUserMedia` + canvas（**这段 SDK 故意不封装**：取景 UI 是产品界面，不是桥能力） |
| `media.previewImage` 原生方法（桌面 / 浏览器） | 该方法是「交宿主原生界面」，这两端没有；但**扩展不需要它** | **直接调 `ctx.ui.openImagePreview`**（或 `@appthen/vibe-workspace/host` 的 `openImagePreview`）：桌面/浏览器自动用宿主内置查看器，**不要**再自己写浮层或自己装库 |
| `voice.tts.*`（桌面 / 浏览器） | 未实现，且刻意不做 web 降级（`speechSynthesis` 会让人以为在听产品音色） | 用 `@appthen/vibe-workspace/voice` 的 **`voicePlayback.speak()`** —— 里面就是 `product-web` 通道（直连 `POST /voice-runtime/tts` 取音频自己播），有宿主的端自动换原生播放器 |
| `voice.asr.*`（桌面 / 浏览器） | 未实现，无降级 | 用 **`transcribeAndSaveVoice()`**（一步转写并写回消息；只转不存用 `transcribeVoiceBlob()`）—— 内部走 `/voice-runtime` 回合链，不是简单 POST。或听写用 `useDictation()`（四通道自动选） |
| 播放已有音频 / 录一段音频 | **不缺**：本来就没有宿主方法（音频字节刻意不过桥），但 `./voice` 已经用页面能力实现好了 | 播放用 **`useAttachmentAudio()`**（租约、进度、seek、被抢自动停）、播报用 `voicePlayback.speak()`；录音用 **`useVoiceMessage()`**（含时长与电平）。**不要**自己 `new Audio()` 或裸用 `MediaRecorder` —— 不走 `audioSession` 租约就会两条音频同时响、或切走后旧的还在播 |

一句话：**能用统一入口的一律用统一入口（看图也是，`openImagePreview` 已覆盖三端）；实在没有的（拍照取景）才写浏览器代码 —— 那项属于产品界面，不是"各自实现多余"。**

两条最容易误解的事实：

1. **没有任何宿主方法「把音频文件播出来」。** `voice.speak` / `voice.tts.*` 的入参是**文字**（命令，不是数据），语义是「你念给我听」。要播已有的 mp3 / 语音消息，用 `useAttachmentAudio()`（或页面 `<audio>`，但那就得自己拿租约）。原因是音频字节**刻意不进桥**（见平台 SDK `tts.ts` 开头「音频为什么不进桥」：体积膨胀 33%、跨 WebView 生命周期、自动播放策略三件事全在页面侧更好解）。
2. **`voice.asr.*` 不产出音频文件。** 它产出**文本**；音频在 native 内部直达后端，页面从不接触字节。要「录一段发给别人」，用 `useVoiceMessage()` —— `MediaRecorder` 是它的内部实现，你不该直接碰。

#### 6.1.2 能力探测：只看握手，不要用异常当探测

```ts
import { appthenRequest } from '@appthen/vibe-workspace/host';

// ✅ 一次握手 + 缓存
let capsP: Promise<Set<string>> | null = null;
export function hostCapabilities(): Promise<Set<string>> {
  capsP ??= appthenRequest<{ capabilities: string[] }>('host.handshake')
    .then((r) => new Set(r.capabilities))
    .catch(() => new Set<string>()); // 没有宿主 ⇒ 抛 host_unavailable ⇒ 空集，等价「全不支持」
  return capsP;
}

// ❌ 不要这样当探测
try { await appthenRequest('media.previewImage', { url }); }
catch { /* 以为这是「没这能力」 */ }
```

后者每次打开图片都先失败一次，失败码还会混进错误监控，把「终端没这个能力」误报成「预览坏了」——这是平台 SDK 注释里点名的坑。同理，**不要**用 `hostKind === 'android'` 硬分支：能力不是按平台名分类的，是按实装分类的（同一台 Android，装了旧 APK 就没有 `voice.tts.*`）。

#### 6.1.3 最小可用写法（全部走统一入口）

**选图** —— 原生相册、桌面磁盘、浏览器文件框，扩展只有这一份代码：

```ts
import { mediaClient } from '@appthen/vibe-workspace/host';

export async function pickImages(params?: {
  multiple?: boolean; maxDimension?: number; quality?: number; maxBytes?: number;
}): Promise<File[]> {
  // 5 分钟「等人」超时已内置在 mediaClient 里，不用自己传
  const res = await mediaClient.pickImage({ multiple: true, ...params });
  if (res.canceled) return [];                        // 取消是正常结果，不是错误
  return Promise.all(res.assets.map(async (a) => {
    const blob = await (await fetch(a.dataUrl)).blob();
    // 显示体积用 a.size（解码后字节数），别拿 base64 长度或 File.size 反推
    return new File([blob], a.name, { type: a.mimeType || blob.type });
  }));
}
```

**其余能力** —— `appthenRequest` 一把梭，降级同样内置：

```ts
import { appthenRequest, humanInteractionTimeoutMs } from '@appthen/vibe-workspace/host';

// 移动端走系统 TTS，桌面端与浏览器端自动落到 speechSynthesis —— 同一行代码
await appthenRequest('voice.speak', { text: '检测完成' });

// 有宿主走宿主，没有宿主走 navigator.clipboard
await appthenRequest('clipboard.write', { text: '单号 A-1024' });

// 仅移动端有：先探测 capabilities 再调（见 §6.1.2）
await appthenRequest('media.previewImage', { url, name });
```

需要「等人」的能力（选目录、看大图这类没有专用 client 的）才显式传超时：

```ts
await appthenRequest('dialog.chooseDirectory', {}, undefined, { timeoutMs: humanInteractionTimeoutMs });
```

**语音** —— 录一段当消息、转成文字、把文字念出来，三件事都有现成的，**后端地址与登录凭据已内置**（不要自己拼 URL、不要自己带 token，否则会出现「扩展能连、宿主连不上」的错位）：

```tsx
import { useVoiceMessage, transcribeAndSaveVoice, voicePlayback, useAttachmentAudio } from '@appthen/vibe-workspace/voice';

// 1) 录：拿到 File + 时长。时长必须从这个回调取 —— state 里的 duration 在收尾时会被归零
const voice = useVoiceMessage({
  onRecorded: (file, { durationSeconds }) => uploadAsVoice(file, durationSeconds),
});
// voice.startRecording() / voice.finishRecording() / voice.cancelRecording()

// 2) 转文字 + 落库：**一个函数**，转写与写回消息一起做
const { text, saveState, saveError } = await transcribeAndSaveVoice({
  audio: { url: attachmentUrl, mimeType: 'audio/webm' }, // 已有消息里的语音
  target: { tenantId, messageId },                        // 不给 target 就只转不存
});
// saveState 三种：'saved' 已写回消息 / 'skipped' 没给 messageId / 'failed' 文字有效但没存下
// 落库失败**不会抛错**，文字照常交给你 —— 提示「文字已识别，但没能保存」即可，
// 千万别报成「识别失败」（用户会以为白说一遍，重试还要再花一次 ASR 的钱）。

// 2') 刚录完、还没发出去，也想先看到文字：直接把 File 丢进去，**不需要先上传**
const preview = await transcribeAndSaveVoice({ audio: file });

// 3) 念出来：有宿主用原生播放器（页面切走/锁屏也照播），没有宿主自己取音频播
await voicePlayback.speak('检测完成，报告已生成');

// 4) 播一条**已有音频**（语音消息 / 录音附件）：进度、seek、被抢自动停，租约都代管
const audio = useAttachmentAudio({ src: attachmentUrl, name: '语音消息', requestId: messageId });
// audio.toggle() / audio.seek(sec) / audio.isPlaying / audio.currentTime / audio.duration
// ⚠️ requestId 必须是会话内的稳定值（例如 messageId）：它就是「当前在响的是不是我」的判据，
//    重渲染时变了会导致状态错乱。
```

需要只转不存、或自己控制落库时机时，用原子函数 `transcribeVoiceBlob({ blob })`（内存字节）/ `transcribeVoiceAttachment({ url })`（远端附件）/ `saveVoiceTranscript({ tenantId, messageId, text })`。

三个容易踩的点：

- **转写用的是 `/voice-runtime` 回合链**（`openVoiceTurn → feedVoiceTurnAudio(seq:0) → finishVoiceTurn`），不是简单 POST 一次。`transcribeAndSaveVoice` 已经包好；自己调 `openVoiceTurn()` 时**失败必须显式 `stopVoiceTurn(id, 'error')`** —— 回合是服务端资源，不作废会挂到过期，表现是「隔一阵子再转就报错」。
- **录与播是互斥的**（同一时刻只允许一路出声、一路采集）。`useAttachmentAudio` 和 `voicePlayback` 都已经走 `audioSession` 租约、互相会停；**只有你自己开 `<audio>` / `new Audio()` 播**时才需要手动 `audioSession.activatePlayback('attachment')` 拿租约、播完释放 —— 不走租约的后果是两条音频同时响，或者切走以后旧的还在后台播。
- **长文本不要整段丢给 TTS**：后端单次上限 2000 字，`voicePlayback.speak()` 内部已按 ≤900 字分段（首字延迟只等于第一段、可中途停）。自己调 `synthesizeSpeech()` 才需要先 `segmentSpeechText()`。

**（排障用）信封里到底是什么** —— 不需要自己封装，但排查「点了没反应」时要认得出：

```ts
{ id, version: 1, method, params, context: {}, timeoutMs }
```

`timeoutMs` 不传会被 `JSON.stringify` 丢掉 → 用注入脚本的 **15 秒**默认值。这正是「人还在相册里翻找，请求已经以 `host_timeout` 判死」的根因，也是当初必须把封装收进 SDK 的原因。

**只有一件事要自己写浏览器代码**：浏览器里的「拍照取景」（`getUserMedia({ video: true })` → `<video>` 预览 → canvas 抓帧 → `toDataURL`）。取景 UI 是产品界面、不是桥能力，SDK 故意不封装。

「播已有音频」和「录一段拿字节」这两件**曾经**得自己写，现在 `./voice` 里都有了，别再造一遍：

```tsx
import { useAttachmentAudio, useVoiceMessage } from '@appthen/vibe-workspace/voice';

// 播放：租约（别的音频开始时自动停我）、进度、seek 全代管
const audio = useAttachmentAudio({ src: url, name: '语音消息', requestId: messageId });

// 录音：授权态、时长、电平、60 秒自动收尾、空音频校验、卸载自动关麦 全代管
const voice = useVoiceMessage({
  onRecorded: (file, { durationSeconds }) => uploadAsVoice(file, durationSeconds),
});
```

手撸这两个要额外处理下面这些，而它们每一条都在真机上咬过人 —— SDK 已经处理掉了，所以没什么理由自己写：

- 麦克风轨道不停 → 地址栏录音指示常亮；
- `duration` 在收尾时被归零 → 时长必须在 `onRecorded` 回调里取；
- `getUserMedia` 等用户授权那段不能显示「录音中」（否则用户对着没开的麦说话，拿到空音频）；
- 两条音频不共享租约 → 同时响，或者切走以后旧的还在后台播；
- 浏览器自动播放策略 → 无用户手势的 `play()` 直接被拒。

**看图**：统一用 `ctx.ui.openImagePreview({ url, name, caption })`（或 `@appthen/vibe-workspace/host` 的 `openImagePreview`）—— 移动端自动走原生 `media.previewImage`（Promise 在**用户关闭预览后**才 resolve），桌面端与浏览器自动走宿主内置查看器；扩展不用判断端，也**不要**自己写全屏浮层或自己装 `yet-another-react-lightbox`。私有附件必须是宿主能独立取到的直链（`http(s)` 或 `data:image`；`blob:` 只在页面会话内有效，宿主取不到）。`width/height` 能传就传，否则网页端缩放会被静默关掉（宿主会自动探一次尺寸兜底）。

#### 6.1.4 坑（每条都有出处，不是猜测）

1. **人等的能力必须显式给 5 分钟超时**。注入脚本默认 15s：用户在相册里翻找、对着现场对焦，几十秒很正常，吃默认值就是「人还在选，请求已判死」。`mediaClient.pickImage/captureImage/previewImage` **已经内置** `humanInteractionTimeoutMs`；自己调 `appthenRequest` 做交互类操作时必须显式传（`dialog.chooseDirectory` 目前就是漏传的例子）。
2. **dataURL 过桥有体积硬上限**。base64 比原字节大 ~33%，一张 6MB 原图过桥就是 ~8MB 字符串。默认已经缩放 1600 + 质量 0.8 + 上限 6MB；超限**明确失败**（`file_too_large`），不静默降质（静默降质会让用户以为「传上去的就是清晰的」）。
3. **`mimeType` 可能说谎**。移动端在「只压缩不缩放」的分支里会返回**原图**的 mime 而字节其实是 JPEG；桌面端拿不到源 mime，只能按扩展名猜。要保透明（PNG）就按**文件头魔数**判，读不到再退回 mime/扩展名。
4. **取消不是错误**。`canceled: true` 与抛异常是两件事：前者什么都不用做，后者要提示。混成一个 try 的后果是「用户点了取消」弹出红色错误。
5. **文件名只有桌面端能拼出来**，移动端 native 抛什么就是什么。所以 `error.message` **只可展示，禁止解析**；要文件信息用 `asset.name` / `asset.size`。
6. **按 `retryable` 分流，不要按 `code` 白名单硬编码**。`permission_denied` 只在移动端出现，恰恰是**用户唯一能自己修好**的失败（点一下授权）——硬编码 case 列表会把它掉进 default。
7. **浏览器自动播放策略**：无用户手势的 `play()` 会被拒。播报/播放必须由点击触发，或在已被手势解锁的音频上下文里进行。
8. **`permission_denied` / `file_too_large` 不可降级**：换一条实现路径（native → web）不会让权限变通、字节变小。它们不在 SDK 的可降级错误码白名单里，别指望自动回落。

#### 6.1.5 平台状态（2026-12-01 补齐，这里只记剩余边界）

**已解决，不要再自己造**：

- **看图有统一入口了（2026-12-21）**：`ctx.ui.openImagePreview({ url, name, caption })`，`@appthen/vibe-workspace/host` 也导出同名函数（组件里没有 ctx 时用）。移动端走原生看图、桌面与浏览器走宿主内置查看器 —— 扩展不要自己套 Dialog + `<img>` 或自己装 `yet-another-react-lightbox`。入口走的是跨 bundle 的 `globalThis` 桥（原理同 `getWorkbenchHostBridge`），不会把查看器打进扩展包。
- **宿主能力全量透传（2026-12-21）**：`ctx.host` 是 npm `@appthen/host-sdk` 的完整命名空间（媒体、剪贴板、扫码、产品语音、桌面端客户端与原始桥全在）+ `capabilities()` / `hasCapability()` 探测助手；`@appthen/vibe-workspace/host` 同步改为 `export *` 全量转出（补上了此前手挑名单漏掉的 `scanClient`），以后 SDK 新增导出自动可用。
- **`@appthen/vibe-workspace/host` 已上线**：暴露 `appthenRequest` / `appthenSubscribe` / `mediaClient` / `voiceAsrClient` / `voiceTtsClient` / `desktopClient`，以及错误码、默认值、入参校验函数。扩展不需要手拼信封，也不需要自己装 `@appthen/host-sdk`（装了会多一份实例、且版本与宿主契约容易漂移）。
- **`@appthen/vibe-workspace/voice` 已上线**：录音（`useVoiceMessage` / `web-recorder`）、播放与音频租约（`voicePlayback` / `useAttachmentAudio` / `audioSession`）、**「转文字 + 落库」一体化（`transcribeAndSaveVoice`）及其原子件（`transcribeVoiceBlob` / `transcribeVoiceAttachment` / `saveVoiceTranscript`）**、听写（`useDictation`，四通道自动选）、运行时客户端（`getVoiceRuntimeCapabilities` / `openVoiceTurn` / `feedVoiceTurnAudio` / `finishVoiceTurn` / `synthesizeSpeech`）。**后端地址与登录凭据已内置**：地址走 `resolveApiBaseUrl()`（宿主启动时把解析结果写进 `window.__APPTHEN_API_BASE_URL__`，所以扩展与宿主同一个后端，包括移动端真机），凭据走 `getAuthHeaders()`（当前登录态）。扩展**不要**自己拼 URL、不要自己带 token，也不要自己 `new Audio()` 播附件（不走租约就会和别的音频抢）。
- **「录 → 转写 → 落库」的串法已收进 SDK**：`transcribeAndSaveVoice({ audio, target? })` 吃**内存字节或远端 URL**两种来源，落库结果用返回值 `saveState` 表达（`saved` / `skipped` / `failed`）而不是异常 —— 「落库失败别报成识别失败」这条现在只有一处实现。`transcribeVoiceBlob({ blob })` 让刚录完的 `File` **不必先上传**就能拿文字（省一次无意义上行）；转写失败时音频不消费，可照常发送或重试。
- **`media.pickImage` 有浏览器降级了**：`<input type=file>` + canvas 重编码，默认值、入参校验、PNG/JPEG 裁决、`file_too_large` 文案与两端**同一套**（`media-params.ts`）。纯浏览器调 `mediaClient.pickImage()` 的产物与移动端同形状 —— 未缩放且格式一致时透传原字节，需要时按 `maxDimension` 缩放、JPEG 分支先铺白底（否则透明区变纯黑，桌面端踩过）。

体积参考：只 import `./host` + `./voice` 的扩展，打包后约 **70KB**（未压缩，含两者的实际代码）—— 因为它们与宿主共用同一份实现（rollup 抽公共 chunk），不是各自复制一份。

**仍是缺口（如实登记，别假装有）**：

| 缺口 | 现状 | 谁能补 |
|---|---|---|
| `media.captureImage` 桌面端 | Electron 有 `getUserMedia`，做得到，只是没做 | 平台（提需求） |
| `media.captureImage` 浏览器端 | **刻意不做**（视频流语义 ≠「拍一张给我文件」） | 不补，页面自己拍 |
| `media.previewImage` 桌面端原生方法 | 未实现；但扩展已由 `openImagePreview` 覆盖（桌面/浏览器走宿主内置查看器），不再影响扩展 | 平台（可做可不做） |
| `voice.tts.*` / `voice.asr.*` 桌面端 | 未实现（`./voice` 里的 `voicePlayback` 会自动走 `product-web`，不影响扩展） | 平台 |
| iOS 壳 | 全仓零 `.swift`，尚不存在 | 平台 |

字段、默认值与可用性以当前安装的 `@appthen/vibe-workspace/host`、`@appthen/vibe-workspace/voice` 类型声明和运行时探测结果为准；本节与 SDK 不一致时以 SDK 为准，并反馈平台方更新本节。

## 7. 路由和页签

扩展视图必须使用稳定 `routeKey`。页签的 `props` 只能包含可序列化数据；同一个逻辑资源必须使用稳定 `key`，避免重复页签。

**什么时候才该切页签**：只有整页级工作区（画布、会话流、链路地图、长表单）才切页签；**对象详情不要占满整个页签**，用 §9 的视图抽屉。

页签标题三层，优先级 `setTitle > titleFor(props) > 静态 title > viewId 末段`。`openEditor` 的 `title` 是**可选**的：不传就按 `props.title` → viewId 末段回落；浮层（抽屉/弹窗）和页签共用这一套标题管线，`setTitle` 一次同时改两处。视图注册示例：

```tsx
ctx.capabilities.registerEditorView({
  id: 'editor.acme.example.ticket',
  routeKey: 'ticket',
  // 视图级常量：资源卡 / markdown / 深链直达时由宿主使用
  title: '工单详情',
  // 同一 viewId 多实例时同步推导；必须无副作用，禁止发请求
  titleFor: (props) => (props.ticketId ? `工单 ${props.ticketId}` : undefined),
  component: TicketView,
});
```

```tsx
// 标题依赖打开后才到达的数据时，事后覆盖。
// viewFileId 由宿主注入组件 props，不要自己拼 key。
useEffect(() => {
  if (!order) return;
  return ctx.views.setTitle({
    viewFileId: props.viewFileId,
    title: `订单 ${order.orderNo}`,
  });
}, [ctx, order, props.viewFileId]);
```

资源卡 / markdown / 深链直达不经过 `openEditor`，扩展没有机会传标题，这类视图必须至少声明 `title` 或 `titleFor`。`setTitle` 传 `null` 或空串恢复推导值，返回值是 dispose。

```tsx
const link = ctx.links.createAbsolute({
  extensionId: 'acme.example',
  viewId: 'members',
  extensionParams: { subjectId: 'subject-001' },
});
```

不要手工拼接租户 ID、工作台 ID、扩展 ID和查询参数。系统工作台和租户自定义工作台的 URL 结构由宿主处理。

## 8. 移动端和工作区布局

桌面端可使用“导航 + 列表 + 详情”的多栏工作区：

- 导航区负责视图、部门和分类。
- 列表区负责搜索、筛选和结果浏览。
- 详情区负责对象资料和对象级操作。

窄屏不要把多栏简单纵向堆叠：

- 扩展导航放进 Workbench 侧边抽屉。
- 主区域先展示列表。
- 点击对象后切换到全屏详情。
- 详情必须提供返回列表，返回后保留筛选、搜索和选中状态。
- Workbench 移动断点是 `<768px`，手机和窄平板都必须按移动规则验证。
- 工作台侧边浮层从底部打开，默认约占 `80%` 高度，可调整到 `30%` - `95%`。
- 浮层关闭时只隐藏，不卸载扩展视图；返回列表或重新打开面板时，应由组件自身保留滚动和局部状态。
- 不要监听 `scroll` 事件并把滚动位置同步到 React state；优先通过持续挂载实现恢复。

可运行参考在离线工作区 Workbench Kit 的“多栏工作区与移动端折叠规范”页签。

## 9. 浮层：视图化抽屉 / 弹窗，与 Dialog、Drawer 原语

> 需要 `@appthen/vibe-workspace` ≥ `0.1.18`。`0.1.17` 及更早的 npm 版本里 `openEditor` 没有 `presentation` / `overlay`，
> 也没有 `closeEditor` / `setCloseGuard`；旧版本只能走本节末尾的原语。

工作台里的「浮层」有两种做法，先选对再动手：

| 场景 | 做法 |
| --- | --- |
| 资源详情、对象配置（从列表/卡片/消息打开，要能继续看列表） | **视图 + `presentation: 'overlay'`**（抽屉） |
| 复杂表单 / 向导（一次做完，不能中途被打断） | **视图 + `presentation: 'modal'`**（居中弹层） |
| 确认框、行内选择器、轻量编辑（没有独立视图） | `@appthen/vibe-workspace/overlay` 的 `WorkbenchDialog` / `WorkbenchDrawer` |

判据只有一条：**这份内容是否值得变成一个可寻址、可被指令/其他扩展打开的视图**。是，就走视图；否，才用原语。
不要用 Dialog 内嵌整页详情或长表单——那样内容既不能深链、也不能被 agent 打开。

视图化的打开方式（宿主决定位置、宽度、动画、Esc / 返回、焦点，扩展只表达意图）：

```ts
const viewFileId = ctx.views.openEditor({
  viewId: VIEW_MEMBER_DETAIL,
  title: '成员详情',                  // 可省略：按 props.title → viewId 末段回落
  key: `member:${memberId}`,          // 同一 viewId + key 复用同一个浮层
  props: { memberId },                // 只用原始值，见下文「刷新恢复」
  presentation: 'overlay',            // 'tab' | 'overlay' | 'modal'
  overlay: { size: 'lg' },            // sm / md / lg / xl / full；抽屉与弹窗都生效，默认 md
});
```

- 同一视图既能在列表里原位打开，也能被指令 / 其他扩展全局打开，不需要写两份组件。
- 关闭入口统一归宿主：Esc、遮罩/X（有遮罩时）、浏览器后退、安卓返回键；关掉后会清理视图 props 并广播 `mainArea.close`。
- 视图自己要关：用宿主注入的 `onClose()`，或 `ctx.views.closeEditor({ viewFileId })`（异步保存完自关）。
- 有未保存内容：`ctx.views.setCloseGuard({ viewFileId, guard })`，`guard` 返回 `false` 就把宿主的关闭入口拦下，由页内确认；用户确认后调 `closeEditor` / `onClose` 强制关闭（视图自己发起的关闭不再问守卫）。返回的 dispose 或视图销毁都会自动注销。
- 标题要等数据：`ctx.views.setTitle({ viewFileId, title })` 同时作用于页签和浮层标题。
- 刷新恢复：**只恢复抽屉**，且只恢复 props 全是原始值（字符串/数字/布尔）的抽屉；含函数/对象的浮层刷新后不会恢复（居中弹窗一律不恢复，避免打断用户）。
- 抽屉**默认阻塞**：桌面端也压遮罩，点空白处关闭，焦点锁在面板内。只有显式传 `overlay.blocking: false`（且详情不遮挡列表）才允许继续操作列表/切页签。
- 移动端两种形态刻意不同：抽屉是底部 `90dvh` **半屏**面板（带遮罩），居中弹窗是整屏阻塞。复杂表单在手机上不要指望半屏。
- 关闭带 200ms 退场动画；这期间同一 `viewId + key` 重新打开会取消退场，不要在这一帧里做二次打开。
- 浮层里再用 `WorkbenchDialog` 做二次确认是支持的（它叠在浮层之上，内层遮罩会把浮层一起压暗）；但不要为同一份编辑内容再开第二个浮层视图。
- **宿主已经渲染浮层标题**：视图内不要再写一个同名 `h1`。同一视图可能同时被页签和浮层承载，用注入的 `onClose` 是否存在判断（有 `onClose` 即浮层），据此隐藏页内的标题和返回按钮。
- 移动端底部面板贴着屏幕底边，**宿主已加安全区内边距**；视图自己的底栏动作不要再用 `fixed` / `absolute` 贴底，否则会被 iPhone 的 Home 指示条压住。
- 窄屏下标题区会把主操作挤到第二行，此时主按钮要**独占一行**（`flex w-full`），否则会缩成小方块贴在左下，看起来像放错了位置。

### Dialog / Drawer 原语

- Dialog 用于确认、创建、编辑和权限变更等聚焦任务；Drawer 用于详情、筛选、分享和配置等上下文任务。
- 优先从 `@appthen/vibe-workspace/overlay` 引入共享组件。
- 基础 UI 从 `@appthen/vibe-workspace/ui` 引入 `Workbench` 前缀组件；不要从任何宿主内部路径导入。
- 面向 Coding 风格的企业协作扩展可从 `@appthen/vibe-workspace/coding-kit` 引入 `Coding*` primitives/patterns，并同时引入 `@appthen/vibe-workspace/styles.css`，在业务根节点使用 `.coding-kit`。
- 公共组件、模板和验证标准以 [`UI-CONTRACT.md`](UI-CONTRACT.md) 为准，Workbench Kit 负责提供可运行示例。
- 控件高度吃平台默认档：Button/Input/Select 默认 32px（工作台密集 UI 尺度，平台 Chrome 为 28px），需要更大时显式 `size="lg"`（40px）。不要在扩展 CSS 里写全局控件高度覆盖；完整尺度体系与主题变量规则见 [`UI-CONTRACT.md`](UI-CONTRACT.md)。
- `WorkbenchDrawerContent side="right"` 在桌面端从右侧打开，在移动端默认切换为底部半屏；只有确有需要时才通过 `mobileSide` 覆盖方向。
- 抽屉内容区使用 `min-h-0 flex-1 overflow-y-auto`，标题和操作区保持 `shrink-0`，避免内容挤出边界。
- 表单字段组和操作按钮组必须显式使用 `gap-2` / `gap-3` / `gap-4`；不要依赖相邻元素默认产生间距。
- 输入、选择器和按钮必须具备 `min-width: 0`、`max-width: 100%` 等收缩约束，不能溢出弹窗或抽屉。
- 原语没有 URL 身份：不参与路由恢复、不能被深链或指令打开。需要这些能力时回到视图化浮层。
- 复杂完整页面使用编辑器页签，不要塞进 Dialog 或侧边栏。
- `remoteHtml` 和 iframe sandbox 仍是实验性能力，不属于稳定 v1 默认模式。

### UI/UX Review Checklist

其他 agent 复盘已有扩展时，至少逐项检查：

1. 桌面、窄平板和手机是否分别验证过，而不是只缩放桌面截图。
2. 多栏页面是否遵循“导航抽屉 -> 列表 -> 全屏详情”，没有把详情追加到列表底部。
3. 返回列表后筛选、搜索、选中项和滚动位置是否保持；禁止用高频 `scroll` 监听实现。
4. 浮层是否按“详情/配置用视图抽屉、复杂表单用视图弹窗、确认/选择器用 Dialog 原语”选型；关闭是否只走宿主出口（没有自绘右上角 X）、脏状态是否注册了 `setCloseGuard`、`props` 是否只含原始值；标题、内容滚动区、Footer 是否有稳定布局，**视图内是否重复了宿主已经渲染的标题**。
5. 表单控件和按钮是否有明确间距，长文本和输入框是否不会溢出；**窄屏下主操作是否整行，而不是缩成小方块**。
6. 同一资源重复打开是否只产生一个稳定页签，路由能否恢复扩展和资源状态。
7. 侧边栏图标、主题、空状态、加载状态和错误状态是否符合 Workbench token。
8. 移动端抽屉底部的动作是否在**安全区之上**（iPhone Home 指示条不遮挡）。

## 10. 发布、安装和挂载

这几步是不同的动作（**上传 ≠ 上线 ≠ 安装 ≠ 挂载**）：

1. **上传候选产物** —— `POST /marketplace/tenants/:tenantId/extensions/publish`
   （平台级/官方走 `POST /marketplace/platform/extensions/publish`）。
   服务端上传前逐文件校验 `sha256` + `size` + 安全路径 + manifest：**包被篡改在这里就 400**，
   不会等到浏览器侧 SRI 不匹配才暴露。
2. **上架为市场条目** —— `POST /marketplace/tenants/:tenantId/extensions/:appId/listing`。
   条目内容全部从扩展记录组装（入口地址 / 能力清单 / 凭证），产出 `status=draft`。
   ⚠️ 通用建条目路由（`POST /marketplace/my/resources`）会生成**随机 resourceId**，
   与扩展链路要求的 `resourceId === appId` 对不上 ⇒ 扩展**必须**走 listing 这条正门。
3. **提交 + 平台审核** —— `POST /marketplace/my/resources/:resourceId/submit`（扩展的
   `resourceId` 即 `appId`）后由 `POST /marketplace/admin/review/:resourceId` 放行；
   审核方必须是**平台管理员**（`APPTHEN_PLATFORM_ADMIN_USER_IDS` 白名单），租户开发者不能自己给自己转正。
   ⚠️ 白名单是**逐字**匹配账号库里的 `providerAccountKey`，不是匹配手机号本身。平台侧的实际判定是：按 `(tenantId, subjectId)`
   取出该主体的**全部** `casdoor` / `phone` 且 `status=active` 账号，再与白名单取交集。
   同一主体通常同时挂着两条 —— `provider=casdoor / key=phone:<号码>` 与 `provider=phone / key=<裸号码>`
   （这是设计的双写，不是脏数据），所以**配 `phone:<号码>` 一条就够**；裸号码只在「该主体从未用过
   casdoor、只有短信通道账号」时才必需。要覆盖这两种情况就写成两条：
   `APPTHEN_PLATFORM_ADMIN_USER_IDS=phone:18136000717,18136000717`（`*` 表示全放行）。
   自检：用该账号请求 `GET /marketplace/platform/admin-status`，必须看到
   `{"admin":true,"reason":"configured"}` —— `reason:"claim"` 只说明 token 自带平台管理员声明，
   **不代表白名单真的配对**（前者能测通审核、后者才是部署事实）。
   ⚠️ 白名单与租户无关：同一号码在不同租户下是**不同主体**，但 key 相同 ⇒ 一条配置覆盖全部租户；
   改完配置要**重启**，且判定结果有 60s 内存缓存。
   **只有审核通过才把候选产物转成运行中产物**（`version` / `umdConfig` / `manifest` /
   `integrity` 四个运行字段才切换）；上传新版本本身**不会**改变用户实际加载的字节。
4. **安装** —— `POST /marketplace/resources/:resourceId/install`，把某个版本加入租户扩展池。
5. **挂载** —— 在具体 Workbench 配置中选择扩展，并配置可用范围和权限。

### 获得方式：公开还是授权（`distribution`）

上架时选一种获得方式，二者**不是**同一种可见性：

| 获得方式 | 谁能看到 / 装 | 审核 | 典型用途 |
|---|---|---|---|
| `public`（扩展默认） | 所有团队可见，可自助安装 | 人工审核 | 通用能力、公开工具 |
| `entitlement`（授权型） | 不进公开货架；只有被授权的租户可见、可装 | **免审核**，上架即发布 | 工作台交付、按合同交付给指定客户 |

授权型的要点：

- **授给谁是安装动作，不是上架动作**。上架只声明「允许按授权交付」，不需要也不应该事先有授权记录。
- 自助安装要求目标租户已有授权；服务商代装（`platform:workbench:install`，见 `appthen-platform-sdk` 技能「代装工作台」）会在同一次调用里**代建授权**，目标租户不需要提前拿到 grant。
- 授权型更新免审核：改完重新上架即生效，不会每次都卡在人工审核。

### 工作台引用扩展的规则

工作台是一个交付单元，清单里可以引用扩展 / 角色 / 能力。上架工作台时平台会做**引用完整性检查**：

- 被引用项必须**已在市场**（`status=published`），且获得方式是「公开」或「授权型」；
- 缺失项会在上架时逐条返回（`issues[]`：类型 + id + 引用链路），修完再来；
- 依赖规则在安装时同样生效：他方发布的授权型依赖**无法被代授权**，会被跳过并给出 warning。

产物 URL 形如 `…/<tag>/<version>/entry.js`，**版本段不可变**，且响应带一年期缓存：
**改了字节就必须升 `manifest.version`**。同版本重发布只对"没缓存过这个 URL 的访客"生效，
老访客与沿途缓存仍按旧字节，表现为 `200` 但 `Failed to load CSS`（见工程问题池 §15.1）。

默认发布不会自动安装和挂载：

```bash
APPTHEN_TOKEN="..." pnpm run publish -- \
  --server http://127.0.0.1:1626 \
  --tenant "tenant-id" \
  --tag dev
```

发布并安装到租户扩展池：

```bash
APPTHEN_TOKEN="..." pnpm run publish -- \
  --server http://127.0.0.1:1626 \
  --tenant "tenant-id" \
  --install-tenant \
  --tag dev
```

`--workbench` 是单工作台隔离的兼容路径，默认租户流程不要使用。Token 只通过环境变量或安全凭证注入，不要写入代码、Manifest、README 或提交记录。

### 官方默认集的发布

官方扩展不是「某个租户的扩展」，但它和第三方扩展走**同一条**链路：租户发布 → 上架（listing）→ 审核 → 装配。

```bash
APPTHEN_TOKEN="..." pnpm exec appthen-extension publish \
  --server http://127.0.0.1:1626 \
  --tenant <运营租户Id> \
  --tag stable
```

- 发布只写该租户的扩展记录，**不等于所有租户可见**；要全租户生效必须补一条市场条目并过审，再进装配清单（`assembly add`）。
- 装配后的租户接线只有两种：**装配（虚拟，跟随平台更新）** 与 **接管（已物化，脱离平台更新）**。接管后平台再发新版，该租户**不会**自动升级。

### 官方装配清单维护

```bash
pnpm exec appthen-extension assembly list --server <url> --token <token>
pnpm exec appthen-extension assembly add acme.example --note "平台自带" --server <url> --token <token>
pnpm exec appthen-extension assembly set acme.example --enabled false --server <url> --token <token>
pnpm exec appthen-extension assembly remove acme.example --server <url> --token <token>
```

`set --enabled false` 是**下线**（保留记录、停用装配），`remove` 是**移除**（该扩展不再自动出现在新租户里）。生产环境优先用 `set --enabled false`，可回滚。

### 离线包安装（不走市场）

```bash
APPTHEN_TOKEN="..." pnpm exec appthen-extension install \
  .appthen/packages/acme.example-0.1.0.appthen-extension.json \
  --server http://127.0.0.1:1626 \
  --tenant "tenant-id"
```

- 适合外包交付、内网批量分发、CI 直装。
- 加 `--workbench <workbenchId>` 只装到单个工作台（隔离路径，默认别用）。
- 离线安装**同样受版本规则约束**：同版本重装不刷新已缓存的产物 URL（见本节首段「产物 URL 形如…」）。

## 11. Definition of Done

提交扩展前必须满足：

- `pnpm doctor` 通过。
- `pnpm validate` 通过且无重复扩展 ID。
- `pnpm test` 通过。
- `pnpm pack` 生成包并包含运行时入口和 integrity。
- 离线 Workbench 可以加载侧边栏和编辑器视图。
- 同一资源重复打开不会产生重复页签。
- 分享链接可以恢复扩展和资源状态。
- 手机和窄平板布局已验证。
- 发布、租户安装、工作台挂载和权限配置已经明确区分。

## 12. 排查

### `appthen-extension: command not found`

通常是工作区尚未安装依赖：

```bash
pnpm install
pnpm doctor
```

### CORS 或 API 请求失败

离线 Workbench 不会自动代理任意业务 API。确认开发服务地址、CORS、认证 Token 和当前租户上下文；不要把本地 API 地址硬编码进扩展。

### 扩展能发布但工作台看不到

检查是否已经安装到租户扩展池，并在目标 Workbench 的应用配置中挂载扩展。发布记录、租户安装和工作台挂载不是同一个动作。

### 扩展按钮闪烁或重复请求

确认扩展没有在每次组件渲染时重复注册能力，`activate` 只注册一次，切换 Workbench 面板时复用已有实例。

### 本地调试加入后扩展面板空白或无入口

本地调试（`pnpm serve` → 扩展管理「本地调试」→ 加入工作台）依赖 serve 清单透传 manifest 的 `runtime` 字段。两种情况会出现空白或无入口：

- 声明是旧清单时期加入的，缺少 `runtime`：在「本地调试」面板中移除后重新加入，声明即带上最新 `runtime`；
- 扩展本身是能力型扩展（无 `sidebarViewId`），本就不该有入口：属于预期行为，见 §5「能力型扩展」。

### 修改 manifest 后 serve 不生效

`pnpm serve` 的 watch 只监听源码变更，不监听 `manifest.json`。修改 manifest（尤其是 `runtime` 字段）后必须重启 serve，再到扩展管理「本地调试」中移除并重新加入该扩展，新声明才会反映更新后的 `runtime`。

### 会话里 agent 看不到扩展的卡片 / 资源 / 工具

先确认扩展已安装且未被收权（能力面有闸门），再用「提示词自查法」验证声明是否进了 overlay：在会话里 @ 数字成员，问它 system prompt 里有没有 Extension Cards / Extension Resources 段、列出 templateId / uriTemplate。改了 manifest 不一定对已有会话立即生效——安装快照与自动重建/新建会话的刷新语义见 [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) §5。
