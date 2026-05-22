# CF AI Demo · 设计归档

> 角色分工：
> - **架构师 / 总规划**：本目录文档作者 — 决策、设计、规范、spec
> - **开发**：Claude Code CLI — 拿 spec 出代码
> - **验收**：你 — 串联 + 拍板

## 一句话定位

一个**部署在 Cloudflare 上的 web 应用**，5 分钟内让客户亲眼看到「CF AI Gateway 比 OpenRouter 多哪些产品能力」，每个能力都能现场点按钮立即触发 demo，不是视频、不是 PPT。

## 文件结构

```
cf-ai-demo/
├── README.md                   ← 你正在看
├── DESIGN-SPEC.md              ← 完整产品 / UX / 视觉规范（开发要照着做）
├── BUILD-BRIEF.md              ← 给 Claude Code CLI 的开发任务清单（按里程碑拆）
├── DATA-SOURCES.md             ← 接入哪些 vendor / 哪个 model / 预算 / API key 列表
└── screens/                    ← 静态 mockup（HTML）· 可先给客户预览
    ├── 01-landing.html
    ├── 02-first-submit.html
    ├── 03-cache-hit.html
    ├── 04-fallback.html
    └── 05-cost-calc.html
```

## 核心设计决策（已拍板）

### 选题
- **不是模型 PK**，是**产品对比**
- 主轴：CF AI Gateway vs OpenRouter（同品类对标）
- 底层模型固定为 Claude Haiku 4.5（道具，不抢戏）

### 5 分钟主线 4 个现场爆点（从手册 §8 抽取）

| # | 能力 | 现场怎么演 |
|---|---|---|
| 1 | **Response Cache** | 同 prompt 提交 2 次，CF ⚡ 6ms / $0.00，OR 仍 1.2s / $0.012 |
| 2 | **BYOK 0% vs OR BYOK 5%** | 拖滑块设月 token 消费，实时算账单差（OR 前 1M req/月免费） |
| 3 | **Dynamic Routing** | 故意把 AIG-BYOK MiMo（闭源 vendor 主路径）弄失败，AIG 自动 fallback 到 Workers AI Llama 70B（**CF 全栈内跨产品兜底**）；右侧 OR 直连对照同时段无 fallback 配置 → 5xx |
| 4 | **边缘推理 (Workers AI)** | Llama 70B 通过 WAI 边缘 vs OR 走美西 provider，延迟对比 |

### 辅线 3 个补充（不抢主线）

| # | 内容 | 怎么呈现 |
|---|---|---|
| 5 | 观测 / 日志 | 一键打开 AIG Dashboard 截图浮窗 |
| 6 | 不训练承诺 | 底部一句话 + CF 官方政策原文链接 |
| 7 | 全栈整合 | 代码对比折叠面板（env.AI.run() vs HTTP fetch） |

### 「震撼」靠 5 个前端视觉手法

1. **双路并排实时 progress bar** — 让"快"被看到
2. **缓存命中 ⚡ 0ms 闪光** — CF 卡片绿色光晕，OR 还在转圈
3. **累计省钱仪表实时跳数字** — CountUp 动画 + 每次缓存命中触发
4. **Dynamic Routing 状态色实时切** — 红→黄→绿 + console log 滚动
5. **延迟散点实时填充** — N 次请求后 CF 集中左下、OR 散在右上

详细技术实现见 `DESIGN-SPEC.md`。

## 技术栈（v2 · $0 方案）

| 层 | 选型 |
|---|---|
| 前端 | Cloudflare Pages（静态 HTML + 少量 JS） |
| 后端 | Cloudflare Workers（单个 Worker，多 endpoint） |
| 网关 | Cloudflare AI Gateway（demo 主角） |
| 边缘推理 | Cloudflare Workers AI（Llama 3.1 70B fp8-fast） |
| **主底层模型** | `deepseek/deepseek-v4-flash:free` via AIG Custom Provider → OpenRouter |
| **闭源演示** | Choice B 模拟模式（UI 显 Claude/GPT，实际打 DS free，诚实标注） |

<sub>※ 主底层模型抓取日 2026-05-20，OR free 模型清单动态变化（详见 DATA-SOURCES §5.2 末"OR free 模型稳定性"）。</sub>
| 高级模式 | 用户已有 DS / MiMo key，按钮触发真演，日 5 次保护配额 |
| 数据存储 | D1（demo session 历史）+ KV（统计 + 限流计数） |
| 图表库 | Chart.js（CDN）+ CountUp.js |

## 预算（v2 · 全免费）

| 项 | 金额 |
|---|---|
| Cloudflare（Workers AI / AIG / Pages / KV / D1） | $0 |
| OpenRouter（free tier 50 RPD） | $0 |
| DeepSeek / MiMo key（已有，仅高级模式调用） | $0 |
| **合计起步预算** | **$0** |

按 AIG cache 命中率 50% 估算，4 层兜底（AIG cache / OR free 50 RPD / WAI 10K neurons / 高级模式独立 5/day）足以撑客户访问量。如 OR free quota 不够可加 OR 账号轮转。

## 嵌入旧资产

之前的 OpenRouter 对比手册（`../openrouter-handbook.html`）的 **Section 8 G 段（数据训练政策）** + **Section 6 账单结构图** 可以作为 demo 的"详情扩展"链接 — 客户在 demo 里点"了解更多"跳到手册对应章节。

## 待你拍板再继续

✅ 设计方向同意 → 我接着写 `DESIGN-SPEC.md`（完整产品规范，~500 行）
✅ 设计方向同意 → 我接着写 `BUILD-BRIEF.md`（给 Claude Code 的开发任务清单 + 文件结构 + 接口定义）
⏸️ 还要调整 → 直接说改哪里

## 备忘

- demo 不是为了卖模型，是凸显 **CF AI Gateway 治理产品** 的功能差异
- 模型只是道具，主角是 7 个产品能力对照
- 客户带走的不是模型测评报告，是"我现在用的网关缺这 5 项治理"的觉醒
- 终极目标：客户在 demo 里看完 → 主动问"怎么从 OR 切到 CF" → 销售 lead 自然沉淀
