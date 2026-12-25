# 文档索引（唯一入口）

> **为什么有这张表**：AppThen **不提供对外开放的文档系统**。第三方拿到的是这个技能目录本身，所以「去哪读什么」必须能在目录内自洽闭环——本表就是那条链路。
>
> 用法：先在 §1 找到你的场景 → 按顺序打开对应文件（全部在本目录内，离线可用）→ 遇到契约级事实（字段 / 路由 / 错误码）时翻 §2 的快照。

---

## 1. 场景 → 该读哪篇

| 你的场景 | 顺序阅读 | 读完你应该能做对的事 |
|---|---|---|
| **完全没接触过，先了解这是什么** | [../SKILL.md](../SKILL.md) → [PLUGIN_DEV.md](PLUGIN_DEV.md) §1–§4 | 知道扩展是什么形态、工作区长什么样、能跑起一个最小扩展 |
| **从零起一个扩展工作区** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §1–§3 ↔ [../examples/extension-workspace/README.md](../examples/extension-workspace/README.md) | `init` 出工作区，`doctor`/`dev` 跑通，知道每个脚本与命令的边界 |
| **把某个业务系统/模块做成扩展** | [PRE-DEV-INTERROGATION.md](PRE-DEV-INTERROGATION.md) → [UI-CONTRACT.md](UI-CONTRACT.md) §7 → [PLUGIN_DEV.md](PLUGIN_DEV.md) §5–§7 | 先出三张清单（质疑/缺口/增量）并带证据，再决定界面，不会做成「入口菜单页」 |
| **列表 / 表格要适配手机和分屏** | [UI-CONTRACT.md](UI-CONTRACT.md) §12 → 范式示例 [../examples/extension-workspace/extensions/reference-crud](../examples/extension-workspace/extensions/reference-crud) | 窄容器下表格退化成卡片列表（`<Table cardMode>` + `TableCell label/cardTitle/cardHidden`），不写 `nth-child` 重排，不靠横向滚动 |
| **详情 / 表单要开抽屉或弹窗** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §9 → [UI-CONTRACT.md](UI-CONTRACT.md) §7.1 → 范式示例 [../examples/extension-workspace/extensions/reference-crud](../examples/extension-workspace/extensions/reference-crud) | 分清「视图抽屉/视图弹窗」与「Dialog/Drawer 原语」：资源详情与复杂表单做成独立视图，用 `presentation: 'overlay' \| 'modal'` 打开，关闭入口归宿主，脏状态用 `setCloseGuard` |
| **写界面 / 排版 / 控件 / 主题** | [UI-CONTRACT.md](UI-CONTRACT.md) → [../references/b2b-ui-ux.md](../references/b2b-ui-ux.md) → [ui-design-quality.md](../references/ui-design-quality.md) → 范式示例 [../examples/extension-workspace/extensions/reference-crud](../examples/extension-workspace/extensions/reference-crud) | 控件尺寸、间距、主题 token、移动端折叠、首屏价值判定全过；字号 ≥12px（§9 硬约束）、CSS 体量是建议信号（§10 归因表）、列表用 Table 必须带 card list（§12） |
| **要做选图 / 拍照 / 看大图 / 播放音频 / 录音 / 转文字** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §6.1 | **统一入口两个出口**：`@appthen/vibe-workspace/host`（`mediaClient` / `appthenRequest`）+ `@appthen/vibe-workspace/voice`（录音 / 播报 / **`transcribeAndSaveVoice` 转写+落库一步** / 听写），**地址与凭据已内置**；有宿主走 native、没宿主 SDK 自动降级，扩展只写一份代码。不要手拼 `window.appthenHost.request`（丢降级）、不要自装 `@appthen/host-sdk`（多一份实例）。另需知道哪个方法在哪个端真的有（「不可用」有四种成因）、怎么探测（握手而非异常）、为什么音频字节不过桥 |
| **想知道自己写的 CSS 是不是太多、字号是不是太小** | 直接跑 `node scripts/audit-ui.mjs <扩展目录>`，再回 [UI-CONTRACT.md](UI-CONTRACT.md) §8/§10 看每行该归谁 | 门禁退出码为 0；CSS 超预算或出现 <12px 字号时，知道该换组件、换原子类还是上提 SDK |
| **把业务接给数字成员（AI 能查/能操作）** | [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) | 五张声明面（连接器/资源/卡片/领域技能/权限）写对，知道平台会自动注入、不要手写提示词 |
| **连接器要按人给 token、按环境给地址（凭证 / 连接器地址 / 一键连接与续期）** | [CREDENTIAL-INTEGRATION.md](CREDENTIAL-INTEGRATION.md) → [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) §2.1 | manifest 只写 `${{secrets.*}}` / `${{connector.<appId>.baseUrl}}`；凭证按人（identityMode 三档：创建者 / 成员自己 / 本次触发者）；地址三层归属（账号变量 > 团队登记 > 服务商注册）；本机调试填账号地址，云端容器不能用 127.0.0.1 |
| **你是第三方 SaaS，要给 AppThen 的成员提供 MCP 连接器（登记地址 / 换票）** | [CREDENTIAL-INTEGRATION.md](CREDENTIAL-INTEGRATION.md) §3.1 → `appthen-platform-sdk` 技能（换 app token） | 用带 `platformId` 的应用 token 调 `POST /open-platform/connector/register` 登记一次，全平台租户共用；换域名改这一处，不用改扩展、不用发版 |
| **把一条作业流程固化成可执行步骤（顺序 / 状态 / 人工确认门）** | [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) §2.6 | 分清 MCP / skill / SOP 的分工；能发布 SOP（`POST /marketplace/sops/publish`）、用角色 `sopRefs` 交付，并按剧本验收 |
| **扩展要读你自己的后端数据（员工身份透传）** | [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md) | 换票链路、`/identity/me` 验真、多身份切换、CORS 与安全红线 |
| **你的 SaaS 要批量为租户开通/同步成员/发通知** | `appthen-platform-sdk` 技能（随 `@appthen/sdk-node` 包分发：`node_modules/@appthen/sdk-node/skills/appthen-platform-sdk/SKILL.md`）→ [contracts/service-provider-platform-api.md](contracts/service-provider-platform-api.md) | 分清「用户身份」与「服务商身份」，不会把 AK/SK 放进前端 |
| **要把业务指标挂到团队画布（部门 / 成员 / 小组）** | [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) §2.7 → `appthen-platform-sdk` 技能「指标推送」 | 先在 manifest 声明 `capabilities.metrics` 并安装 / 升级；后端用 tenant app AK/SK 调 `client.metrics.push()`，`source` 自动取 appId。不要用服务商 platform token，也不要把 secret 放前端 |
| **要给租户发通知 / 消息卡片** | `appthen-platform-sdk` 技能「触达（notify）」段 → [contracts/service-provider-platform-api.md](contracts/service-provider-platform-api.md) | `kind` 只用 text/card/resource；跨租户只能发内联卡（按钮带 `url`）；系统/机器人代发声明 `sender.ontology='system'`，真人代发别声明 |
| **发布 / 审核 / 安装 / 挂载** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §10 → [../SKILL.md](../SKILL.md) §7 | 明白这是**五道门不代表一个动作**；改字节必须升版本；审核方要先约好 |
| **选获得方式（公开 / 授权）、扩展被工作台引用** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §10「获得方式」「工作台引用扩展的规则」 | 知道授权型免审核、授权在安装时决定；工作台上架会做引用完整性检查 |
| **把工作台交付给别的团队（代装）** | `appthen-platform-sdk` 技能「代装工作台」→ [contracts/service-provider-platform-api.md](contracts/service-provider-platform-api.md) §4.3 | 用 `installWorkbench` 一次完成授权 + 依赖 + 安装，知道依赖的获得方式规则 |
| **发布返回 200 但市场里看不到** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §10 第 2–3 步 | 检查是否走了 listing 正门、`resourceId === appId`、是否还停在 `draft` |
| **审核永远 403** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §10 白名单段 + [../SKILL.md](../SKILL.md) §7 | 白名单逐字匹配 `providerAccountKey`；用 `admin-status` 自检 `reason=configured` |
| **本地调试面板空白 / 改了 manifest 不生效** | [PLUGIN_DEV.md](PLUGIN_DEV.md) §12 | 知道 serve 不监听 manifest、要移除后重新加入；能力型扩展本就无入口 |
| **图标怎么做** | [../references/extension-icon-spec.md](../references/extension-icon-spec.md) | viewBox 24、图形占画布 ≥75%、currentColor、无背景块 |
| **要给接手的人交接** | [../examples/extension-workspace/AGENTS.md](../examples/extension-workspace/AGENTS.md) | 四条工作纪律 + 禁止清单（宿主内部 API、手拼 URL、弹窗塞整页） |

---

## 2. 平台契约快照（只读，别在这里改）

这两份是随技能分发的**对外契约快照**，为的是让第三方不用访问任何内部文档系统也能看到字段级契约。

| 文件 | 讲什么 | 什么时候必读 | 快照基线 |
|---|---|---|---|
| [contracts/identity-tenant-contract.md](contracts/identity-tenant-contract.md) | 身份与租户模型：`/identity/me`、`/identity/tenants`、`/identity/switch-tenant`、`subjectContext`、compat 字段边界 | 做 [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md) 的形态 B 时 | `95fc4a8` · 2026-09-09 |
| [contracts/service-provider-platform-api.md](contracts/service-provider-platform-api.md) | 服务商（代运营）：AK/SK → platform token、scopes、grant 状态机、`loginIdentifiers`、`identityLabel`、错误码 | 做形态 C（`@appthen/sdk-node`）时 | `0a9e903` · 2026-10-12 |

**快照纪律**：若实际 API 行为与快照不一致，**以实际行为为准**，并把差异反馈给平台方更新「快照 + 本表」。不要在分发包里自行补结论——用法类判断写进上面的教程文档。

**字段级契约单一落点**：能力 / 视图 API（`registerEditorView`、`ctx.views.*`、badge、链接等）的字段说明与代码样例只写在 `PLUGIN_DEV.md`（视图相关见 §7、浮层见 §9）。**媒体与语音能力（选图 / 拍照 / 看图 / 播放 / 录音 / 转写 / 听写）的按端矩阵、统一入口（`ctx.host`（npm `@appthen/host-sdk` 全量透传）与 `@appthen/vibe-workspace/host` / `@appthen/vibe-workspace/voice`，看图用 `ctx.ui.openImagePreview`，组件里用 `@appthen/vibe-workspace/host` 的 `openImagePreview`）、入参出参与坑清单也只写在 `PLUGIN_DEV.md` §6.1**，字段与默认值以当前安装的 `@appthen/vibe-workspace/host`、`@appthen/vibe-workspace/voice` 类型声明和运行时报错为准；`SKILL.md` 只保留路由与一句结论，其他文档复制字段视为文档缺陷——两份手抄必然漂移。 **连接器凭证与地址（`${{secrets.*}}`、`${{connector.<appId>.baseUrl}}`、identityMode 三档、地址三层归属与相关接口）的字段、样例与排错只写在 `CREDENTIAL-INTEGRATION.md`**，`AGENT-INTEGRATION.md` 与 `SKILL.md` 只保留路由与一句结论。

---

## 3. 本目录文件清单（一句话职责）

```text
skills/appthen-extension/
├── SKILL.md                       # 触发描述 + 主流程（先读这个）
├── docs/
│   ├── INDEX.md                   # ← 本文件：场景路由表
│   ├── PLUGIN_DEV.md              # 稳定契约 v1：工作区 / manifest / 命令 / 发布五道门
│   ├── UI-CONTRACT.md             # 视觉与容器强制契约（尺寸、间距、主题、首屏价值）
│   ├── AGENT-INTEGRATION.md       # 扩展 ↔ 数字成员：五张声明面 + SOP 驱动流程 + 端到端验收
│   ├── CREDENTIAL-INTEGRATION.md  # 连接器凭证与地址：占位符 / 三档身份 / 三层地址归属 / 一键连接与续期
│   ├── PRE-DEV-INTERROGATION.md   # 立项前拷问审查：三张清单 + A/B/C 成本分级
│   ├── BACKEND-INTEGRATION.md     # 自有后端接入：换票 / 多身份 / CORS / 安全红线
│   └── contracts/                 # 平台契约只读快照（见 §2）
├── references/
│   ├── b2b-ui-ux.md               # B2B / 数据密集型场景的结构与视觉范式
│   └── extension-icon-spec.md     # 图标规范
└── examples/extension-workspace/  # 可跑样板工作区（含 AGENTS.md / README.md）
```

---

## 4. 覆盖边界的诚实说明

- **扩展契约以本技能为准**：当前稳定入口是 `export activate(ctx)` + `ctx.capabilities.registerSidebarView/registerEditorView`，外部扩展**禁止**使用 `registerMainView`。看到旧版对象导出示例时，按本技能的稳定契约改。
- 本技能**不覆盖** AppThen 应用引擎（VFS 页面/组件）；那部分见 `appthen-application` 技能。
- 如果某条链在本目录内走不通（链接指向缺失文件、或与平台实现冲突），这属于**技能缺陷**，请按「场景 → 文件 → 结论」记一条反馈给平台方，不要自己脑补补丁。
