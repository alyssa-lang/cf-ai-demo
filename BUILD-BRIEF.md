# CF AI Demo · 开发任务清单

> 给 Claude Code CLI 看的：项目结构 / 接口 / Milestone / 验收。
> 完整设计规范见 `DESIGN-SPEC.md`，数据源配置见 `DATA-SOURCES.md`。

---

## 0. 项目目标（一行）

部署一个 Cloudflare Pages + Workers 应用，5 个屏幕实时演示 CF AI Gateway 比 OpenRouter 多哪些治理能力。

---

## 1. 技术栈（版本固定，不要替换）

| 层 | 选型 | 备注 |
|---|---|---|
| 运行时 | Cloudflare Workers (esmodules) | 不用 Pages Functions |
| 前端框架 | 原生 HTML + 少量 JS（无 React / Vue） | 简单优先 |
| 静态托管 | Cloudflare Pages | 同一 Worker 提供前后端 |
| AI 网关 | Cloudflare AI Gateway | 主角 |
| 边缘推理 | Cloudflare Workers AI binding | `env.AI.run()` |
| 主底层模型 | `deepseek/deepseek-v4-flash:free` via AIG Custom Provider → OR | **$0 预算** |
| <sub>↑ 抓取日</sub> | <sub>2026-05-20，OR free 模型清单动态变化（详见 DATA-SOURCES §5.2 末）</sub> | |
| 闭源演示 | Choice B 模拟模式（UI 显示 Claude/GPT，实际打 DS free） | 详见 DESIGN-SPEC §5.5 |
| 数据库 | Cloudflare D1 + KV | D1 存历史，KV 存统计计数 + 限流计数 |
| 图表库 | Chart.js 4.4.x (CDN) | scatter / bar |
| 数字滚动 | CountUp.js 2.8.x (CDN) | 累计省钱仪表 |
| 部署工具 | wrangler 4.x | `wrangler deploy` |

⚠️ **不需要**任何付费 API key（无 Anthropic / OpenAI）。详见 DATA-SOURCES.md。

CDN URL：
- `https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js`
- `https://cdnjs.cloudflare.com/ajax/libs/countup.js/2.8.0/countUp.umd.min.js`

---

## 2. 文件结构

```
cf-ai-demo/
├── README.md                    ← 已存在
├── DESIGN-SPEC.md               ← 已存在
├── BUILD-BRIEF.md               ← 你正在看
├── DATA-SOURCES.md              ← 已存在
├── wrangler.toml                ← 你要写
├── package.json                 ← 你要写
├── .gitignore                   ← 你要写
├── src/
│   ├── index.ts                 ← Worker 入口（路由 + API endpoint）
│   ├── routes/
│   │   ├── cache-demo.ts        ← POST /api/cache-demo
│   │   ├── edge-demo.ts         ← POST /api/edge-demo
│   │   ├── routing-demo.ts      ← POST /api/routing-demo/simulate
│   │   └── stats.ts             ← GET  /api/stats
│   ├── lib/
│   │   ├── aig.ts               ← AI Gateway 调用封装
│   │   ├── or.ts                ← OpenRouter 调用封装
│   │   ├── wai.ts               ← Workers AI binding 封装
│   │   └── ratelimit.ts         ← IP 限流（KV 计数）
│   └── types.ts                 ← TypeScript 类型
├── public/                      ← Cloudflare Pages 静态资源
│   ├── index.html               ← 单页应用主屏
│   ├── styles.css               ← 全部样式
│   ├── app.js                   ← 前端逻辑（无框架）
│   └── assets/
│       ├── cf-logo.svg
│       └── or-logo.svg
├── migrations/                  ← D1 数据库 schema
│   └── 0001_initial.sql
└── scripts/
    └── deploy.sh                ← 一键部署脚本
```

---

## 3. Worker API 接口定义

### 3.1 `POST /api/cache-demo`

**请求体**：
```json
{
  "prompt": "string",
  "route": "cf" | "or",
  "session_id": "string (UUID, 客户端生成用于限流)"
}
```

**响应体**（CF 路径示例）：
```json
{
  "text": "Claude 的回复...",
  "latency_ms": 6,
  "cost_usd": 0.0,
  "cache_hit": true,
  "model": "claude-haiku-4.5",
  "route": "cf",
  "headers": {
    "cf-aig-cache-status": "HIT"
  }
}
```

**OR 路径响应**（缓存不命中）：
```json
{
  "text": "Claude 的回复...",
  "latency_ms": 824,
  "cost_usd": 0.012,
  "cache_hit": false,
  "model": "claude-haiku-4.5",
  "route": "or"
}
```

**实现要点**：
- CF 路径：调 AIG built-in OpenRouter endpoint，URL = `https://gateway.ai.cloudflare.com/v1/{CF_ACCOUNT_ID}/{CF_AIG_ID}/openrouter/v1/chat/completions`（注意是 `/openrouter/v1/`，不带 `/api/`），body 含 `model: "deepseek/deepseek-v4-flash:free"`。AIG 自动用 Provider Keys 里配的 OR key 签名。
- 读 response header `cf-aig-cache-status` 判断是否命中
- OR 路径（对照）：直接调 `https://openrouter.ai/api/v1/chat/completions`，model = `deepseek/deepseek-v4-flash:free`
- 用 `performance.now()` 测延迟
- cost_usd：free 模型恒为 `0.00`；保留字段供未来切付费模型用
- 调用前先 ratelimit 检查（参考 §6）
- **Choice B 模拟模式**：若 request body 含 `model: "anthropic/claude-sonnet-4.6"` 或 `"openai/gpt-5"` 且带 flag `preview: true`，后端忽略该 model id 实际打 `deepseek/deepseek-v4-flash:free`，response 头加 `x-preview-mode: true` 告知前端加 banner

### 3.2 `POST /api/edge-demo`

**请求体**：`{ prompt, session_id }`

**响应体**：
```json
{
  "cf": {
    "text": "...",
    "latency_ms": 420,
    "model": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "edge_region": "NRT"
  },
  "or": {
    "text": "...",
    "latency_ms": 1180,
    "model": "meta-llama/llama-3.1-70b-instruct",
    "provider": "deepinfra"
  }
}
```

**实现要点**：
- 并发 fetch 两条路径（`Promise.all`）
- CF 路径用 `env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { prompt })` (Worker binding)
- `edge_region` 来自 `request.cf.colo`
- OR 路径调 `https://openrouter.ai/api/v1/chat/completions`，model = `meta-llama/llama-3.1-70b-instruct`

### 3.3 `POST /api/routing-demo/simulate`

**请求体**：`{ session_id }`

**响应体**：
```json
{
  "events": [
    { "ts": 1716180100000, "route": "cf", "status": "ok",       "vendor": "anthropic", "latency_ms": 340 },
    { "ts": 1716180108000, "route": "cf", "status": "down",     "vendor": "anthropic", "error": "auth_error" },
    { "ts": 1716180108100, "route": "cf", "status": "fallback", "vendor": "openai",    "latency_ms": 410 },
    { "ts": 1716180115000, "route": "or", "status": "5xx",      "vendor": "anthropic", "error": "provider_error" }
  ]
}
```

**实现要点**：
- 不要真改 AIG 配置 — 模拟即可：第二次请求时故意发到一个会 401 的 URL，触发 fallback
- AIG 那边要预先配好 Dynamic Routing：**Primary OpenRouter (built-in) · `deepseek/deepseek-v4-flash:free` / Fallback Workers AI (built-in) · `@cf/meta/llama-3.3-70b-instruct-fp8-fast`**
- OR 那边 `provider.order` 写 `["anthropic"]` + `allow_fallbacks: false` 确保会失败

### 3.4 `GET /api/stats`

**响应体**：
```json
{
  "total_saved_usd": 4.27,
  "cache_hits": 30,
  "total_requests": 47,
  "cache_hit_rate": 0.638
}
```

**实现要点**：
- 数据从 KV 读取
- 客户端每次调用 demo 后调一次 `/api/stats` 刷新仪表

---

## 4. 前端关键交互

### 4.1 主屏布局（参考 DESIGN-SPEC.md §2）

`public/index.html` 单页结构：
```
<header>
  <h1>CF AI Demo · 5 分钟产品对照</h1>
  <div id="savings-meter">本月节省 $<span id="saved">0.00</span></div>
</header>

<section id="prompt-area">
  <textarea id="prompt-input"></textarea>
  <div id="chips"><!-- 6 个预置 prompt --></div>
  <button id="submit">提交</button>
</section>

<nav id="tab-bar">
  <button data-tab="cache">① Response Cache</button>
  <button data-tab="byok">② BYOK 费率</button>
  <button data-tab="routing">③ Dynamic Routing</button>
  <button data-tab="edge">④ 边缘推理</button>
  <button data-tab="observe">⑤ 观测</button>
</nav>

<main id="demo-area">
  <!-- 当前 tab 内容动态注入 -->
</main>

<section id="console-log"><!-- 滚动日志 --></section>

<footer>
  <small>🛡️ Cloudflare 官方声明：不使用 Customer Content 训练模型...</small>
  <button id="fork-cta">⭐ Fork repo</button>
</footer>
```

### 4.2 前端状态管理（`public/app.js` 顶部）

```js
const state = {
  currentPrompt: '',
  history: [],
  totalSaved: 0,
  cacheHits: 0,
  totalRequests: 0,
  activeTab: 'cache',
  sessionId: crypto.randomUUID(),  // 用于限流
}
```

### 4.3 5 个震撼手法的代码指引（参考 DESIGN-SPEC.md §6）

详细 CSS 动画 / Chart.js 配置见 SPEC，CLI 实现时遵守：
- 双路 progress bar：`setInterval(50ms)` 更新宽度
- Cache hit 光晕：CSS `@keyframes cacheHitPulse`，1s ease-out
- CountUp.js 用 `easeOutCubic`
- 状态色切换：CSS `transition: background 0.4s ease-in-out`
- Chart.js scatter `update('none')` 避免重画

---

## 5. wrangler.toml 模板

```toml
name = "cf-ai-demo"
main = "src/index.ts"
compatibility_date = "2026-05-20"

# Pages 静态资源
[assets]
directory = "./public"
binding = "ASSETS"

# Workers AI binding（边缘推理）
[ai]
binding = "AI"

# AI Gateway（具体 ID 由 DATA-SOURCES 提供）
# 在代码里直接拼 URL，无需 binding

# KV 命名空间（限流计数 + 统计）
[[kv_namespaces]]
binding = "DEMO_KV"
id = "<run: wrangler kv:namespace create DEMO_KV>"

# D1 数据库（demo session 历史）
[[d1_databases]]
binding = "DEMO_DB"
database_name = "cf-ai-demo"
database_id = "<run: wrangler d1 create cf-ai-demo>"

# Secrets（不在文件里，用 wrangler secret put 注入）
# 必须：
# - CF_ACCOUNT_ID
# - CF_AIG_ID
# - OPENROUTER_API_KEY
# 可选（高级模式用）：
# - DEEPSEEK_API_KEY
# - MIMO_API_KEY
```

---

## 6. IP 限流实现

`src/lib/ratelimit.ts`：

```typescript
export async function checkRateLimit(env: Env, ip: string): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10)  // YYYY-MM-DD
  const key = `rl:${ip}:${today}`
  const current = parseInt(await env.DEMO_KV.get(key) || '0')
  if (current >= 30) return false  // 超限
  await env.DEMO_KV.put(key, String(current + 1), { expirationTtl: 86400 })
  return true
}
```

调用：
```typescript
const ip = request.headers.get('cf-connecting-ip') || 'unknown'
if (!await checkRateLimit(env, ip)) {
  return new Response(JSON.stringify({ error: 'rate_limit', message: '今日已达 30 次上限，请明天再试或 fork repo 自己跑' }), { status: 429 })
}
```

---

## 7. AI Gateway 配置（人工预先做，不在代码里）

详见 `DATA-SOURCES.md` §3。CLI 不需要写这部分代码，只需在 README 写清楚怎么手动配。

---

## 8. Milestones（按顺序做，每个验收通过再下一个）

### M1 · 基础架构（半天）
- [ ] `npm init` + 安装 wrangler + TypeScript
- [ ] 写 wrangler.toml（不含真实 secrets）
- [ ] 写 `src/index.ts` 路由骨架（5 个 endpoint 返回 mock data）
- [ ] 写 `public/index.html` + `styles.css` + `app.js` 三件套（用 mock data 跑通 UI）
- [ ] `wrangler dev` 本地能跑、5 个 tab 能切换
- **验收**：浏览器访问 `localhost:8787` 看到完整 UI，点 tab 能切，提交按钮能拿到 mock 响应

### M2 · 主线 4 个能力接真后端（1 天）
- [ ] `src/routes/cache-demo.ts`：接 AIG + OR，返回真实 latency / cost / cache_hit
- [ ] `src/routes/edge-demo.ts`：接 Workers AI + OR，并发跑
- [ ] `src/routes/routing-demo.ts`：接 AIG Dynamic Routing
- [ ] 前端 `app.js` 改成调真 API，把响应数据驱动 UI
- **验收**：点提交两次 → CF 卡显示 cache hit + 0ms / OR 卡显示 LIVE + 800ms+

### M3 · 震撼动画 + 辅线（半天）
- [ ] CSS 加入 `cacheHitPulse` 动画
- [ ] 引入 CountUp.js，累计省钱仪表实时跳
- [ ] Chart.js scatter chart 集成（散点图）
- [ ] Dashboard 浮窗（用预录截图轮播）
- [ ] 不训练承诺脚注 + 全栈整合代码对比面板
- **验收**：5 个震撼手法全部见效，肉眼能感受冲击

### M4 · 限流 + 部署（半天）
- [ ] `src/lib/ratelimit.ts` 实现 + 接入所有 API endpoint
- [ ] `wrangler kv:namespace create DEMO_KV` + 更新 wrangler.toml
- [ ] `wrangler d1 create cf-ai-demo` + 写 migration
- [ ] `wrangler secret put OPENROUTER_API_KEY`（必须）+ `CF_ACCOUNT_ID` / `CF_AIG_ID`；可选 `DEEPSEEK_API_KEY` / `MIMO_API_KEY`（高级模式用）
- [ ] `wrangler deploy` 部署到 production
- [ ] 自定义域名绑定（如 `ai-demo.你公司.com`）
- **验收**：公网 URL 可访问，5 个能力都能跑通，超限触发 429

**总工时估算**：2.5 个工作日（不含调试）。

---

## 9. 验收标准（最终交付）

参考 DESIGN-SPEC.md §12：

| 项 | 标准 |
|---|---|
| 首屏加载 | < 2s |
| 5 个状态触发 | 全部成功，无 console error |
| 5 个震撼手法 | 全部见效 |
| 限流 | 31 次请求返回 429 |
| 部署 | `wrangler deploy` 一次成功 |
| 浏览器兼容 | Chrome / Safari / Edge 最新版 |
| 移动 | iPhone / Android 不破图 |

---

## 10. 测试 prompt 清单（CLI 用来验证 demo）

底层默认模型 `deepseek/deepseek-v4-flash:free`，所有 prompt 均通过 AIG Custom Provider 接 OR free。

```
1. "用一句话解释 OpenRouter"（短，主测缓存命中）
2. "帮我写一封感谢老板加薪的邮件"（中，邮件代写）
3. "我们公司有 50 人，想做企业内部 RAG，预算 1 万/月，给我个方案"（长，咨询类）
4. "解释量子纠缠"（长输出，延迟测试）
5. "代码补全：function fibonacci(n) {"（代码场景）
6. "用 emoji 描述一个 happy 的周末"（中文 + emoji，多语言）
```

**关键验证步骤（开发完每个 milestone 跑一遍）**：
- 测试 1 提交 2 次 → 第 2 次 CF 路径返回 `cf-aig-cache-status: HIT`，0ms 0 token
- 测试 2 选择 `claude-sonnet-4.6 [预览模式]` → 响应顶部出现紫色 banner，底层调用 OR free DeepSeek
- 测试 3 触发 Dynamic Routing：手动把 OR Custom Provider key 改错 → 看 AIG 是否切到 WAI Llama 70B
- 测试 4 同 IP 连发 31 次 → 第 31 次返回 429 + 限流提示
- 测试 5 高级模式按钮点 6 次 → 第 6 次拒绝并显示"今日真 vendor 配额已用完"

---

## 11. 部署命令清单

```bash
# 初始化
cd ~/Documents/Code/cf-ai-demo
npm init -y
npm install -D wrangler typescript @cloudflare/workers-types

# 创建 KV + D1
wrangler kv:namespace create DEMO_KV
wrangler d1 create cf-ai-demo

# 注入 secrets（一次性，从 DATA-SOURCES.md 抄 key）
# 必须：
wrangler secret put CF_ACCOUNT_ID
wrangler secret put CF_AIG_ID
wrangler secret put OPENROUTER_API_KEY
# 可选（高级模式用）：
wrangler secret put DEEPSEEK_API_KEY
wrangler secret put MIMO_API_KEY

# 本地开发
wrangler dev

# 部署
wrangler deploy

# 绑定自定义域名（可选）
# 在 Cloudflare dashboard → Workers → 路由 配置
```

---

## 12. 给 CLI 的额外提示

1. **不要随意改 DESIGN-SPEC**：如果实现时发现 spec 有矛盾，提出问题让用户裁决，不要自己改。
2. **配色 / 字体严格按 DESIGN-SPEC §5**：与 OpenRouter 手册保持视觉一致。
3. **5 个震撼手法是 demo 灵魂**：不要为了"简单"省略动画。CSS 60 行能搞定。
4. **不要做 SSR**：纯客户端渲染 + Worker API。
5. **不要引入 React / Vue / Svelte**：原生 HTML + JS 足够，bundle 越小越好。
6. **代码注释**：每个 endpoint 顶部用一段注释说明"这个 endpoint 演示什么能力"，方便后续维护。
7. **commit message**：每个 milestone 一个 commit，message 写明 "M1: ..." / "M2: ..."。

---

**版本**：v1.0 · 2026-05-20
**对接对象**：Claude Code CLI
**预估工时**：2.5 工作日
