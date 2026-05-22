# CF AI Demo · 设计规范

> 给 Claude Code 开发用的完整产品 / UX / 视觉 / 互动 spec。
> 所有数据来源：仅引用官方文档（OR / CF / vendor 官方）。规范来自手册 §8。

---

## 0. 概述

### 一句话产品定位
**部署在 Cloudflare 上的可交互 web 应用，5 分钟内让客户亲眼看到 CF AI Gateway 比 OpenRouter 多哪些产品能力，每个能力都能现场点按钮立即触发演示。**

### 主角是产品，不是模型 ⚠️ 核心认知

- ❌ 不是"5 个模型 PK 谁回答好"
- ✅ 是"同一个底层模型 + 同一个 prompt，CF AIG 路径 vs OR 路径 的**产品能力差异**"
- 底层模型固定为 `deepseek/deepseek-v4-flash:free`（OR free，**$0 预算**），它只是给治理能力提供请求-响应载体的**道具**
- 客户离场记得 "AIG 有 cache / Dynamic Routing / BYOK 0%"，**不评估模型能力**

<sub>※ 主底层模型抓取日 2026-05-20，OR free 模型清单动态变化（详见 DATA-SOURCES §5.2 末"OR free 模型稳定性"）。如 v4-flash 也下线，按 §5.2 推荐次序切备选。</sub>

### 目标客户分型（决定优先讲哪个能力）

| 客户类型 | 现状 | 主推能力 |
|---|---|---|
| 已用 OpenAI 直连 | 没缓存、没限流、key 失控 | Response Cache + Rate Limit + 观测 |
| 已用 OpenRouter | BYOK 5% 平台费 + 没 response cache | Cache + BYOK 0% |
| 已用 Bedrock / Azure | 跨云锁定、模型受限 | Dynamic Routing 跨厂商 fallback |
| 自建 RAG / Agent | 拼装疲劳 | 全栈整合 + Workers AI 边缘 |
| 评估中 | 还没下决心 | 免费 tier + 30 分钟 PoC |

---

## 1. 用户旅程 · 5 分钟主流程

### 时间轴

```
0:00  ─ 客户打开 demo URL
0:30  ⭐ WOW 1 · 双路并排 progress bar 跑同一 prompt
1:00  ⭐ WOW 2 · 再点一次提交 → CF 缓存命中 0ms 闪光
2:00  ⭐ WOW 3 · 拖滑块 → 月账单对比 CF $0 / OR $500
3:00  ⭐ WOW 4 · 点"模拟 vendor 故障" → CF 自动 fallback / OR 5xx
4:00  ⭐ WOW 5 · 切到"边缘推理" → WAI Llama 70B 实测低延迟
4:30  辅线 · AIG dashboard 截图浮窗 + 不训练承诺脚注
5:00  Fork CTA · 客户带走 repo
```

### 每个时刻的客户感知（销售视角）

| 时刻 | 客户心理 | 销售话术钩子 |
|---|---|---|
| 0:30 | "原来 CF 能调 Claude / GPT？" | "AIG 4 种路径全接：built-in / BYOK / Unified Billing / Custom Provider。当前 demo 跑免费模型展示能力，真要接 Claude 改个 key 就行" |
| 1:00 | "等等，第二次为啥这么快还 0 token？" | "Response Cache —— 重复请求<strong>完全不调用上游</strong>，连 OR free 50 RPD 配额都不消耗。这是 OR 自己网关没有的" |
| 2:00 | "BYOK 5% 平台费一年烧 6,000？" | "BYOK 路径 CF 0% 手续费 + 缓存省的 OR 调用 = 你应用付费的那天就是真金白银（OR 前 1M req/月免费）" |
| 3:00 | "OR 限流 / 上游挂了怎么办？" | "Dynamic Routing 现场点按钮 → OR 故意失败 → CF 自有 GPU Workers AI 接管，**跨产品 fallback**" |
| 4:00 | "Llama 70B 居然这么快" | "Workers AI 自有 GPU + 全球 300+ 边缘节点，OR 走第三方 provider 做不到" |
| 5:00 | "我想自己跑一遍" | "Fork repo + 改 wrangler.toml + 部署 — 30 分钟你就能复刻 demo 给你客户看，全程 $0" |

---

## 2. 屏幕规格

### 主界面布局（单页应用，全部在一屏）

```
┌─────────────────────────────────────────────────────────────────┐
│ [Header] CF AI Demo · 5 分钟产品对照     [本月节省 $X.XX]      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│ [Prompt Input]                                                  │
│ [chips: 客服 FAQ / 邮件代写 / 代码 / 摘要 / 数据分析 / 中文]   │
│                                                                 │
│ [Capability Tab Bar]                                            │
│ ┌─ ① Cache  ② BYOK 费率  ③ Routing  ④ 边缘  ⑤ 观测 ─┐         │
│ └────────────────────────────────────────────────────┘         │
│                                                                 │
│ [Capability Demo Area · 当前 tab 内容]                          │
│   ┌──────────────────┐  ┌──────────────────┐                   │
│   │ ⭐ CF AI Gateway │  │ OpenRouter       │                   │
│   │ ──────────────   │  │ ──────────────   │                   │
│   │ progress bar     │  │ progress bar     │                   │
│   │ ⚡ 6ms · $0.00  │  │ 824ms · $0.012   │                   │
│   └──────────────────┘  └──────────────────┘                   │
│                                                                 │
│ [Console / Log Stream] - 滚动显示每次请求详情                  │
│                                                                 │
│ [Footer] · 不训练承诺脚注 + Fork GitHub 按钮                   │
└─────────────────────────────────────────────────────────────────┘
```

### 屏幕状态机（5 个核心状态）

| 状态 | 触发 | 视觉重点 |
|---|---|---|
| **S0 Landing** | 客户首次访问 | 空 input + 6 chips + 双路 placeholder "等待提交" |
| **S1 First Submit** | 点提交 | 双路并排 LIVE progress bar，数字实时滚 |
| **S2 Cache Hit** | 同 prompt 再点一次 | CF 卡 ⚡ 0ms 绿光晕，OR 卡仍在跑 |
| **S3 Fallback Demo** | 点"模拟故障"按钮 | console log 实时打：✓→✗→↳ 切换 |
| **S4 Cost Calc** | 切到 BYOK 费率 tab + 拖滑块 | 双柱状条 + 数字滚动 |

详见 §3 每个能力的具体规格。

---

## 3. 主线 4 个能力详细规格

### 3.1 ① Response Cache 演示

**触发**：点 "▶ 演示 Response Cache" 按钮 + 输入或选 prompt → 提交

**交互流**：
1. 客户输入 prompt（或选 chip）→ 点"提交"
2. **第一次提交**：两路并排各发请求（CF AIG / OR），progress bar 实时跑，5 秒内拿到结果
3. **再点一次"提交"**（同 prompt）：
   - CF 路径：response header `cf-aig-cache-status: HIT` → UI 即刻显示 `⚡ 6ms · $0.00`，卡片浅绿光晕脉冲 1 秒
   - OR 路径：仍正常调用，progress bar 继续跑到 800ms+

**后端 endpoint**：
- `POST /api/cache-demo` → body `{prompt, route: "cf"|"or"}` → 返回 `{text, latency_ms, cost_usd, cache_hit}`

**UI 反馈细节**：
- CF 卡片光晕：`box-shadow: 0 0 24px rgba(151,196,89,0.6)`，1s 后消失
- 延迟数字字号：22px monospace
- 状态徽标：HIT 绿色 + ⚡ icon / LIVE 红色 + 🔄 icon
- 底部累计统计：「本次缓存节省 $X.XX · 命中率 X%」实时滚动

**客户感知**："等等？同样的问题第二次居然 0 钱？"

---

### 3.2 ② BYOK 手续费对比

**触发**：切到 "BYOK 费率" tab，自动出现成本计算器

**交互流**：
1. 默认状态显示 "假设月 token 消费 $10,000"
2. 客户拖滑块（$1k / $10k / $100k / $1M）
3. 三条横向柱状条实时变长 + 数字滚动：
   - **Vendor 直连**：$10,000
   - **CF AIG BYOK**：$10,000 + $0（绿色）
   - **OR BYOK**（前 1M req/月免费，超出 5%）：$10,000 + **$500（红色）**

**后端 endpoint**：纯前端计算，无需后端

**UI 反馈细节**：
- 滑块下方："你的应用每月预估 token 消费"
- 柱状条上方："对应该路径的月总账单"
- 红色块用动画从 0 → 全宽 0.5 秒
- 滑块到 $100k 时，CF 节省数字变成 $5,000 / 月 + 标签"省一辆 iPhone Pro Max"

**客户感知**："$500/月 = 一年 $6,000 = 我招个实习生的成本"（注：OR 前 1M req/月 BYOK 免费，超出后 5%）

---

### 3.3 ③ Dynamic Routing 故障演练

**触发**：切到 "Dynamic Routing" tab → 点"模拟 vendor 故障"按钮

**交互流**：
1. 显示 routing 配置可视化（Primary: **OR Custom Provider · `deepseek-v4-flash:free`** · Fallback: **CF Workers AI · `Llama-3.1-70b`**）
2. 点击按钮 → 后端把 OR Custom Provider 的 base URL 临时改成会 401 的地址
3. 自动发起一个测试请求
4. console log 实时打印：
   ```
   [15:42:01] CF AIG · OR-free OK · 320ms
   [15:42:08] ⚠ OR rate_limit_exceeded
   [15:42:08] ↳ AIG fallback → Workers AI Llama 70B 边缘节点 · 380ms · 成功
   ─────────────
   [15:42:15] OR · provider.order 切换失败 · 5xx
   ```
5. 卡片状态色实时切：绿 → 红 → 蓝

**后端 endpoint**：
- `POST /api/routing-demo/simulate-failure` → 模拟一次故障 + 触发 fallback
- 实际不动 production AIG 配置，只在临时 demo 环境中模拟

**UI 反馈细节**：
- console 用 monospace + 颜色编码（绿 ✓ / 红 ✗ / 蓝 ↳）
- 状态卡片色块动画：渐变过渡 0.4s
- 顶部加一个"应用持续运行"绿灯，故障期间不变色（强调 fallback 让客户无感）

**客户感知**："OpenAI 真要挂了我也不怕"

---

### 3.4 ④ Workers AI 边缘推理

**触发**：切到 "边缘推理" tab → 自动跑一次对比

**交互流**：
1. 显示双路对比：
   - **左**：CF Workers AI · `@cf/meta/llama-3.3-70b-instruct-fp8-fast` · 边缘节点
   - **右**：OpenRouter · `meta-llama/llama-3.1-70b-instruct` · DeepInfra / Together 第三方
2. 同一 prompt 同时发请求
3. 左边 progress bar 跑到 ~400ms 完成，右边跑到 ~1100ms
4. 显示 winner：「CF 比 OR 快 ~700ms · 减少 ~64% 延迟」

**后端 endpoint**：
- `POST /api/edge-demo` → body `{prompt}` → 同时调 WAI + OR，返回两路结果

**UI 反馈细节**：
- 显示客户当前所在 region（用 CF `cf-connecting-ip` 检测）"你在 Tokyo · CF 边缘节点：NRT"
- 左卡延迟数字绿色，右卡红色
- 底部说明：「Workers AI 在全球 300+ 边缘节点；OR 走第三方 provider 通常是美西」

**客户感知**："网页类应用对延迟敏感，CF 边缘对我有用"

---

## 4. 辅线 3 个补充

### 4.1 ⑤ AIG Dashboard 截图浮窗

**触发**：点顶部"📊 看 dashboard"按钮

**交互流**：
- 弹出全屏 modal 显示 AIG dashboard 真实截图（不是真的连后台，是预录的截图轮播）
- 4 个标签页：总览 / 时序图 / 缓存命中分布 / 错误率

**目的**：让客户看到 CF 自己的 dashboard 界面，触发"我也想要"

### 4.2 不训练承诺脚注

**位置**：footer 一行小字

```
🛡️ Cloudflare 官方声明：不使用 Customer Content 训练 Workers AI 模型。
   原文 + 政策详情 →
```

**链接到**：`https://developers.cloudflare.com/workers-ai/platform/data-usage/`

### 4.3 全栈整合代码对比

**位置**：右下角"代码对比"折叠按钮，默认收起

**展开后**：

```
CF Workers binding（3 行）          OR HTTP fetch（8 行）
──────────────────────              ──────────────────────
const resp = await env.AI.run(      const resp = await fetch(
  "@cf/meta/llama-3.1-70b",            "https://openrouter.ai/api/...",
  { prompt }                           {
)                                       method: "POST",
                                        headers: { Auth: `Bearer ${key}` },
                                        body: JSON.stringify({...})
                                       }
                                     )
                                     const data = await resp.json()
```

**目的**：技术评估者一眼看到 CF 栈集成的开发体验差异

---

## 5. 视觉系统

### 配色（与 OpenRouter 手册保持一致）

```css
--bg:        #fafbfc;   /* 页面背景 */
--panel:     #ffffff;   /* 卡片白底 */
--panel-2:   #f3f4f6;   /* 次级面板 */
--border:    #e5e7eb;
--text:      #111827;
--muted:     #6b7280;
--accent:    #0e7490;   /* CF teal 主色 */
--accent-2:  #6d28d9;   /* violet 强调 */
--green:     #047857;   /* CF win / cache hit */
--orange:    #c2410c;   /* warning / OR 付费 */
--red:       #b91c1c;   /* 故障 / 加价 */
--cf-bg:     #ecfdf5;   /* CF 卡片浅底 */
--or-bg:     #fff7ed;   /* OR 卡片浅底 */
```

### 字体

```
默认：-apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif
数字 / 代码：JetBrains Mono, Menlo, monospace
```

### 间距

- 卡片 padding：14–18px
- 卡片圆角：`var(--border-radius-md)` = 8px / `-lg` = 12px
- Section 间距：1.25rem
- 卡片间距：8–12px

### 动画时序

| 元素 | duration | easing |
|---|---|---|
| Progress bar 增长 | 实时（根据 ms） | linear |
| Cache hit 光晕 | 1s | ease-out |
| 状态色切换 | 0.4s | ease-in-out |
| 数字滚动（CountUp） | 0.8–1.2s | easeOutCubic |
| Modal 弹出 | 0.3s | ease-out |
| Tab 切换 | 0.2s | ease |

---

## 5.5. 底层模型策略与 Choice B 模拟模式（重要）

### 5.5.1 默认底层模型

固定 `deepseek/deepseek-v4-flash:free`，通过 AIG Custom Provider 接 OR。理由见 DATA-SOURCES.md §5。

UI 模型选项卡顺序：
1. `deepseek/deepseek-v4-flash:free` · ✓ 默认选中
2. `qwen/qwen3-30b-a3b:free` · 中文场景备选
3. `meta-llama/llama-3.3-70b-instruct:free` · 英文场景备选
4. `anthropic/claude-sonnet-4.6` `[预览模式]` · Choice B
5. `openai/gpt-5` `[预览模式]` · Choice B
6. 高级模式按钮 → 揭示 DS / MiMo 真闭源（限 5/天）

### 5.5.2 Choice B 模拟模式实现

**触发条件**：客户选了 #4 或 #5 任一"[预览模式]"模型

**后端行为**：
- 实际调用 `deepseek/deepseek-v4-flash:free`
- 不冒充 Claude / GPT 品牌
- 不修改响应内容本身

**UI 诚实标注（3 处必做）**：

① 模型选项卡显示：
```
Claude Sonnet 4.6 [预览模式]   ← 灰色 [预览模式] 后缀
```

② 响应框顶部 banner（浅紫色 #f5f3ff 底，violet 边）：
```
⚠️ 本路径演示 AIG 治理能力 · 底层实际调用 OR `deepseek-v4-flash:free`
   如需真实 Claude 输出，请配自己的 Anthropic key（详见 Fork repo）
```

③ "[预览模式]" 文字旁加 ⓘ 小问号，hover tooltip：
```
AIG 完整支持 Claude / GPT / Gemini 等闭源 vendor 的 BYOK + Unified Billing 接入。
此演示为体现治理能力（缓存 / 路由 / 限流），底层使用 OR free 模型。
查看真实 AIG 接入文档 →
```

### 5.5.3 高级模式 · 真闭源演示（DS / MiMo）

**入口**：主界面右下角"🔓 高级模式 · 真闭源 vendor"按钮（默认折叠）

**展开后**：显示 2 个按钮
- "用 DeepSeek API 真实演示一次（剩余 X/5）"
- "用 MiMo API 真实演示一次（剩余 X/5）"

**调用前 confirm 弹窗**：
```
此次演示将实际消耗你的 DeepSeek key 配额（用户已持有）
今日剩余 4 次 · 是否继续？
[取消] [确认演示]
```

**响应特殊标识**：
- 浅绿底（区别于 Choice B 的浅紫）
- Banner："✓ 真闭源 vendor 演示 · AIG BYOK 路径"
- 显示真实 latency / cost 数据

**核心目的**：让客户看到 **AIG dashboard 里真实记录了非主流 vendor 调用**，验证 "AIG 真的支持你说的所有 vendor"

---

## 6. 5 大震撼手法的技术实现细节

### 手法 1 · 双路并排 progress bar

- 前端用 `setInterval(50ms)` 更新进度条宽度
- 进度条宽度 = `当前已用 ms / 预估总 ms × 100%`，预估总 ms = 后端首字节返回时的 estimate
- streaming response 拿到首字节后实际填充
- CF 路径预估更短（450ms），OR 路径预估更长（1200ms）—— 拉开视觉差

### 手法 2 · Cache hit 0ms 闪光

- 检测 response header `cf-aig-cache-status: HIT`
- 触发 CSS animation：
  ```css
  @keyframes cacheHitPulse {
    0% { box-shadow: 0 0 0 rgba(151,196,89,0); }
    50% { box-shadow: 0 0 24px rgba(151,196,89,0.8); }
    100% { box-shadow: 0 0 0 rgba(151,196,89,0); }
  }
  .card.cache-hit { animation: cacheHitPulse 1s ease-out; }
  ```
- 延迟数字直接从 800ms 跳到 6ms（不是动画过渡，是瞬间替换）—— 视觉跳跃感更强

### 手法 3 · 累计省钱仪表

- 用 `countUp.js` 库（CDN）
- 每次缓存命中事件触发 `countUp.update(累计省下 + 当前节省)`
- 数字跳跃时背景闪一下 `#ecfdf5`，0.3s 退色

### 手法 4 · Dynamic Routing 状态色

- console log 用 `<div>` 逐行 append，每行附时间戳
- 卡片色块用 CSS class 切换：`.status-ok` / `.status-down` / `.status-fallback`，配合 `transition: background 0.4s`
- "应用持续运行"绿灯始终亮（强化"无感"）

### 手法 5 · 延迟散点图

- 用 Chart.js scatter chart
- 每次请求成功后 `chart.data.datasets[0].data.push({x: ms, y: count})`，`chart.update('none')` 无动画刷新（避免每次重画）
- CF 数据集深绿色，OR 数据集深橙色
- 跑 20 次后规律可见

---

## 7. 数据流 / 状态管理

### 前端状态（无需框架，纯 JS）

```js
const state = {
  currentPrompt: '',
  history: [],          // 每次请求的 {prompt, route, result, latency, cost, cacheHit, ts}
  totalSaved: 0,        // 累计节省 $
  cacheHits: 0,
  totalRequests: 0,
  cacheHitRate: 0,
  activeTab: 'cache',   // 'cache' | 'byok' | 'routing' | 'edge'
}
```

### 后端 API（Cloudflare Worker）

```
POST /api/cache-demo            { prompt, route } → { text, latency, cost, cacheHit }
POST /api/edge-demo             { prompt } → { cf: {...}, or: {...} }
POST /api/routing-demo/simulate { } → { events: [...] }
GET  /api/stats                 → 累计统计（由 KV 存储）
```

### KV 存储

- key: `demo:stats:total_saved` → 累计省下美元数
- key: `demo:stats:cache_hits` → 缓存命中次数
- key: `demo:stats:requests` → 总请求数

### AI Gateway

- 主 Gateway：`cf-ai-demo-main`
- 配置：所有路径走 BYOK，启用 caching（TTL 5 分钟），启用日志
- Dashboard URL：留 footer 链接

---

## 8. 文案规范

### 按钮文字

| 场景 | 文字 |
|---|---|
| 提交按钮 | "提交" / "再提交一次（看缓存）" |
| 模拟故障 | "▶ 模拟 vendor 故障" |
| 看 dashboard | "📊 看 AIG Dashboard" |
| Fork | "⭐ Fork repo · 5 分钟自己跑" |

### 状态文字

| 状态 | 文字 |
|---|---|
| 缓存命中 | "⚡ CACHE HIT · $0.00" |
| 实时跑 | "🔄 LIVE · 付费中" |
| 故障切换 | "⚠ Fallback 已接管" |

### 数字格式

- 延迟：整数 + ms（例 `824ms`）
- 价格 < $1：3 位小数（例 `$0.012`）
- 价格 ≥ $1：2 位小数（例 `$550.00`）
- 百分比：1 位小数 或整数（例 `64%`）

---

## 9. 响应式 & 移动适配

| 屏宽 | 布局 |
|---|---|
| ≥ 1400px | 全功能，双路并排，所有 chip 单行 |
| 1024–1400px | 双路保持并排，chip 换行 |
| 768–1024px | 双路改竖排（CF 上 / OR 下），保持对比 |
| < 768px（手机） | 极简模式，只显示当前 tab + 双路竖排 + 隐藏 console |

---

## 10. 限流策略

> 2026-05-21 v2.2 修订：移除通用 IP 30/day 限流。4 层兜底已够：AIG cache（重复请求不消耗上游）/ OR free 50 RPD（vendor 自然限）/ Workers AI 10K neurons/day / 高级模式独立 5/day（保护用户真 vendor key 配额）。

- **高级模式真闭源 vendor** · 日 5 次/vendor（KV `adv:{ds|mimo}:global:{date}`，DATA-SOURCES §5.6）
- 超限返回 `429 advanced_quota_exhausted · 明天再试或自配 key`
- OR free quota 耗尽 → 自动 fallback 到 Workers AI（Dynamic Routing demo 故事）

---

## 11. 嵌入旧资产

- Demo 底部"了解更多" → 链 `~/Documents/Code/cf-ai-demo/../../outputs/openrouter-handbook.html` 的 `#cf-deep` 章节
- 客户在 demo 里看完 → 跳到手册看完整 22 维度对比 → 全方位被打动

---

## 12. 验收标准

| 项 | 标准 |
|---|---|
| 首屏加载 | < 2s（含 Chart.js / CountUp.js CDN） |
| 5 个状态 | 全部能触发，无 console error |
| 5 个震撼手法 | 全部见效（光晕、滚动数字、状态色、散点） |
| 限流 | 第 31 次请求返回 429 |
| 文档 | README.md 在 demo 根目录解释怎么 fork |
| 部署 | wrangler deploy 一次成功，URL 可访问 |
| 浏览器 | Chrome / Safari / Edge 最新版无 layout 错位 |
| 移动 | iPhone Safari / Pixel Chrome 不破图 |

---

## 13. 不做什么（避免范围蔓延）

- ❌ 不做用户系统（无登录注册）
- ❌ 不做收费 / 付费墙
- ❌ 不接超过 5 个底层模型（避免 demo 复杂化）
- ❌ 不做"AI 模型质量对比"（已多次澄清这不是模型 PK）
- ❌ 不做 Agent / RAG / Vectorize 演示（留到后续 demo）

---

## 附录 · 决策日志

| 日期 | 决策 | 理由 |
|---|---|---|
| 2026-05-20 | 选题从"5 模型对照"改为"网关产品对比" | CF 不卖模型，要凸显治理产品 |
| 2026-05-20 | 主线 4 个能力（Cache / BYOK / Routing / 边缘） | 现场可演 + 客户可感知 |
| 2026-05-20 v1 | 底层模型 Claude Haiku 4.5（$10 预算） | 真闭源 vendor 演示效果好 |
| 2026-05-20 | demo 部署在 ~/Documents/Code/cf-ai-demo/ | 用户 Code 项目集中位置 |
| **2026-05-21 v2** | **底层模型改 `deepseek/deepseek-v3:free`（$0 预算）** | 用户无法充 Anthropic；demo 主体是治理能力非模型 PK |
| **2026-05-20 v2.1** | **主底层 `v3:free` → `v4-flash:free`** | OR 已下线 `v3:free` 端点（CLI 实测 HTTP 400 `not a valid model ID`）；同步修正 §3 中 AIG URL 路径，去掉 `/openrouter/` 后面那截 `/api/v1/`（详 DATA-SOURCES §3.3.1） |
| **2026-05-21 v2** | **闭源用 Choice B 模拟模式 + 高级模式 DS/MiMo 真演** | 诚实标注前提下，零预算讲透"AIG 支持闭源"故事 |
| **2026-05-21 v2** | **Dynamic Routing fallback 改 Workers AI Llama 70B** | 跨产品 fallback 故事比 OR→OpenAI 更精彩 |
| **2026-05-21 v2.2** | **移除通用 IP 30/day 限流** | 4 层兜底（AIG cache / OR free 50 RPD / WAI 10K neurons / 高级模式独立限）已够；通用 IP 限流主要卡 dev 自己。高级模式 5/day 保留 |

---

**版本**：v2.0 · 2026-05-21 · $0 全免费 + Choice B 模拟模式
**作者**：架构师（Claude）
**开发**：Claude Code CLI
**验收**：项目主理人
