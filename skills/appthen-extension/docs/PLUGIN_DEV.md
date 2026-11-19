# AppThen 扩展开发规范

这是 AppThen Workbench 外部扩展的详细规范。Agent 开发任务优先加载 `skills/appthen-extension/SKILL.md`，再按需查阅本文档；扩展开发应使用离线扩展工作区和稳定扩展契约 v1，不再使用旧的 `src/modules` 插件流程。

**不知道先看哪篇**：从 [INDEX.md](INDEX.md)（场景路由表）进。接自有后端（换票 / 多身份）见 [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md)。

宿主或扩展变更后的回归验收，以 [SKILL.md](../SKILL.md) 的 **Completion Checklist** 加本文 §10 的五道门为准（发布 / 安装 / 挂载是三个独立动作）。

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

## 7. 路由和页签

扩展视图必须使用稳定 `routeKey`。页签的 `props` 只能包含可序列化数据；同一个逻辑资源必须使用稳定 `key`，避免重复页签。

页签标题三层，优先级 `setTitle > titleFor(props) > 静态 title > viewId 末段`：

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

## 9. Dialog、Drawer 和沙箱

- Dialog 用于确认、创建、编辑和权限变更等聚焦任务。
- Drawer 用于详情、筛选、分享和配置等上下文任务。
- 优先从 `@appthen/vibe-workspace/overlay` 引入共享组件。
- 基础 UI 从 `@appthen/vibe-workspace/ui` 引入 `Workbench` 前缀组件；不要从 `src/components/ui` 或其他宿主内部路径导入。
- 面向 Coding 风格的企业协作扩展可从 `@appthen/vibe-workspace/coding-kit` 引入 `Coding*` primitives/patterns，并同时引入 `@appthen/vibe-workspace/styles.css`，在业务根节点使用 `.coding-kit`。
- 公共组件、模板和验证标准以 [`UI-CONTRACT.md`](UI-CONTRACT.md) 为准，Workbench Kit 负责提供可运行示例。
- 控件高度吃平台默认档：Button/Input/Select 默认 32px（工作台密集 UI 尺度，平台 Chrome 为 28px），需要更大时显式 `size="lg"`（40px）。不要在扩展 CSS 里写全局控件高度覆盖；完整尺度体系与主题变量规则见 [`UI-CONTRACT.md`](UI-CONTRACT.md)。
- `WorkbenchDrawerContent side="right"` 在桌面端从右侧打开，在移动端默认切换为底部半屏；只有确有需要时才通过 `mobileSide` 覆盖方向。
- 抽屉内容区使用 `min-h-0 flex-1 overflow-y-auto`，标题和操作区保持 `shrink-0`，避免内容挤出边界。
- 表单字段组和操作按钮组必须显式使用 `gap-2` / `gap-3` / `gap-4`；不要依赖相邻元素默认产生间距。
- 输入、选择器和按钮必须具备 `min-width: 0`、`max-width: 100%` 等收缩约束，不能溢出弹窗或抽屉。
- 复杂完整页面使用编辑器页签，不要塞进 Dialog 或侧边栏。
- `remoteHtml` 和 iframe sandbox 仍是实验性能力，不属于稳定 v1 默认模式。

### UI/UX Review Checklist

其他 agent 复盘已有扩展时，至少逐项检查：

1. 桌面、窄平板和手机是否分别验证过，而不是只缩放桌面截图。
2. 多栏页面是否遵循“导航抽屉 -> 列表 -> 全屏详情”，没有把详情追加到列表底部。
3. 返回列表后筛选、搜索、选中项和滚动位置是否保持；禁止用高频 `scroll` 监听实现。
4. Dialog/Drawer 是否使用共享 Overlay，标题、内容滚动区、Footer 是否有稳定布局。
5. 表单控件和按钮是否有明确间距，长文本和输入框是否不会溢出。
6. 同一资源重复打开是否只产生一个稳定页签，路由能否恢复扩展和资源状态。
7. 侧边栏图标、主题、空状态、加载状态和错误状态是否符合 Workbench token。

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
   ⚠️ 白名单是**逐字**匹配账号库里的 `providerAccountKey`，不是匹配手机号本身。平台侧的实际判定
   （`src/modules/subject-directory/guards/platform-admin.guard.ts`）是：按 `(tenantId, subjectId)`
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
