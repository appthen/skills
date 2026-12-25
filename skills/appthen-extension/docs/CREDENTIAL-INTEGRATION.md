# 连接器凭证与地址（secrets.* / connector.*.baseUrl）

> 适用：扩展要给数字成员接**第三方 MCP 连接器**，需要「按人」的 token 和「按环境」的地址。
> 声明面怎么挂见 [AGENT-INTEGRATION.md](AGENT-INTEGRATION.md) §2.1；本文只讲凭证与地址这两件事：写在哪、谁来填、怎么解析、什么时候生效。

> **平台内置的 MCP 不走这套**：`conversation-hub`、`extension-tools`、`team-builder`、`sop` 由平台在运行时注入，地址由部署决定（本机 `127.0.0.1:1626`，云端容器按部署的公网地址改写），凭的是**会话 runtime token**（平台随派发签发）——没有 `${{connector.*}}`、没有按人凭证，也不能被团队或账号改地址。这些 `serverId` 是保留名，扩展 manifest 里声明同名会被跳过。本文只适用于扩展自己声明的 `mcpServers[]`。

## 0. 三句话

1. manifest 里**不写任何真实密钥**：token 写 `${{secrets.<appId>.token}}`；地址直接写生产地址，或者写 `${{connector.<appId>.baseUrl}}` 占位符（想被覆盖时用，§3）。
2. **密钥按人存**（按 subject：创建者 / 成员本人 / 本次触发者，各自一份），不是每个团队一份。
3. **地址**：占位符地址按「账号地址变量 > 团队登记」解析（§3）；本机调试只改自己的账号即可。服务商注册是换票回调地址，另一条路。

两样东西都由平台在组装 overlay / 调用前替换；扩展前端、日志里都不该出现明文 token，也不要自己拼地址。

## 1. manifest 里怎么写

```json
"mcpServers": [
  {
    "serverId": "sci-lims-mcp",
    "label": "样品管理",
    "transport": "http",
    "url": "${{connector.lims.baseUrl}}/mcp/staff/lims",
    "auth": "static-header",
    "headers": { "Authorization": "Bearer ${{secrets.lims.token}}" },
    "tools": ["lims_query_orders", "…"],
    "requiresConfirmationTools": []
  }
]
```

| 占位符 | 谁解析 | 值从哪来 | 没解析出来的表现 |
|---|---|---|---|
| `${{secrets.<appId>.<name>}}` | daemon（调 MCP 前向平台 `POST /credentials/resolve`） | 凭证库（加密存储，只回显末 4 位） | 该 server 本轮**不注入**（fail-closed），并在提示词里留一句「缺凭证」 |
| `${{connector.<appId>.baseUrl}}` | 平台（组装 overlay 时，在 mcpServers 的 `url` 里） | 账号变量 > 团队登记（§3） | 该 server 整条**不注入**，回执写 `endpointMissingReason: 'unregistered'` |
| `${{subject.id}}` / `${{subject.tenantId}}` / `${{subject.displayName}}` | 平台 | 当前会话主体（非敏感） | 保留原样 |

规则：

- 语法 `${{ ns.key }}`，空格可省略。`secrets.*` 可用在 mcpServers 的 `url` / `headers` / `env`；`connector.*.baseUrl` 用在 `url`。
- `<appId>` 是 `secrets.<appId>.<name>` 的第二段（`secrets.lims.token` → `lims`），`connector.<appId>.baseUrl` 用同一个 `lims`。
- 只支持 `${{...}}` 这一种运行时写法。历史写法 `${SECRET:key}` 会在组装时自动换算，新代码不要再用。
- `tenant.*` / `config.*` / `env.*` 还没有解析器：写了会原样保留，别用。
- 红线：不要自己拼 header、不要在扩展里读域名、不要把 token 写进 manifest / README / 示例；**连接器地址不能带账号密码、query、hash**（平台会拒绝），末尾斜杠会被去掉。

## 2. 密钥：写到谁名下、怎么填

### 2.1 三档身份（identityMode）

连接器的调用身份在**数字成员（或角色）→ 能力列表 → 该 MCP 连接器那一行**里选，界面上的三个选项就是下面三档：

| 档位 | 界面文案 | 用谁的凭证 | 说明 |
|---|---|---|---|
| `subjectRef`（默认） | 创建者身份（默认） | 成员的**创建者** | 最省心：凭证写在成员创建者名下 |
| `self` | 成员自己 | 数字成员自己 | 凭证写在成员这个 subject 名下 |
| `triggerer` | 本次触发者 | 本次触发它的真人 | 谁触发用谁的，按次解析 |

凭证必须写在被选中那个身份的名下。写错主体时表现是「缺凭证」（server 被摘掉），**不是 401**。

### 2.2 手填凭证

- 界面：工作台 → 团队扩展 →「凭证」页（或运行环境里该成员的待连接项 → 凭证弹窗）→ 填令牌 → 保存。
- 接口：

```http
POST /credentials
{ "subjectId": "<谁的>", "key": "secrets.lims.token", "value": "<明文>", "expiresAt": null }
```

- `key` 必须形如 `secrets.<appId>.<name>`，并且与 manifest 里的占位符**逐字一致**。
- 同一 `(subjectId, appId, key)` 只有一行；再写一次就是覆盖（轮换）。
- 明文只出现在请求体；服务端用 AES-256-GCM 落库，列表只回 `valueHint`（末 4 位）。
- 可选 `expiresAt`：到期后按「没有值」处理（fail-closed，server 被摘掉）；面板会提前提示。
- 删除：`DELETE /credentials?subjectId=…&key=secrets.lims.token`。撤销后下一轮派发按「缺凭证」处理，不会拿旧值去调。
- 可见性：团队管理员可看全团队（`GET /credentials/inventory?scope=tenant`），普通成员只看自己名下（`scope=mine`）；两种视角都只回末 4 位。

### 2.3 一键连接与自动续期

- `POST /credentials/connect { subjectId, key, endpointBaseUrl? }`：由平台服务端去向连接器换票并落库，`acquireMode=open-platform-exchange`，带 `expiresAt` / `expiresIn`；到期前由后台扫描自动续期，正在跑的会话下一轮拿到新值。
- **能一键连接的连接器由平台按 `appId` 接适配器**（当前内置的是 SCI 的 `lims`：用平台级 AK/SK 调对方 `POST {baseUrl}/appthen/connection/token` 换短命票）。没有适配器的连接器本版只能手填（`acquireMode=manual`），到期只提醒、不自动换。
- 续期状态三种，别混：`idle` 正常、`failed` 连续失败已停手（面板提示「续期失败」）、`disconnected` 用户已解绑（面板提示「已解绑」，需要用户「重新授权」）。
- 地址与密钥是两份记录：换地址不用重填 token，删 token 也不会带走地址。

## 3. 地址：扩展的 MCP 地址 与 服务商的换票地址 是两条路

**扩展的 MCP 地址**（`mcpServers[].url`）归扩展自己：

| 写法 | 行为 |
|---|---|
| 直接写完整地址（`https://cloud.likesci.com/mcp/staff/lims`） | 平台原样下发；不需要任何登记，扩展作者也不用成为服务商。**同样能被覆盖**：同一条 server 的 headers/env 引用了 `secrets.<appId>.*` → 团队登记 / 账号变量按这个 appId 换掉 url 的 origin（scheme+host+port，路径保留） |
| 写占位符 `${{connector.<appId>.baseUrl}}/…` | 「没有默认地址、必须有覆盖」：按下面两层解析；**两层都没有 → 这个 server 整条不注入**（`endpointMissingReason: 'unregistered'`） |

覆盖优先级（两种写法通用；写死地址时没有「未登记」这一说，没覆盖就用原地址）：

| 层 | 存在哪 | 作用范围 | 谁设 | 什么时候用 |
|---|---|---|---|---|
| ① 账号地址变量 `connector.<appId>.baseUrl` | `runtime_variables` | 该账号（subject） | 本人 / 管理员；`PATCH /credentials` 或凭证弹窗的「账号连接地址（可选）」 | **本机调试**（`http://127.0.0.1:8002`）、自选环境 |
| ② 团队登记 | `connector_endpoints` | 整个团队 | 团队管理员；`PUT /credentials/connectors/endpoints/:appId`（界面「凭证 → 连接器地址」） | 私有化 / 独立部署、接客户自己的实例；也可以只开部分 scope |

**优先级：① 账号变量 > ② 团队登记。** 两层都没有 → 该 server 整条不注入（不会把占位符当 URL 发出去）。

**服务商注册**（`connector_registrations`）是**另一条路**：它是**换票地址**——AppThen 要换票时得知道回调谁（`POST {baseUrl}/appthen/connection/token`），以及这个连接器对外允许的 scopes。只有做换票接入的服务商（如 SCI 的 `lims`）才需要它；它**不决定**扩展的 MCP 地址，扩展开发者贡献 MCP 不需要成为服务商。

### 3.1 换票地址：服务商注册（只有做换票的服务商才需要）

服务商在 AppThen 开放平台有带 `platformId` 的接入应用（`platformId` 就是连接器 `appId`，如 `lims`）。用 `accessKey` / `accessSecret` 调 `POST /open-platform/token` 换 app token（SDK 用法见 `appthen-platform-sdk` 技能；这条登记接口目前不经 SDK，直接带 app token 调 HTTP）：

```http
POST /open-platform/connector/register
Authorization: Bearer <appToken>

{ "name": "科研检测 LIMS", "baseUrl": "https://cloud.likesci.com", "scopes": ["lims.read", "lims.draft"] }

GET /open-platform/connector/registration      # 读回：{registered, appId, name, baseUrl, scopes, status, updatedAt}
```

- 一个 `appId` 全平台一条；再 POST 就是更新。它服务的是**换票回调**（`POST {baseUrl}/appthen/connection/token`）与 scope 列表。
- 归属与 `appId` 只从 token 取（不读请求体）；没有 `platformId` 的应用不能登记。
- `scopes`：平台能力目录里有这个 appId（如 `lims`）时，只能取目录的子集、至少一个；目录里没有的 appId 按空数组存（平台不裁剪）。
- 平台管理员可以下架（`status=disabled`）→ 换票不再解析到它；总览：`GET /credentials/connectors/registrations`。

### 3.2 团队管理员：登记本团队的 MCP 地址（占位符用）

```http
PUT /credentials/connectors/endpoints/lims
{ "baseUrl": "https://lims.customer-a.com", "enabled": true, "scopes": ["lims.read"] }
```

- 仅团队管理员。`GET /credentials/connectors/endpoints` 可读。
- 适合：扩展 manifest 用了 `${{connector.<appId>.baseUrl}}` 占位符，团队把该连接器指到自己的实例（私有化 / 独立部署）；也可以只给这个团队开部分 scope（`scopes: []` 或不传 = 目录内全部）。

### 3.3 账号（个人）：本机 / 自选环境覆盖

```http
PATCH /credentials
{ "subjectId": "<谁的>", "key": "connector.lims.baseUrl", "endpointBaseUrl": "http://127.0.0.1:8002" }
```

- `endpointBaseUrl: null` 或空串 = 清除，回落到团队登记（没有就是未登记）。
- 改地址**不要求凭证已存在**，也不动 token；同一账号 + 同一 appId 只有一条。
- 地址跟 token 选同一个 subject：`identityMode=self` 时，得写在这个成员名下才生效。
- 这是扩展开发者本机调试的推荐路径：团队其他人继续用团队登记的生产地址，只把**自己的账号**指到本机。

### 3.4 云端容器：不能用 127.0.0.1

云端运行时（managed-container）里，解析出来的地址如果还是本机回环（`127.0.0.1` / `localhost`），平台会摘掉这个 server，并回 `endpointMissingReason: 'cloud_loopback'`——容器里访问不到你本机。

- 本机 daemon：账号地址写 `http://127.0.0.1:8002` 就行。
- 云端容器：要给账号或团队填一个**公网可达**的地址（例如 `https://cloud.likesci.com`）。

## 4. 改完什么时候生效

凭证值、`mcpServers` 声明（url / headers / env）、连接器地址（账号变量 / 团队登记任一）都会进入下一轮运行时配置：**下一条消息派发时指纹变化 → 会话重建（resume，不丢上下文）→ 重新解析 → 新值生效**。不需要重启 daemon，也不需要手工清会话。

- `identityMode=triggerer` 的凭证主体随触发者变化，按次解析。
- 改的是扩展前端代码 / manifest 文件本身：那属于扩展发布流程（见 [PLUGIN_DEV.md](PLUGIN_DEV.md) §10、§12），不是这里。

## 5. 验收清单与常见坑

| 现象 | 先查什么 |
|---|---|
| 工具调用 401 / 403 | 凭证的主体是不是 `identityMode` 对应的那个（默认 = 成员创建者）；key 是否和 manifest 逐字一致；先直连你的 MCP server 自测 |
| 成员压根没有这个工具 | 看运行环境回执的 `endpointMissingReason`：`unregistered` = 占位符地址没解析出来（账号变量和团队登记都没设）；`cloud_loopback` = 云端容器里填了 `127.0.0.1`；缺凭证 = server 本轮被 fail-closed 摘掉 |
| 改了凭证 / 地址，下一条消息没生效 | 是不是改到了另一个 subject（默认 = 成员创建者）；`identityMode=self` 的地址要写在成员自己名下 |
| 点「去连接」报「连接器 X 不支持一键连接」 | 该 appId 没有平台续期适配器 → 手填令牌 |
| 两个团队装同一个扩展，地址不一样 | manifest 里写死域名只适合一套实例；要按团队不同就用 `${{connector.<appId>.baseUrl}}`，各自团队登记 / 个人覆盖 |
| 部署到云端容器就连不上 | 云端不能访问 `127.0.0.1` / `localhost` → 填公网地址（§3.4） |
| 凭证在面板里只剩末 4 位，怎么对账 | 列表只回 `valueHint`；要核对就用同一份 token 直连 MCP server 验一次 |
