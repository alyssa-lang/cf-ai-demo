# CF AI Demo · 数据源与 API 配置（$0 版）

> Vendor 列表 / API key 获取 / AIG 配置 / 预算 / Secrets 存储。
> v2 修订：100% 免费 demo，不用 Anthropic / OpenAI 付费 key。
> CLI 看完这份就能拿到所有需要的"钥匙"和"地址"。

---

## 1. 接入路径总览

| 路径 | 用途 | Key 需求 | 预算 |
|---|---|---|---|
| **A · Cloudflare Workers AI** | 边缘推理 + Dynamic Routing fallback | Worker binding（无需独立 key） | $0 · 10K neurons/天 |
| **B · Cloudflare AI Gateway** | 主网关：缓存 / Dynamic Routing / 观测 | CF account ID + AIG ID | $0 · 核心 features 免费 |
| **C · OpenRouter（free 模型为主）** | AIG Custom Provider 主底层 + 对照路径直连 | OR API key（用于免费 tier 50 RPD） | **$0** |
| **D · DeepSeek API**（可选 · 高级模式） | 真国产闭源 vendor BYOK 演示 | DS API key（你已有，限量） | $0（仅用 trial credit） |
| **E · MiMo API**（可选 · 高级模式） | 真国产闭源 vendor BYOK 演示 | MiMo API key（你已有，限量） | $0（仅用 trial credit） |

**起步预算 = $0** · 用 A+B+C 跑通完整 demo
**高级模式（按钮触发）** · 加 D / E 给客户看真闭源 BYOK，日总量限 5 次保护 key 配额

---

## 2. Key 获取与验证

### 2.1 Cloudflare Account ID + AIG ID

1. 登录 `dash.cloudflare.com`
2. 右下角找到 "Account ID" → 复制 → 记到 `CF_ACCOUNT_ID`
3. 左侧菜单 AI → AI Gateway → "Create a Gateway"
   - Gateway Name: `cf-ai-demo-main`
   - 创建后顶部 URL 显示 `https://gateway.ai.cloudflare.com/v1/{account_id}/{gateway_id}/...`
   - 复制 `{gateway_id}` → 记到 `CF_AIG_ID`

### 2.2 OpenRouter API Key（核心，必须）

1. 登录 `openrouter.ai` 注册账号
2. **不用充值** — Free plan 直接可用：25+ free models · 50 reqs/day
3. Keys → Create Key → 命名 `cf-ai-demo`
4. 复制 `你的 OR API key（以 sk‑or 开头）` → 记到 `OPENROUTER_API_KEY`

**验证 key 可用** + 验证 free 模型存在：
```bash
# 列出所有 free 模型
curl https://openrouter.ai/api/v1/models?max_price=0 \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" | jq '.data[].id' | head -20

# 试跑 DeepSeek V3 free
curl https://openrouter.ai/api/v1/chat/completions \
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek/deepseek-v4-flash:free",
    "messages": [{"role":"user","content":"hello"}],
    "max_tokens": 50
  }'
```

### 2.3 DeepSeek API Key（可选，高级模式用）

1. 登录 `platform.deepseek.com`
2. 用户已有 key，跳过获取流程
3. 复制 key → 记到 `DEEPSEEK_API_KEY`
4. **不要在日常 demo 中调用**，仅高级模式按钮触发

### 2.4 MiMo / Xiaomi API Key（可选，高级模式用）

1. 用户已有 key
2. 复制 key → 记到 `MIMO_API_KEY`
3. 同 DeepSeek，仅高级模式

### 2.5 不再需要的 keys（v1 列表里删掉）

- ❌ `ANTHROPIC_API_KEY` — 不充值，去掉
- ❌ `OPENAI_API_KEY` — 不充值，去掉

---

## 3. AI Gateway 配置步骤（手动一次）

在 dash.cloudflare.com → AI → AI Gateway → 进入 `cf-ai-demo-main`：

### 3.1 启用 Cache

- Settings → Caching → 启用 → **TTL = 5 分钟**（300 秒）
- Cache Key Strategy = Default

### 3.2 启用 Logs · 关闭 prompt logging

- Settings → Logs → 启用基本日志
- **"Log Prompts"** = OFF（手动关 · **官方默认是 ON**，要主动切掉才不会留客户 prompt）
- Retention 默认 100,000 条

### 3.3 添加 Provider Key · OpenRouter（OR 是 built-in，不是 Custom）

- Settings → Provider Keys → Add → 选 `OpenRouter`
- 给 key 一个 slot 名字（例如 `default`）
- API Key: 粘贴 `OPENROUTER_API_KEY`
- Save

⚠️ **OpenRouter 是 AIG built-in provider**，不需要 Custom Provider 路径。调用 URL 是：
```
https://gateway.ai.cloudflare.com/v1/{ACCOUNT_ID}/{GATEWAY_ID}/openrouter/v1/chat/completions
```
AIG 会自动用你存的 key 签名。验证命令见 README。

### 3.3.1 已验证 URL（2026-05-20 抓取日 · 实测通过）

> 凭据：CF_ACCOUNT_ID=`e2bd9de4084ec44673b8262ada9b6c08` · CF_AIG_ID=`cf-ai-demo-main`

**生效 URL pattern**：
```
POST https://gateway.ai.cloudflare.com/v1/{ACCOUNT_ID}/{GATEWAY_ID}/openrouter/v1/chat/completions
```
**路径里不要带 `/api/` 那一截** — 正确路径是 `/openrouter/v1/chat/completions`。Cloudflare 官方文档（`developers.cloudflare.com/ai-gateway/usage/providers/openrouter/`）的 URL structure 段落里写明：把你原来用的 OR 直连 URL（`https://openrouter.ai/...`）替换为 `…/openrouter/chat/completions` 即可 — AIG 自己吃掉了 OR 端点里的 `/api/v1/` 那一截；同时 `/openrouter/v1/chat/completions`（带 `/v1/` 版本前缀）也可用，本 demo 采用后者保持版本明示。

**生效 auth 方式**（同时带两个 header · 透传模式）：
```
cf-aig-authorization: Bearer <AIG_BEARER_TOKEN>     # AIG 网关 token
Authorization:        Bearer <OPENROUTER_API_KEY>   # 透传给 OR 的 key
```
若已在 AIG Dashboard → Provider Keys 配好 OR key，可省略第 2 个 header，AIG 会自动签名（DATA-SOURCES.md §3.3 推荐方式）。本次诊断为最稳的"双 header 透传"模式。

**模型 id 失效告警（重要）**：
- ❌ `deepseek/deepseek-v3:free` — OR 当前已下线（HTTP 400 `not a valid model ID`，抓取日 2026-05-20）
- ✓ `deepseek/deepseek-v4-flash:free` — 实测可用，resolves to dated variant `deepseek-v4-flash-20260423:free` via provider Crucible，`usage.cost=0`
- ⚠ free tier 偶发 upstream 429（`is temporarily rate-limited upstream`） — 这正是 Dynamic Routing 演示要 fallback 的场景，与 demo 故事自洽

**验证 curl**（替换 `<OR_KEY>` 后可复跑，用于回归测试）：
```bash
curl -sS -w '\nHTTP %{http_code}\n' \
  -X POST 'https://gateway.ai.cloudflare.com/v1/e2bd9de4084ec44673b8262ada9b6c08/cf-ai-demo-main/openrouter/v1/chat/completions' \
  -H 'cf-aig-authorization: Bearer <AIG_TOKEN>' \
  -H 'Authorization: Bearer <OR_KEY>' \
  -H 'Content-Type: application/json' \
  -d '{"model":"deepseek/deepseek-v4-flash:free","messages":[{"role":"user","content":"say ok"}],"max_tokens":10}'
```

### 3.4 高级模式 · 添加 DeepSeek（built-in）与 MiMo（Custom）

- **DeepSeek**：Settings → Provider Keys → Add → 选 `DeepSeek`（built-in 列表里）→ slot 名 `ds-direct` → 粘贴 `DEEPSEEK_API_KEY`
- **MiMo**：MiMo 不在 AIG built-in 列表，走 Custom Provider：
  - Settings → Custom Providers → Add
  - Name: `mimo-direct`
  - Base URL: MiMo 的 OpenAI-compatible 端点（确认 MiMo 文档）
  - API Key: 粘贴 `MIMO_API_KEY`

### 3.5 Dynamic Routing 配置（M3 用）

- Routing → Create Route → "OR free Primary with WAI fallback"
- **Primary**:
  - Provider: `OpenRouter` (built-in，用 §3.3 配的 key)
  - Model: `deepseek/deepseek-v4-flash:free`
- **Fallback**:
  - Provider: `Workers AI` (built-in)
  - Model: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- **Trigger**: `5xx errors` + `429 rate_limit_error`
- Save & Deploy

### 3.6 Rate Limit（Gateway 自我保护）

- Settings → Rate Limiting → 启用
- 每 Gateway 每分钟最多 60 次
- 这是 AIG 自我保护（防止 Worker bug 打爆 AIG），不是客户侧限流。2026-05-21 v2.2 后 demo 不再设通用 IP 限流，仅高级模式 5/day

---

## 4. wrangler secrets 注入命令

按顺序运行（在 `~/Documents/Code/cf-ai-demo` 目录下）：

```bash
# 必须
wrangler secret put CF_ACCOUNT_ID
# 粘贴你的 CF Account ID

wrangler secret put CF_AIG_ID
# 粘贴 cf-ai-demo-main 的 gateway ID

wrangler secret put OPENROUTER_API_KEY
# 粘贴 你的 OR API key（以 sk‑or 开头）

# 可选（高级模式按钮触发时用）
wrangler secret put DEEPSEEK_API_KEY
# 粘贴你已有的 DS key

wrangler secret put MIMO_API_KEY
# 粘贴你已有的 MiMo key
```

**.gitignore 必须包含**：`.env`、`.dev.vars`、`node_modules/`

---

## 5. 模型选型与"道具 vs 主角"哲学

### 5.1 核心认知（写在最前）

> **Demo 主角是 AIG 治理能力，不是模型能力。**
> 底层模型是"给治理能力提供请求-响应载体的道具"。
> 客户离场时记得的是 "AIG 有 cache / Dynamic Routing / BYOK 0%"，
> 不会评估"deepseek free 比 gpt-4 弱在哪里"。

### 5.2 主路径底层模型

**选定**：`deepseek/deepseek-v4-flash:free` <sub>（抓取日 2026-05-20，OR free 模型清单动态变化，详见本节末"OR free 模型稳定性"）</sub>

理由：
- 国内客户认知度高（"DeepSeek 国货之光"）
- OR free tier 稳定可用，限流是 50 RPD
- 中文回复质量好（即使是 free 版本）
- AIG 缓存命中后完全不调用，保护 50 RPD 配额

**备选**（CLI 实现下拉框让客户切）：
- `qwen/qwen3-30b-a3b:free` — 中文最好
- `meta-llama/llama-3.3-70b-instruct:free` — 英文场景
- `nvidia/llama-3.1-nemotron-70b-instruct:free` — Agent 类
- `openai/gpt-oss-20b:free` — "OpenAI 系开源"看点

#### OR free 模型稳定性（运维提示）

> 抓取日 2026-05-20 · 本节是部署前必读的"动态数据风险提示"

- **OR free 模型清单完全由 OpenRouter 自主决定**，端点可能随时新增 / 下线 / 改名，spec 内列出的模型 id 不构成可用性保证
- 本 demo 初次诊断已遇到一次：原选 `deepseek/deepseek-v3:free` 在抓取日 2026-05-20 实测 HTTP 400 `not a valid model ID`，是 OR 已下线该端点
- **部署前必跑**：调一次 `GET https://openrouter.ai/api/v1/models?category=free`（带 OR key auth）拿到当前 free 模型列表，确认主模型与备选都在列表中
- **运行期降级序列**（如 v4-flash:free 也下线，按这个次序切换主模型）：
  1. `deepseek/deepseek-v4-flash:free` <sub>← 当前主选</sub>
  2. `qwen/qwen3-30b-a3b:free`
  3. `meta-llama/llama-3.3-70b-instruct:free`
  4. `nvidia/llama-3.1-nemotron-70b-instruct:free`
  5. `openai/gpt-oss-20b:free`
- **偶发上游 429**：free tier provider（Crucible 等）会临时限流，AIG Dynamic Routing 配 Workers AI fallback 后体验不降级 — 这正是 demo §3.3 故事的现实印证
- **每周建议人工核对一次**：在 OR Activity 页确认主选 + 前两个备选仍在 free 列表

### 5.3 边缘推理底层模型

**选定**：`@cf/meta/llama-3.3-70b-instruct-fp8-fast`

理由：
- Workers AI 官方价透明，可在 dashboard 看到 neurons 消耗
- 70B 体量边缘节点能 < 500ms
- 与 OR 上 `meta-llama/llama-3.3-70b-instruct:free` 对比"同模型不同部署"

### 5.4 Dynamic Routing fallback 模型

**选定**：`@cf/meta/llama-3.3-70b-instruct-fp8-fast`（同上）

理由：故障演练时从 OR Custom Provider → CF Workers AI binding，**跨产品 fallback**故事最精彩

### 5.5 闭源演示（Choice B · 模拟模式）

**显示**：`anthropic/claude-sonnet-4.6 [预览模式]`、`openai/gpt-5 [预览模式]`
**实际调用**：`deepseek/deepseek-v4-flash:free`（同主路径）

**诚实标注**：
- 选项卡显示 `[预览模式]` 灰色后缀
- 响应框顶部浅紫底 banner：「本路径演示 AIG 治理能力 · 底层实际调用 OR `deepseek-v4-flash:free`。如需真实 Claude 输出请配自己的 Anthropic key。」
- 鼠标悬停"预览模式"小问号 → 弹出 tooltip："AIG 完整支持 Claude / GPT / Gemini 等闭源 vendor，详见 AIG Providers 文档"链接

### 5.6 真闭源演示（高级模式 · 用户已有 DS/MiMo key）

**触发**：客户点"🔓 真国产闭源 vendor 演示"按钮
**调用**：通过 AIG Custom Provider 实际打 DeepSeek 或 MiMo
**限制**：日总量限 5 次（KV 计数 + Worker 拦截），保护用户配额

UI 反馈：
- 调用前弹 confirm："此次演示将真实消耗你的 DS / MiMo 配额（今日剩余 X 次），是否继续？"
- 调用后右下角小角标："已用真 vendor 演示 1/5 次 · 今日剩余 4"

---

## 6. 预算细分

### 6.1 主预算：$0

| 项 | 金额 | 单次 demo 估算 | 撑次数 |
|---|---|---|---|
| Cloudflare（Workers AI / AIG / Pages / KV / D1） | $0 | 0 | 免费 tier 内 |
| OpenRouter（free models 50 RPD） | $0 | 1 次 OR 调用消耗 | **50 次 / 天**（每个 OR 账户） |
| AIG 缓存（用户重复 prompt） | $0 | 0 | **不消耗 OR 配额** ⭐ |
| **合计** | **$0** | — | **基本可无限演示** |

### 6.2 OR free quota 管理

OR free tier 50 reqs/day 是**每个 OR key 的全局限额**。如果 demo URL 被大量访问，1 个 key 不够：

**解决方案**（2026-05-21 v2.2 修订：去掉通用 IP 限流）：
1. **AIG cache 保护**：相同 prompt 第二次起命中缓存，不调 OR — 这是最重要的一层
2. **vendor 自然限流**：撞到 OR 50 RPD 时返 429，前端 demo 文案就是这个故事
3. **Dynamic Routing fallback**：OR 不可用 → AIG 自动切 Workers AI（demo 主线 §3.3）
4. **多 key 轮转**（如需）：注入多个 OR key（`OPENROUTER_API_KEY_1`、`_2`、`_3`...），Worker 随机选

### 6.3 高级模式预算（用户已有 key 的 trial credit）

| 项 | 配额 | 限流策略 |
|---|---|---|
| DeepSeek key | 用户 trial credit | 日 5 次 |
| MiMo key | 用户 trial credit | 日 5 次 |

KV 存计数：`adv:ds:YYYY-MM-DD` 和 `adv:mimo:YYYY-MM-DD`，到达 5 即拒绝。

---

## 7. 数据隔离 / 客户隐私

### 7.1 客户输入的 prompt 怎么处理

- AIG 缓存 5 分钟 TTL（含完整 body 做 cache key）
- AIG `Log Prompts` 本 demo 显式关闭（§3.2）· **官方默认是 ON**，部署时务必手动切
- Worker 不主动持久化客户 prompt（只在 D1 存 metadata：模型、延迟、cost、cache_hit、ts）

### 7.2 主屏 placeholder 提示

```
请勿输入真实业务敏感数据；这是公开演示环境。
你的请求会通过 AI Gateway 转发到 OpenRouter free 模型；
重复请求由 AIG cache 5 分钟内直接返回缓存。
```

### 7.3 不训练承诺

CF Workers AI 官方原文（`developers.cloudflare.com/workers-ai/platform/data-usage/`）：

> Cloudflare does not use your Customer Content to (1) train any AI models made available on Workers AI or (2) improve any Cloudflare or third-party services, and would not do so unless we received your explicit consent.

OR free 模型的数据政策需按 endpoint 看 — demo footer 加链接说明。

---

## 8. 故障 / 降级策略

### 8.1 OR free quota 耗尽

- 检测响应 429 / "rate_limit_exceeded"
- 自动 fallback 到 Workers AI（这正是 Dynamic Routing 演示故事）
- 前端 banner："OR free quota 今日已用尽 → AIG 自动切到 Workers AI Llama 70B"

### 8.2 OR Custom Provider 整体不可用

- AIG Dynamic Routing 切到 WAI primary
- demo 体验降级但不挂

### 8.3 客户高级模式真演超限（5/day per vendor）

- 返回 429 + 友好提示："今日 DS/MiMo 真演配额 5 次已用完 · 明天再试或自配 key"
- 主线 4 个能力（Cache / BYOK / Routing / 边缘）不受此限

### 8.4 高级模式 key 耗尽

- 真闭源按钮 disable + tooltip："今日真 vendor 配额已用完，明天再试或自配 key"
- 降级到 Choice B 模拟模式继续演示

---

## 9. 监控指标（部署后看什么）

| 指标 | 来源 | 关注阈值 |
|---|---|---|
| 总 demo 次数 / 天 | KV `demo:stats:requests` | > 50 客户来访量大 |
| 缓存命中率 | KV `demo:stats:cache_hits / requests` | > 50% demo 效果好 |
| OR free quota 剩余 | OR Activity 页 / API | > 10 表示安全 |
| 高级模式触发次数 | KV `adv:ds/mimo:date` | 日 5 上限 |
| 平均延迟（CF 路径） | AIG dashboard | < 500ms |
| 错误率 | AIG dashboard + Worker logs | < 1% |
| **支出** | OR / DS / MiMo 后台 | **应该全程 $0** |

---

## 10. 二期可扩展（仍是 $0）

如果 v1 跑通 + 客户反馈好，可继续加：

| 二期 feature | 仍 $0 吗？ | 怎么做 |
|---|---|---|
| Bedrock 对照 | ❌ 需 AWS 账号 | 暂缓 |
| LiteLLM 对照 | ❌ 需自托管服务器 | 暂缓 |
| 多区域演示 | ✅ | CF Workers 自带 `cf.colo` |
| 多 OR key 轮转 | ✅ | 增加 OR 账号 |
| AIG Guardrails | 部分付费 | Workers AI 计费部分 |

---

## 附录 · 决策日志

| 日期 | 决策 | 理由 |
|---|---|---|
| 2026-05-20 v1 | 主底层 Anthropic Haiku 4.5（$10 预算） | 真闭源 vendor 演示效果好 |
| 2026-05-21 **v2** | **改为 OR free + Choice B 模拟模式（$0）** | 用户无法充 Anthropic；demo 重点是治理而非模型；OR free + AIG cache 故事更打 |

---

**版本**：v2.0 · 2026-05-21 · $0 全免费
**总预算**：$0
**Key 数量**：必须 3 个（CF 2 + OR 1），可选 2 个（DS、MiMo · 已有，仅高级模式用）
