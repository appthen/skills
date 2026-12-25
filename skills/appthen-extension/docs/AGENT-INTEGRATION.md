# Agent 集成：把业务接给数字成员（人 ↔ agent ↔ 业务）

这是 [SKILL.md](../SKILL.md) 的配套规范：扩展做完界面之后，如何把**业务能力**接给会话里的数字成员（AI Agent），让用户在群聊里 @ 它即可查数据、发卡片、点开视图。

基线结构：manifest 声明能力 → React 卡片组件渲染结果 → 服务端 MCP 提供业务工具。下文给最小可运行骨架，按你的业务替换命名与数据结构。

## 0. 心智模型

```
扩展 manifest 声明能力（capabilities.*）
   └─► 平台安装快照 ──► capabilityOverlay（按成员聚合）
          ├─► daemon：systemPrompt 自动追加「Extension Resources / Extension Cards / Extension Skills」段
          ├─► daemon：mcpServers 直连注入（含 toolApproval 审批声明）
          └─► 会话 UI：卡片渲染 / 资源 chip / openView 跳转
用户在会话 @ 数字成员 ──► agent 按提示词与工具干活 ──► 回卡 / 回资源链接 / 文字
```

你只负责：**声明能力 + 提供后端 MCP server + 写卡片组件（可选）+ 验收**。
提示词组装、工具注入、审批卡、凭证解引用全部由平台/daemon 自动完成——**不要手写给 agent 的提示词**。

**SOP 不在上面这张图里**：它不通过 manifest 声明，而是一份独立定义，由角色
`agentConfig.sopRefs` / 成员 `agentProfile.sopRefs` 引用，再以平台内置的 `sop` MCP server 注入运行时。
同团队自用直接保存本地定义即可；只有跨团队分发时才发布成市场条目并随角色安装物化。
需要「固定顺序 + 状态 + 人工确认 + 可回查」时读 §2.6。

## 1. 五张声明面速查（manifest.capabilities.*）

| 声明 | 干什么 | agent 侧怎么消费 | 关键约束 |
|---|---|---|---|
| `mcpServers[]` | 连你自己的业务 MCP server（读写业务数据） | daemon 直连；工具进 agent 工具列表；写工具可强制审批 | 需在该成员的**有效能力集**内；鉴权/租户由你的 server 自证 |
| `resources[]` | 业务对象资源（客户、订单、样品…） | ①@ 提及候选 ②会话内资源链接（chip → openView）③conversation-mcp `resources/read` | `openView.viewId` 必须是本扩展已注册的 Editor 视图 |
| `cardTemplates[]` | 消息卡片（react 组件卡 / adaptive-card） | agent 回发 `kind=card`；宿主把卡渲染进会话消息行 | react 组件必须是扩展入口**顶层导出** |
| `skills[]` | 领域技能（操作手册/口径），打包时固化 SKILL.md 内容 | 注入「Extension Skills」段，按需引用 | 内容是写给 agent 的，精炼、可执行 |
| `permissions[]` | 安装确认弹窗展示的能力说明 | —（面向人） | 与"成员有效能力集"是两回事 |

> **SOP 不是第六张声明面**：manifest 里没有 `sop` 字段。本租户定义由 `POST /sop/definitions` 保存；
> 跨团队交付时才发布成市场条目。两种路径都由角色 / 成员 `sopRefs` 引用；详见 §2.6。

> `capabilities.metrics` 也不在五张声明面里：它不注入 agent，而是把业务指标挂到团队画布，见 §2.7。

另外两条**前端轨**（按需，不要与上面混）：`mcp.frontendTools`（跑在扩展里的前端工具）与 `mcp.uiResources`（MCP Apps，工具结果渲染 UI）——见 §6。

## 2. 详细契约

### 2.1 mcpServers —— 让 agent 能读写业务数据（核心）

样例（CRM 摘录）：

```json
"capabilities": {
  "permissions": [
    { "name": "CRM 连接器", "description": "允许 daemon 直连本租户 CRM（MCP 协议）server，读写客户数据；写工具需平台审批后执行" }
  ],
  "mcpServers": [
    {
      "serverId": "sci-crm-mcp",
      "label": "客户管理",
      "transport": "http",
      "url": "http://127.0.0.1:8002/mcp",
      "auth": "static-header",
      "headers": {
        "Authorization": "Bearer ${{secrets.crm.token}}",
        "X-Tenant-Id": "${{subject.tenantId}}"
      },
      "tools": ["crm_query_customers", "crm_get_customer", "crm_create_customer", "…"],
      "requiresConfirmationTools": ["crm_create_customer", "crm_update_customer", "crm_archive_customers"]
    }
  ]
}
```

要点：

- `serverId` 是注入 key 与审批配置的锚点；`url` / `headers` / `env` 的值可含 `${{ns.key}}` 占位符：
  - `${{secrets.*}}`：daemon 在调用前向平台 `credentials/resolve` 解引用（值只存密文、不进日志）。**默认档（`subjectRef`）凭证写在该成员的「创建者」主体名下**（工作台「凭证」；`<appId>` 与占位符命名空间一致，如 `secrets.lims.token` → `lims`）；写在该数字成员自己名下只有 `identityMode=self` 时才生效——与下方「调用身份三档」一致。凭证怎么写、在哪填、谁能看，见 [CREDENTIAL-INTEGRATION.md](CREDENTIAL-INTEGRATION.md) §2。
  - `${{subject.*}}`：平台侧解析（如 `subject.tenantId` 注入你的租户头）。
  - `${{connector.<appId>.baseUrl}}`：**连接器地址**（不是密钥），平台在组装 overlay 时解析。
    多租户下同一个扩展会被不同客户安装，各自的实例地址不同，所以**域名不要写死在 url 里**：

    ```json
    { "serverId": "sci-lims-mcp", "transport": "http",
      "url": "${{connector.lims.baseUrl}}/mcp/staff/lims" }
    ```

    `<appId>` 与凭证同口径（`secrets.lims.token` → `lims`）。
    优先级：**账号地址变量 > 团队登记 > 服务商注册**——服务商注册一次全平台共用（换域名不用改扩展、不用发版）；团队管理员可覆盖本团队地址（私有化 / 独立部署）；个人可只给自己的账号填（本机调试，如 `http://127.0.0.1:8002`）。
    三层都没有时**这条 server 整条不注入**（不会把字面量当 URL 发出去），回执写 `endpointMissingReason`（`unregistered` / 云端容器里的 `cloud_loopback`）。写法、接口与排错见 [CREDENTIAL-INTEGRATION.md](CREDENTIAL-INTEGRATION.md) §3。
- **传输/鉴权首期形态受限**：平台当前只注入 `transport: "http"` + `auth: "none" | "static-header"`；`auth: "oauth"` 与 `transport: "stdio-proxy"` 会被跳过（不注入、不报错），按这两类声明会静默失效——接入前先确认形态。
- **你的 MCP server 必须自证安全**：自行校验 token、按租户头显式过滤；未配 token 建议 fail-closed（整体关闭 + 结构化错误，便于定位）。
- `requiresConfirmationTools`：即使会话是 auto-allow，被列出的工具也会**强制出审批卡**（用户在会话里点「允许/拒绝」）。
- **调用身份三档**（成员侧 `identityMode`，key 用注册表 id）：默认 `subjectRef`=成员创建者凭证；`self`=成员自己；`triggerer`=本次触发者。默认档下，把凭证写在与成员创建者一致的主体上最省心。
- **改 `mcpServers` 声明（url/headers/审批清单）或改凭证会自动生效**：两者的修订号已进 `configFingerprint`——下一条消息触发会话重建（N7 刷新链），无需手工清会话。注意**仅 `mcpServers` 与凭证进指纹**；`resources` / `cardTemplates` / `skills` 的声明改动不在此列（见 §5）。

后端实现建议（"人做的 AI 也做、行为一致"）：HTTP controller 与 MCP tools 调**同一份 service**；工具返回结构化错误而不是抛栈。

### 2.2 resources —— 业务对象（可 @、可点开、可读）

样例：

```json
"capabilities": {
  "resources": [
    {
      "resourceId": "acme.customer-management/customer",
      "uriTemplate": "crm://customers/{customerId}",
      "name": "客户",
      "description": "CRM 客户资源：可 @ 引用、消息可点开、agent 可经 resources/read 读取",
      "mimeType": "application/json",
      "cardTemplateId": "acme.customer-management/customer-card",
      "openView": { "viewId": "editor.acme.customer-management.list", "params": ["customerId"] },
      "sample": { "customerId": "1", "name": "示例机构客户" }
    }
  ]
}
```

要点：

- **三个消费面**：①@ 提及菜单（用 `name`）；②agent 回复里内联实例 URI → 会话渲染为可点资源 chip → 点击按 `openView` 跳扩展视图；③资源读取。注意区分两条读链路：conversation-hub MCP 的 `resources/read` **当前返回声明里的 `sample`**；**你自己的 MCP server**（`mcpServers[]`）的 `resources/read` 才能读到真实业务数据。真实数据请走后者。
- `openView.viewId` 必须是本扩展 `registerEditorView` 注册过的 id；`params` 列出"从 uriTemplate 取哪些参数传给页面"（参数以视图 props 传入，视图按需消费）。
- `cardTemplateId` 把资源绑定到一张卡（必须指向同 manifest 已声明的 `cardTemplates[].templateId`）——"资源出现即出绑定卡"的复用基础。
- `sample` 要有代表性（面板预览与兜底都会用它），**不要放敏感数据**。
- **chip 上显示的是谁的名字，取决于你返回了什么**：消息里的资源 chip 用落库的
  `displaySnapshot` 渲染；MCP 工具只回 `customerId: 72`、不带可读名，会话里就会
  长成「客户72」——用户看到的是内部编号，不是客户名。工具返回值里带上 `name` /
  `title`（服务端 resolve 时优先用快照名），这条对卡片标题同样成立。
- **点开资源一律落工作区视图**：`openView.viewId` 必须指向本扩展
  `registerEditorView` 注册过的视图；资源 chip / markdown 链接不是弹窗入口。
  需要「点行看详情」的辅助场景才用抽屉（`presentation: 'overlay'`），别把资源
  引用接到 Dialog 上——手机上没法退回，也没法同时比对两条记录。

#### 2.2.1 资源接入「六件套」（缺一不可）

目标：同一个业务对象，在**消息 chip、人类点击、agent `resources/read`、
聊天输入框「＋」选择**四处，都是**同一个 URI、同一条数据权限**。
少做任何一件，就会出现"人能看到、agent 读不到"或"选出来点不开"。

| # | 落点 | 必须做到 |
|---|---|---|
| 1 | 服务端资源定义 | 业务模块注册数据源，声明 `resourceCode`、**对外规范 `publicUriTemplate`**、`uriIdField`、`openIdField` |
| 2 | manifest `capabilities.resources` | `uriTemplate` 与服务端**逐字一致**；`openView.viewId` 是本扩展已注册的视图；`params` 列全 |
| 3 | 数据面 | 列表/回显只走服务端统一接口（如 SCI `/admin/resource-provider/list|resolve`），扩展不直连业务表、不拼 URI |
| 4 | 聊天选择器 | `activate` 时 `ctx.resources.registerProvider(resourceCode, provider)`，提供 `recent` / `list` / `resolve` |
| 5 | 点开 | provider 返回的 `item.uri` 原样透传；点击后视图能按 `params` 定位到这一条 |
| 6 | agent 写能力 | 需要 agent 改数据时，`mcpServers[]` 声明工具 + `requiresConfirmationTools` 列写工具 |

**URI 口径（强制）**：

- scheme 由你按领域定义（`crm://`、`lims://`），**不要用 `appthen://` 作为对外 URI**；
  `appthen://` 只是平台目录注册器的内部投影。
- 业务资源 URI 一律带 `{org}`：`lims://{org}/samples/{sampleNo}`、
  `crm://{org}/customers/{customerId}`、`lims://{org}/research_order/{id}`。
  `{org}` 是**租户路由段**，只用于把引用送到正确租户上下文，**不授予权限**；
  读取仍按当前登录用户 + 当前租户校验。跨租户复制时，收件人租户没有声明就退化为内联卡。
- 落库只存 `resourceCode + resourceId + displaySnapshot`，**不存 uri**（含租户，复制会串）。
- 资源 id 用**业务单号**（如样品 `sampleNo`）时，服务端要同时接受历史数字 id。

**聊天选择器 provider 契约**：

```ts
// activate(ctx) 内注册；返回 disposer
ctx.resources.registerProvider('lims.sample', {
  appId: 'acme.lims',
  label: '样品管理',        // 「＋」一级菜单
  resourceLabel: '样品',    // 二级选择器标题
  filters: [{ key: 'status', label: '样品状态', values: [...] }],
  // 「最近」= 当前用户可见范围内最新更新/创建，不能省
  recent: (limit, signal) => fetchList({ pageSize: limit }, signal),
  // 搜索 + 「全部」：宿主抽屉负责分页 UI
  list: (query, signal) => fetchList(query, signal),
  // 消息里已有引用回显
  resolve: (ids, signal) => fetchResolve(ids, signal),
});
```

- provider 返回的 `items[].uri` 必须是服务端给的值；扩展**禁止**自行拼接。
- 缺 `recent` → 宿主不显示「最近」；缺 `filters` → 没有筛选条。
- `list` 的 `query.filter` 是简单键值；服务端数据源要兼容它与管理端高级筛选数组。

### 2.3 cardTemplates —— 消息卡片

样例（react 轨道）：

```json
"capabilities": {
  "cardTemplates": [
    {
      "templateId": "acme.customer-management/customer-card",
      "format": "react",
      "version": "1.0.0",
      "componentId": "CustomerCard",
      "dataSchema": {
        "type": "object",
        "required": ["customerId", "name"],
        "properties": {
          "variant": { "type": "string", "enum": ["compact", "standard", "action"], "description": "卡片形态：compact 快速分享 / standard 默认 / action 有明确下一步时用" },
          "name": { "type": "string", "description": "客户名称（机构全称）" },
          "latestActivity": { "type": "string", "description": "最近跟进的业务语句，如『已发送方案，待确认预算』；无数据时如实写「暂无跟进」" }
        }
      }
    }
  ]
}
```

组件骨架（`src/components/CustomerCard.tsx` + 入口顶层导出）：

```tsx
// 入口：export { CustomerCard } from './components/CustomerCard';
export function CustomerCard({ data, onAction, context }: {
  data: Record<string, any>;
  onAction?: (action: unknown) => void;
  context?: Record<string, any>;
}) {
  return (
    <div>
      {/* 卡本体：只画内容；外壳（会话消息行容器）由宿主接管 */}
      <button onClick={() => onAction?.({ type: 'Action.Submit', data: { action: 'open', customerId: data.customerId } })}>
        查看客户
      </button>
    </div>
  );
}
```

规则：

- **react 组件必须是扩展入口的顶层导出**：`export { CustomerCard } from './components/CustomerCard';`——宿主按 `sourceExtensionId + componentId` 解析，深层导出找不到。
- 组件契约 `{ data, onAction, context }`；`onAction` 提交 `{ type:'Action.Submit', data:{…} }`。渲染壳（会话流里的消息行容器）由宿主接管，组件只画卡本体。
- **`dataSchema` 是写给 agent 的填充说明**：字段 `description` 要直接指导填值，并写明空值降级原则（**如实降级为「— / 未安排」等占位，禁止编造**）。平台会把模板 + dataSchema 自动拼进 agent 的 systemPrompt「Extension Cards」段。
- agent 回发契约（平台已自动教）：`hub.sendMessage` content = `{ kind:'card', cardTemplate:{ templateId, data } }`。
- 卡内动作（`Action.Submit`）当前分发给**扩展注册的前端工具 handler**（`mcp.frontendTools[].handlerRef` + `ctx.capabilities.registerFrontendToolHandler`）；未注册 handler 时动作会被静默忽略（`handled:false`，无网络请求、无报错）。消费方只看 `frontendTools` 是否注册：`frontendTools` 为空即无消费方，而 `mcp.enabled:false` 本身**不会**自动禁用前端工具，别把它当成平台侧闸门。需要点卡有反馈时：注册 handler，或把动作目的做成资源 `openView`（平台原生消费在推进中，落地前不要依赖）。
- adaptive-card 轨道：`format:"adaptive-card"` + 内联 `template` JSON，适合轻量卡；对复杂度/美观度要求高时优先 react + 共享组件体系。

#### 卡动作是「人对 agent 说了一句话」

卡片上的 `Action.Submit` 由扩展注册的前端工具 handler 消费，语义是**把人的一次
选择送回给 agent**，由 agent 决定下一句说什么。扩展不要在这条链路上自己拼一条
以人的身份发出的文本消息——那会在会话里长出两个气泡（人「点了按钮」+ agent 再说
一遍），也把「谁做的决定」记到了错的身份上。平台已经把动作回执记成内部记录
（不在正文里显示成人发的气泡）；扩展侧只需要回传结构化结果。

### 2.4 skills —— 领域技能

```json
"capabilities": {
  "skills": [
    { "skillId": "acme.crm/playbook", "name": "CRM 客户运营口径", "description": "客户等级/状态口径与跟进话术", "artifactPath": "skills/playbook" }
  ]
}
```

- `artifactPath` 指向扩展包内 SKILL.md 所在目录；**`content` 不用手写**——打包时由 extension-dev 从 `artifactPath/SKILL.md` 读取注入，随安装快照固化。
- agent 侧注入为 systemPrompt「Extension Skills」段（标题 + 正文）。写"怎么干"的口径、术语表、禁用事项。

#### 领域技能里到底写什么

结构就五段，照 `acme.customer-management/skills/customer-assistant/SKILL.md` 抄：
**你是谁 → 能用哪些工具 → 硬规则 → 口径（业务字典）→ 答复模板**。
`mcpServers` 只告诉模型「有哪些函数」，判断力全在技能里；技能写含糊了，模型就会自己补，
补出来的是编造的时长、金额和一句「已完成」。

硬规则这一组是从事故里长出来的，业务写操作基本都该有：

- **先查后写**：写之前先查，确认 ID 就是这一家；重名或多条命中时把候选列给人选，不要自己挑一个。
- **写前复述、等一句明确的话**：把要落库的内容（哪条记录、改什么、结果）列出来，停下等人回
  「确认 / 可以 / 记吧」。这一轮没等到就不许调写工具；查询不受此限。一句话里同时给了查和写，
  也走「先查 → 问 → 写」。
- **只写事实**：内容只能是用户明确说过的，不补通话时长、客户承诺、预算数字、下次计划。
- **工具返回前不说已完成**：只有返回 `created:true` / `updated:true` 并带出 ID 才能说「已录入」；
  报错照原话摘要，再给下一步。
- **一条记录一件事**：多客户、多件事分开写，不要合并成一条再靠正文罗列。
- **归属不猜**：`ownerId` 不传就是当前凭证本人；要转给别人用专门工具，并明确说转给谁。
- **提到具体对象就附引用**，用户要卡片时才发卡片消息（见 §4.5）。

「写前复述 + 等人回一句明确的确认」不是客气话，它现在是真正生效的那道闸门：`requiresConfirmationTools`
的出卡取决于 provider 是否真的上报审批请求，问答器上对 MCP 工具曾经不上报（问题池「reasonix 对 MCP 工具
不产生 permission_requested」仍未关）。别把安全只押在声明的审批清单上——声明该配的照配，技能里的复述
和等待不能省。

「口径」段放业务字典：枚举值、编码与中文名的对应、哪些值**当前没有字典**（CRM 的跟进方式只有
到访 / 电话 / 微信三种，用户说「邮件」就先问归到哪一类）。**写工具的枚举直接取业务服务的字典**，
扩展自己另起一套取值，人在界面上看到的和 agent 写进去的会互不认，而且这种错是静默的。

「答复模板」段只管表达：讲业务结果和下一步，**不要教模型念工具名和原始返回值**
（`crm_update_customer`、`created:true` 这种）。运行时协议已经加了这条口径，但技能里的模板是最贴近
业务的示范，写反了会把模型拽回去。

技能内容会随安装快照固化：**改 SKILL.md 也要发新版本并重新安装**才生效，改完不重发等于没改。

### 2.5 permissions —— 能力说明

- 安装确认弹窗向用户展示；平台注册为 `extension:<appId>:invoke` 权限点并自动授权，管理员可收紧。
- 注意这是**面向人**的说明；"成员能不能用某条连接器"由有效能力集闸门（注册表启用 ∩ 未被 `disabledCapabilityIds` 收权）决定。

### 2.6 SOP 驱动流程（不是 manifest 的第六张声明面）

一句话选型：**MCP 回答「能干哪些原子操作」，skill 回答「怎么判断、按什么口径」，SOP 回答「按什么顺序干、哪一步必须人确认、状态和审计存在哪」。**

先别急着加 SOP：一次查询、一次写入，或顺序由模型临场判断就够的业务，只做 MCP（需要口径时再加 skill）。当流程需要**服务端可追踪的执行状态**，并且至少包含固定顺序、幂等、人工确认门、可回查审计中的一项时，才值得引入 SOP。

#### 为什么不能用 skill 代替 SOP

skill 是注入提示词的一段说明书：模型可能跳步、重试，把「用户说可以」当成「已提交」，而且没有服务端状态与审计。需要**顺序、幂等、人工确认、可回查**的流程必须落到 SOP：服务端持有 `run` 状态机，每步一次性 `stepToken`，确认门只认 assignee。

反过来，SOP 也不适合承载开放判断：它是封闭枚举、没有表达式引擎、不能写脚本。需要模型推理的环节用 `agent` 步骤交回运行时 agent。

业务落库、提交、扣款这类不可逆写操作要放在 `tool` 步骤；`agent` 步只做读取后的判断、拟稿或信息整理。这样人工确认门之后执行的是服务端可重试、可幂等的真实写调用，而不是模型在 `agent` 步里自己调 MCP 后说一句“已提交”。

#### 分工表

| 需求 | 放在哪 | 说明 |
|---|---|---|
| 查询/写入业务数据 | `capabilities.mcpServers` + 服务端 MCP 工具 | SOP 的 `tool` 步骤只能引用**服务端 MCP**（`capabilityRef`），禁止绑定 `frontendTools`（浏览器执行） |
| 口径、术语、话术、判断原则 | `capabilities.skills` | 不保证执行顺序、不持有状态 |
| 顺序、状态、幂等、人工确认门 | **SOP 定义**（本租户定义；跨租户分发时才是市场条目） | 由服务端执行器推进；run 可查、可审计 |
| 确认门/运行态展示 | `cardTemplates` / `resources`（可选） | `gate.display.resourceUri` 只允许一个资源 URI，不描述控件 |
| 谁能用哪个 SOP | 角色 `agentConfig.sopRefs` + 成员 `agentProfile.sopRefs` | 运行时取并集去重；空集不下发 sop 工具 |

#### 定义体

SOP 定义字段以作者保存 / 市场发布接口的校验结果为准。最小可运行样例（与 `demo.sample-check@0.2.0` 同构）：

```jsonc
{
  "sopCode": "lims.sample-intake",
  "version": "0.2.0",
  "title": "样品接收",
  "description": "接收样品、读取检测信息，确认后完成登记",
  "whenToUse": "用户要求接收、登记或核对某个样品时",
  "outcome": "一份已确认的样品接收记录",
  "inputs": { "type": "object", "required": ["sampleId"] },
  "entry": "fetch",
  "steps": [
    {
      "id": "fetch",
      "type": "tool",
      "title": "读取样品信息",
      "instruction": "按 sampleId 读取样品与检测信息；查不到时停止并报告，不要补造数据。",
      "expectedOutput": "样品基本信息与检测项目",
      "tool": { "capabilityRef": "mcp--xxxx", "name": "lims_query_samples" },
      "inputMap": { "sampleId": "$.inputs.sampleId" },
      "idempotencyKey": "{runId}:{stepId}",
      "next": { "default": "confirm" }
    },
    {
      "id": "confirm",
      "type": "human_gate",
      "title": "人工确认",
      "gate": {
        "assignee": { "kind": "actor", "subjectId": "$.inputs.ownerId" },
        "expiresIn": "PT24H",
        "allowEdit": false,
        "onApprove": "commit",
        "onReject": "abort",
        "onExpire": "abort"
      }
    },
    {
      "id": "commit",
      "type": "tool",
      "title": "确认后提交接样",
      "instruction": "仅在确认门通过后，把已确认的样品接收信息提交到业务系统。",
      "expectedOutput": "业务系统返回的接样单号",
      "tool": { "capabilityRef": "mcp--xxxx", "name": "lims_commit_sample_intake" },
      "idempotencyKey": "{runId}:{stepId}:{gateVersion}",
      "next": { "default": "done" }
    },
    { "id": "done", "type": "end", "status": "succeeded" }
  ]
}
```

| 元素 | 允许 | 硬约束 |
|---|---|---|
| `type` | `tool` / `agent` / `human_gate` / `end` | `timer` / `webhook` 可声明但未实现，跑到会 `step_type_unimplemented` 并终止 |
| `tool` | `tool.capabilityRef` + `tool.name` + `idempotencyKey` | `tool/agent/timer/webhook` 必须给 `next.default`；幂等键占位符只用 `{runId}/{stepId}/{gateVersion}` |
| 作者字段 | `description` / `whenToUse` / `outcome`；步骤的 `instruction` / `expectedOutput` / `skills` | 都参与定义 hash。它们会进入 `sop.list`、systemPrompt 或 handoff，是模型判断“何时启动、这一步怎么做、交付什么”的主要依据；旧定义可省略，但新 SOP 不应省 |
| `inputMap` | 字面量 / `$.inputs.*` / `$.vars.*` | 禁止函数、表达式、`$.secrets.*` |
| `human_gate` | `assignee.kind='actor'` + `onApprove/onReject/onExpire` | 三个去向必填；`expiresIn` 缺省 `PT24H`；`editablePaths` 只允许 `$.vars.*`；`display` 只允许 `resourceUri` |
| `agent` | 无 `tool` / `gate`；可给 `timeout` | 服务端投递 handoff 并唤醒 agent，agent 用 `sop.advance` 回 `result`；缺省 10 分钟超时 |
| 全局 | `entry` 与所有 `next` 指向已声明步骤 | step id 唯一；从 `entry` 必须可达至少一个 `end` |
| 敏感值 | — | 市场发布时定义体会跨租户可见，明文密钥会被上架闸门拒绝；无论本地还是市场，凭证都放 MCP server 侧（`${SECRET:key}` 只在 MCP 声明里由宿主注入，SOP 的 `inputMap` 不会解引用） |

#### 先选交付路径

| 场景 | 走哪条路 | 是否需要市场 |
|---|---|---|
| 同一个团队 / 租户自用 | `POST /sop/definitions` 保存本地定义，再由角色或成员 `sopRefs` 挂载 | 不需要 |
| 交付给其它租户 | `POST /marketplace/sops/publish` 发布条目，角色依赖它，安装时物化到买家本地 | 需要 |

同租户自用不要先绕市场；市场发布是跨租户分发与依赖冻结机制，不是运行 SOP 的前置条件。

#### 本租户自用：保存本地定义

```http
POST /sop/definitions                 # 作者 / 管理员 JWT；租户取自 token
{ "definitionId": "lims.sample-intake@0.2.0", "definition": { … } }
```

- `definitionId` 可省略；新定义会按 `${sopCode}@${version}` 生成。同 `sopCode + version` 只能原样幂等保存，内容变化必须升 `version`。
- 本地保存复用与市场发布同一套 `validateSopDefinition` 和 canonical hash。保存后立即能在 `GET /sop/definitions`、角色 / 成员 SOP 选择器中看到。
- 本地路径允许纯 `agent` 流程；**只有市场发布**额外要求至少一个 `tool` 步骤和同发布方已发布的 MCP 依赖。
- tool 步仍要引用本租户真实存在的 MCP `capabilityRef`；缺能力时不要靠假 ref 通过保存，运行会失败。

#### 跨团队交付：市场发布

```http
POST /marketplace/sops/publish        # 用户 JWT；发布方租户取自 token
{ "definition": { … }, "name": "样品接收", "distribution": "entitlement" }
```

- `definition` 是唯一内容来源：服务端校验、计算 `definitionHash`、冻结 `capabilityRefs`；调用方不能自带 hash / capabilityRefs。
- `tool.capabilityRef` 必须解析到**同发布方**、`status=published` 的 `type=mcp` 条目；任一未命中直接 400（上了架也装不上）。
- 至少要有一个 `tool` 步骤；纯 `agent` / 纯人工流程不允许上架。
- listing `version` 必须等于 `definition.version`；**同版本号不能换内容**（hash 拦），改定义就升版本。
- `distribution` 缺省 `entitlement`，授权型免审核；`public` 走提交审核。
- **不依赖界面上手编**：团队扩展里的「作业流程（SOP）」页是只读查看；定义由扩展方/交付方作为版本化文件维护，经脚本或接口上架，后续可由内部 Agent 生成新版本。

#### 跨团队交付：角色引用 → 安装物化

角色 `agentConfig.sopRefs` 支持三种声明：`"lims.sample-intake"`、`{ "sopCode": "…" }`、冻结引用 `{ "sourceSopCode", "resourceId", "versionPin" }`。

- 角色上架时解析成冻结引用；引用的 SOP 必须已上架，否则角色上架失败。
- 买家安装角色时：先物化 SOP（写 `sop_definitions`），把 `step.tool.capabilityRef` 改写为买家本地 mcp `capabilityId`，再把角色 `sopRefs[].resourceId` 改写为买家本地 `definitionId`。
- 任一条解析不到 → **整单失败（fail-closed）**，不保留悬空引用。这是有意为之：悬空 SOP 只会在运行时表现为「跑不动但看不出原因」。
- 单独交付也允许：`type:'sop'` 是合法 agent 资源，可单独安装。

#### 运行期

- 角色 ∪ 成员的 `sopRefs` 合并去重；**空集不下发 `sop` MCP**（模型根本看不到工具）。引用未安装/未授权/已下架 → 同样 fail-closed，并把可读原因写进 overlay metadata。
- 下发后平台内置 `sop` MCP server 暴露 6 个工具：`sop.list / sop.start / sop.status / sop.advance / sop.approve / sop.cancel`，运行时回执里显示 `sop · 6 tools`。
- `sop.list`：`agentChannelId` 必填；只返回该通道白名单内的流程，带 `whenToUse / outcome`、步骤方法、期望产出和 `missingSkills`。模型应先 list，再按用户意图决定是否 start。
- `sop.start`：`agentChannelId` 必填（取 `hub.getContext`），用 `sopRef {resourceId|code|version}` 或 `sopResourceId` 定位；不传 `idempotencyKey` 时按会话最新消息幂等。启动前还会校验白名单与必需技能，缺失直接拒绝，不降级执行。
- `tool` 步骤由**服务端**执行并继续推进，agent 不需要（也不应该）逐步调 advance。
- `agent` 步骤：agent 收到 handoff → `sop.status` 读 `stepToken` → 干活 → `sop.advance` 带 `expectedStep + stepToken + result`。`stepToken` 一次性，重复使用 `token_invalid`。
- `human_gate`：停在 `waiting_human`，只有 assignee 能决策；`sop.approve` 需要 `expectedVersion`，版本不符 `version_conflict`；**agent 运行时令牌不能代批**（`gate_requires_user_decision`）。
- 每步审计落 run 历史（`actorSubjectId` / `decision` / `decidedVia` / 时间）；卡片只是 `runView` 的投影，不持有业务真相。

#### 版本与漂移

- **钉 run，不钉安装**：run 启动时快照 `sopRef.version` + 定义体 hash，之后只按快照执行；市场更新不影响进行中的 run。
- 安装侧：角色快照冻结 `versionPin`；升级角色用 `dependencies:'pin'`（按冻结版本对齐）或 `'latest'`（显式刷新到当前发布版）。
- 交付态读 `delivery.sops[]`：`none | missing | version | config`。`version` = 市场有条目更新可升级；`config` = 本地定义版本与安装记录不一致。
- SOP **定义内容的 hash 不直接进扩展 `configFingerprint`**，但角色 / 成员的 `sopRefs`（含版本）会进入成员运行配置：挂载、撤下或升版本会随下一次派发生效。
- 已发布定义不能同版本换内容；升级要发新版本，再让角色依赖刷新到新版。运行中的 `run` 继续按启动时的定义快照执行。

#### 验收剧本（先验本租户，再验跨租户）

**A. 同团队自用（最短闭环）**

1. 先确认 tool 步引用的 MCP 已安装、`capabilityRef` 能在本租户解析。
2. `POST /sop/definitions` 保存定义；`GET /sop/definitions` 能看到同一 `sopCode + version + definitionHash`。
3. 角色或成员勾选该 SOP 并保存。
4. 发一条消息触发下一次派发；运行时回执出现 `sop · 6 tools`，对照成员（无 `sopRefs`）没有 `sop`。
5. 会话里验证：模型先 `sop.list` 认出适用场景 → `sop.start` → tool 步由服务端自动执行 → agent 步按 `instruction` 产出并 `sop.advance` → 确认门只由 assignee 批准 → 终态 `succeeded`。

**B. 跨团队交付**

1. 先把 tool 步骤要用的 MCP 上架（同发布方、已发布）。
2. 发布 SOP：`POST /marketplace/sops/publish`，确认 `status=published`（授权型）或已进入审核。
3. 角色勾选该 SOP 并保存；角色上架/交付时依赖项里能看到 `type:'sop'`。
4. 买家安装角色后：`sop_definitions` 出现本地副本，`tool.capabilityRef` 已改写；角色 `sopRefs[].resourceId` = 本地 `definitionId`。
5. 买家侧再按 A 的第 4–5 步跑运行时与确认门。
6. 升级 SOP 版本后，交付态 `delivery.sops[].drift=version`；用 `dependencies:'latest'` 刷新后归零。
7. 失败即停：不要用一个“看着像”的旧版本定义或伪造 run 来「通过」。使用本地作者 API 保存，不要直接改数据库。

#### SOP 专项坑

| 症状 | 先查 |
|---|---|
| 上架 400：`同发布方没有已发布的 mcp 条目` | `capabilityRef` 是否填 mcp 条目的 `sourceRef.id`；该 MCP 是否已审核发布；发布方租户是否一致 |
| 上架 400：`空流程不允许上架` | 至少一个 `tool` 步骤（纯 `agent` / `human_gate` 不行） |
| 同版本改内容被拒 | 设计如此；升 `version` 再发 |
| 安装失败：`SOP tool 步骤…未解析到买家本地能力` | MCP 依赖没有一起装/授权；查依赖闭包，不要绕过 |
| 角色装上了但模型没有 sop 工具 | `sopRefs` 为空或引用不可解析（fail-closed），看 overlay metadata 的 `reason` |
| run 卡在门 / 审批按钮点不动 | 当前账号不是 `gate.assignee`；`expiresIn` 到期会按 `onExpire` 收敛 |
| 模型说「已批准」但 run 没动 | agent 不能代批；确认门必须 assignee 用用户会话操作 |
| SOP 改了老租户行为没变 | 老租户装的是旧版本；走角色升级/依赖刷新，或发新版本 |

### 2.7 metrics —— 团队指标台（非 agent 声明面）

`capabilities.metrics` 不参与 agent 提示词或工具注入。它声明的是「这个扩展能把哪些业务指标挂到团队画布」，安装在租户内物化后，扩展后端把最新值推给指标台，团队全景画布自动渲染贡献卡。

#### 先声明

```json
{
  "capabilities": {
    "metrics": [
      {
        "key": "crm.todo.pending",
        "label": "待办",
        "unit": "件",
        "view": "number",
        "tone": "warn",
        "anchors": ["department", "subject"],
        "visibility": { "kind": "roles", "roleIds": ["role-sales-lead"] },
        "order": 10,
        "staleAfter": 1800
      }
    ]
  }
}
```

- `key` 是稳定标识（如 `crm.todo.pending`）；**没声明、没安装 / 升级到含该声明的版本，推送会被跳过**（`undefined_metric`）。
- `view`：`number / percent / progress / sparkline / status / list / text`；`list` 最多 5 行，`series` 最多 24 点。
- `anchors`：`department`（组织节点）/ `subject`（主体）/ `group`（会话类型），缺省三类全开。
- `visibility`：`tenant` / `{kind:"roles",roleIds}` / `{kind:"departments",nodeIds}`（含子部门）。外部成员永远看不到团队指标。
- `staleAfter` 只影响展示上的「已过期」，不会删数据。

#### 后端推送（tenant app 身份）

扩展后端用 **扩展自己的 tenant app AK/SK**，不是服务商 platform token，也不是 owner JWT：

```ts
import { createChatHubNodeClient } from '@appthen/sdk-node';

const client = createChatHubNodeClient({
  baseUrl: process.env.APPTHEN_BASE_URL!,
  tenantApp: {
    accessKey: process.env.APPTHEN_ACCESS_KEY!,
    accessSecret: process.env.APPTHEN_ACCESS_SECRET!,
  },
});

await client.metrics.push({
  // source 可省略：服务端固定取令牌里的 appId；传别的 appId 会 403。
  items: [
    {
      anchor: { type: 'department', id: 'node_123' },
      key: 'crm.todo.pending',
      value: 7,
      hint: '其中 2 条今日到期',
      observedAt: new Date().toISOString(),
    },
  ],
});
```

- 平台只保**最新值**：按 `observedAt` 覆盖，旧时间戳跳过（`stale_observed_at`）。
- 部分失败不影响整批：看 `skipped[].reason`（`undefined_metric` / `anchor_unsupported` / `anchor_not_found` / `stale_observed_at` / `invalid`）。
- 单次最多 50 条、单条序列化后 8KB；`observedAt` 不得超前服务端时间 60 秒。
- 推送是旁路：业务动作先成功，推送失败记日志、下次触发重推。按业务事实变化推，不要定时空推。

完整用法与失败对照表在 `appthen-platform-sdk` 技能「指标推送」（随 `@appthen/sdk-node` 分发）。

#### 读取与验收

- 读侧 `client.metrics.snapshots()` / `sources()` 需要租户**内部成员的用户令牌**；扩展后端通常只调用 `push()`。
- 团队画布宿主会订阅 `metric:changed` 并重拉快照，扩展自己的页面不要重复持有团队 socket。
- 最小验收：声明并安装 / 升级 → 推送一条真实值 → 打开团队画布看到卡片；改业务事实再推 → 卡片更新；换外部成员确认看不到。

## 3. 平台自动组装（你不需要做的事）

| 环节 | 平台行为 |
|---|---|
| overlay 聚合 | resources/cards **始终注入**；skills 需成员侧开启扩展工具授权（`grants.callExtensionTool`）；mcpServers 需在该成员的有效能力集内 |
| 提示词 | daemon 自动拼「Extension Resources」「Extension Cards」「Extension Skills」三段 |
| MCP 注入 | mcpServers 直连注入 + `requiresConfirmationTools` → 审批卡 |
| 凭证 | daemon 调用前解引用 `${{secrets.*}}`；凭证主体白名单随会话 runtime token 签发 |
| 身份 | `identityMode` 在 dispatch 时解析成具体 subject |

推论：**你的 `description` / `dataSchema` / SKILL.md 就是写给 agent 的文档**——写清楚"这是什么、何时用、怎么填"，比写给人看的文案更重要。

## 4. 端到端验收剧本（必须全绿才叫"接通"）

前提：扩展已装进该租户（正式安装；开发期用扩展中心「本地调试」导入 dev-serve 产物，改 manifest 后需重启 serve 并"移除 → 重新加入"，见 PLUGIN_DEV §12）。

1. **声明进 overlay（提示词自查法）**：@ 数字成员问："你的 system prompt 里有没有 Extension Resources / Extension Cards 段？列出其中的 uriTemplate / templateId"。这是验证"声明 → 快照 → overlay → 提示词"最快的手段。
2. **MCP 取数**：@ 它"查一下 <某真实业务对象>"，确认 agent 调用你的工具拿到真实数据（首次可能要求你点「允许」审批）。
3. **回卡**：@ 它"用一张 <卡名> 把它的状态展示到会话里"——核对：模板/形态正确、字段来自真实数据、空字段如实降级、**未编造**。
4. **回资源 + 点开**：资源链接渲染为 chip；点击按 `openView` 打开扩展视图（视图能否取到数据取决于视图自身的取数链路）。
5. **加号选择器**：聊天输入框「＋」→ 你的扩展 → 能看到「最近」/搜索/「全部」→ 选中后回到输入框成为 chip；发送后人类点开与 agent `resources/read` 指向同一条记录（§2.2.1）。
5. **失败即停**：任一步失败先按 §7 排查；**不要用注入假消息等方式伪装通过**——agent 拒绝编造数据是正确行为，不要教它绕过。

⚠️ 操作坑：会话里 **@ 必须用提及组件插入 chip**（手打文本 @ 不形成真实提及、不会触发调度）。

⚠️ **用业务话术验收，不要在消息里点名工具或步骤**。写「帮我把这家客户的联系人改成张伟」
而不是「调用 crm_update_customer 把 contactName 改成张伟」。前者验的是人设 + 声明 +
技能拼出来的提示词，后者只验了工具本身——如果只有点名工具才跑得通，说明声明没进
overlay 或领域技能没生效（回 §2.4 与 §4.1 自查），这时把话术改成工具名只是把问题藏起来。
排查阶段可以点名工具确认链路，但**交付前的最后一轮必须用业务话术重跑一遍**。

## 4.5 资源变更传播（会话与已打开视图保持一致）

同一个客户，人可能在扩展里改、agent 也可能经连接器改。两边同时打开时会不一致，
而外部业务系统不会反过来通知工作台。平台给了一条**失效提示**通道，扩展侧接上它
就够了：

- agent 的回复里出现资源引用（`crm://customers/72` 这类，本来就是给 chip 用的）时，
  宿主广播 `resource:activity`，一条消息只发一次（历史消息重新挂载不重发）；
- 扩展视图用 `ctx.events` 订阅，**载荷在 `envelope.payload` 里**：

  ```ts
  const off = ctx.events.on('resource:activity', envelope => {
    const { uris } = (envelope?.payload ?? {}) as { uris?: string[] };
    const ids = parseMyUris(uris);        // 只认自己的资源，别人的直接 return
    if (!ids.length) return;
    scheduleRefresh();                     // 同一轮多个引用合并成一次重取，600ms 去抖
  });
  ```

- 它只是**失效提示**：不带对象内容，也不保证一定发生了写。重取是幂等的，宁可多刷一次也不要把
  面板停在旧值；一轮里出现多个资源先合并再去抖，别把列表接口打成一串。
- 引用形式两侧都认：服务端 `publicUriTemplate` 是 `crm://{org}/customers/{id}`，消息里写短形式
  `crm://customers/72` 也对——宿主按 `resourceId` 认亲，provider 回来的名字不会因为形式不同被丢掉。
  技能里统一写短形式，少一处能写错的租户标识。
- 不要 import 宿主内部的 `hostEventService`（UMD 会打一份空总线进去），跨扩展 / 宿主通道只有
  `ctx.events`；同一窗口内的纯前端联动才用 `window` 事件，同一个语义不要两套都发。

只靠「用户手动刷新」的视图，最终一定会被当成数据错。

## 5. 生效与刷新语义（避免"我改了怎么没用"）

- **安装快照**：能力声明在"安装"时固化。改 manifest 后有三条路：①正式环境**发新版本 + 审核转正 + 升级安装**（市场侧已支持「发现新版 → 显式升级」，见 PLUGIN_DEV §10）；②开发期重启 serve 后在「本地调试」移除 → 重新加入；③`mcpServers` / 凭证类改动**无需重装**，下一条消息自动重建（见下条）。**dataSchema 等非 mcp 字段的刷新走 ①/②**。
- **自动重建（已实现）**：平台只把 **`mcpServers` 声明修订号 + 相关凭证修订号**纳入运行时配置指纹 ⇒ 改连接器 url/headers/env/审批清单或改凭证，**下一条消息自动重建会话生效**。
- **尚未纳入（2026-11-01 复核仍为真）**：`resources` / `cardTemplates` / `skills` 的声明修订号**仍不在指纹**（上面那个函数只哈希 `capabilities.mcpServers`）⇒ 新装/改卡/改技能对"已经存在的旧会话"的生效时机不确定；**验收新能力时新建会话最稳**。
- **SOP 走自己的生效链**：SOP 不在扩展 manifest 里，修订号也不进 `configFingerprint`。改 SOP = 发新版本（同版本号禁止换内容）→ 角色升级/依赖刷新（`dependencies:'pin'|'latest'`）→ 安装物化。已启动的 `run` 钉在启动时的 `version + definitionHash` 快照上，不受后续更新影响；交付侧用 `delivery.sops[].drift` 判断是否落后。详见 §2.6。
- **安装参数 ≠ 声明变更**：市场安装可按租户传 `config`（如对接标识），后续用 `PATCH /marketplace/my/installs/:resourceId/config` 浅合并更新（`null` 删键），**不触发重新物化**、也不改扩展声明本身。

## 6. 前端工具与 MCP Apps（另一条轨，按需）

- `mcp.frontendTools[]` + `ctx.capabilities.registerFrontendToolHandler`：跑在扩展 UI 内的工具（用户态、可复用 actions）；`appOnly` 标记"纯 UI 动作"。也是卡片 `Action.Submit` 的默认消费方。
- `mcp.uiResources[]` + `frontendTools[].ui.resourceUri`：MCP Apps——agent 调用工具后，宿主按 `ui://` 资源渲染工具结果 UI。

### 6.1 硬规则：业务读写禁止放 frontendTools

**agent 必须在没有人打开前台的情况下完成业务操作。** 因此：

| 能力 | 唯一正确落点 | 说明 |
|---|---|---|
| 查询业务数据 | `capabilities.mcpServers` | 服务端 MCP 工具；前端不参与 |
| 写入/流转业务状态 | `capabilities.mcpServers` + **草稿/确认门** | agent 只产出草稿或待确认记录 |
| 打开页签、滚动定位、写剪贴板、纯会话态 | `mcp.frontendTools` | 必须发生在 UI 里，才允许 |
| 卡片按钮 `Action.Submit` | `mcp.frontendTools` | 宿主约定，允许 |

**草稿优先（draft-first）**：大多数写操作不要让 agent 直接落终态。

1. MCP 写工具先创建 **draft / pending 记录**（带 revision、幂等键）；
2. 人在工作台清单里看到草稿，点「确认/发布」；
3. 确认后才调用与人类按钮**同一份 service** 落终态。

参照实现：`acme.task-center` 的 `task.draft.save` / `task.draft.validate` +
人工「发布」；不要参照早期把 `order.quote` / `order.transition` /
`lims.sample.intake` / `lims.sample.operate` 直接放 frontendTools 的做法——
那是历史欠账，正在收敛。

**验收判据**：不打开任何扩展页面，仅用 agent + MCP 就能完成"查询 → 起草 →
人工确认 → 落库"；如果某一步必须依赖前端已登录页面里的 React 状态，就是不合格。

## 7. 常见坑（实测清单）

| 症状 | 先查 |
|---|---|
| agent 完全不知道卡片/资源/工具 | 扩展是否已安装且未被收权（有效能力集闸）；用 §4.1 自查法确认 overlay 段 |
| 手打 @ 没反应 | 必须用提及组件插入 chip |
| 第三方工具 401 / 403 | `secrets.*` 是否写进**正确主体**（默认档 = 成员创建者）；先直连你的 MCP server 自测（对齐 header 格式，勿猜 `Bearer` 前缀） |
| agent 查不到数据（"不存在或无权访问"） | 服务端数据域过滤：服务身份（操作者）与数据归属是否匹配——若按"本人/协作"过滤，用数据所有者当服务身份 |
| 改了 manifest 没生效 | 安装快照语义（§5）：重装/重加；mcpServers/凭证类改动等一条消息自动重建 |
| 角色上架失败：`同发布方没有已发布的 mcp 条目` | SOP 的 `tool` 步骤引用了未发布 MCP，或发布方不一致；先上架 MCP，再上架 SOP（§2.6） |
| 角色装上了但 SOP 跑不了 / `sop_unavailable` | 角色 `sopRefs` 引用的 SOP 未物化或已下架；安装必须 fail-closed，不能保留悬空引用 |
| 模型说没有 sop 工具 | 角色/成员 `sopRefs` 为空或引用不可解析 → 平台不下发 `sop` MCP（设计如此，不是 bug） |
| SOP 改了没生效 | 同版本号不能换内容；改定义必须升 `version`，再让角色依赖刷新到新版 |
| 点卡没反应 | 卡动作消费方是扩展注册的前端工具 handler：`frontendTools` 为空或未注册 handler 即静默无响应（CRM 现状 `frontendTools:[]`）；`mcp.enabled:false` 不是平台侧闸门，别误判（§2.3 末两条） |
| 消息里的资源 chip 能点，agent 却读不到 | manifest `uriTemplate` 与服务端 `publicUriTemplate` 不一致，或 `resources/read` 只匹配内部 `uriPattern`。两处必须逐字一致（§2.2.1） |
| 「＋」里没有「最近」/ 筛选 | 扩展没有注册 provider，或 provider 缺 `recent` / `filters`。声明了 `resources` 不等于有选择器 |
| 选了资源，点开落在列表页而不是详情 | `openView.params` 的 id 与服务端 `openParam` 对不上，或视图没消费该参数（如订单曾传 `openOrderId` 但列表页已不再读） |
| 对外文档/消息里出现 `appthen://` | 那是平台目录的内部投影。对外 URI 必须是扩展 manifest 的 `uriTemplate`（§2.2.1） |
| 消息里的资源显示成「客户72」这种编号 | MCP 只回了 id，没回可读名 → `displaySnapshot` 为空。工具返回值补 `name`/`title`（§2.2） |
| 点资源弹出对话框，退不回去也比不了两条 | `openView` 接到了 Dialog，或视图没注册成 editor view。资源一律落工作区视图，抽屉只给「点行看详情」（§2.2、UI 章节） |
| agent 改完/人改完，另一侧还是旧值 | 视图没订阅 `resource:activity`（§4.5）；重取是幂等的，接上即可 |
| 卡片上「负责人」显示成「账号 43」 | 详情接口没回 `ownerName`，只有 `ownerId`。**模型缺字段就会自己编**（真机原文是「账号 43（系统里没有返回姓名）」）。列表与详情口径对齐，人名/状态/时间一次给全 |
| agent 写进去的枚举值界面不认 | 扩展自己另立了一套取值，没走业务服务字典。写工具入参直接复用后端的枚举与归一化 |
| agent 正文里冒出 `crm_update_customer`、`created:true` | 技能答复模板教它念工具名，或工具返回把人机两套字段混在一起。正文讲业务结果，结构化信息进卡片 |
| 不该做的事 | 把真实 token 写进 manifest/skill/日志；教 agent 编造数据"绕过"失败 |