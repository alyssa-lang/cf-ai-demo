/**
 * 模型 catalog + 计费路径 schema · v3
 *
 * 来源：openrouter-handbook.html §5/§B.2 · cloudflare-ai-handbook.html §4/§12 · 抓取日 2026-05-21
 *
 * priceIn / priceOut 单位：USD per 1M tokens（vendor 单价；OR 不加价透传）
 * real=true 表示 demo 真调用；real=false 表示 mock 路径示意（key 未配）
 */

export const OR_MODELS = [
  // 免费 · OR free tier · 50 RPD/IP · 实测可用
  { id: "deepseek/deepseek-v4-flash:free",          label: "deepseek-v4-flash:free",        group: "free", real: true,  priceIn: 0,    priceOut: 0    },
  { id: "qwen/qwen3-coder:free",                    label: "qwen3-coder:free",              group: "free", real: true,  priceIn: 0,    priceOut: 0    },
  { id: "meta-llama/llama-3.3-70b-instruct:free",   label: "llama-3.3-70b-instruct:free",   group: "free", real: true,  priceIn: 0,    priceOut: 0    },
  { id: "openai/gpt-oss-20b:free",                  label: "gpt-oss-20b:free",              group: "free", real: true,  priceIn: 0,    priceOut: 0    },

  // 付费闭源 · 大多 demo 不真调用（无 OR 余额），xiaomi BYOK 已配可真调
  { id: "openai/gpt-5",                             label: "GPT-5",                         group: "paid-closed", real: false, priceIn: 1.25,  priceOut: 10.0  },
  { id: "anthropic/claude-sonnet-4.6",              label: "Claude Sonnet 4.6",             group: "paid-closed", real: false, priceIn: 3.0,   priceOut: 15.0  },
  { id: "anthropic/claude-opus-4.7",                label: "Claude Opus 4.7",               group: "paid-closed", real: false, priceIn: 5.0,   priceOut: 25.0  },
  { id: "anthropic/claude-haiku-4.5",               label: "Claude Haiku 4.5",              group: "paid-closed", real: false, priceIn: 1.0,   priceOut: 5.0   },
  { id: "google/gemini-2.5-flash",                  label: "Gemini 2.5 Flash",              group: "paid-closed", real: false, priceIn: 0.30,  priceOut: 2.5   },
  { id: "deepseek/deepseek-v4-pro",                 label: "DeepSeek v4 Pro",               group: "paid-closed", real: false, priceIn: 0.435, priceOut: 0.87  },
  { id: "xiaomi/mimo-v2.5",                         label: "Xiaomi MiMo v2.5 (BYOK)",       group: "paid-closed", real: true,  priceIn: 0.10,  priceOut: 0.40, providerOnly: ["xiaomi"] },

  // 付费开源（OR 上的第三方 provider）
  { id: "meta-llama/llama-3.3-70b-instruct",        label: "llama-3.3-70b-instruct",        group: "paid-open",   real: false, priceIn: 0.12,  priceOut: 0.30  },
];

export const CF_MODELS = [
  // Workers AI 托管 · 免费 10K neurons/day · 真调用 · 默认用 8b 保证 demo 流畅，大模型留可选
  { id: "@cf/meta/llama-3.1-8b-instruct",           stack: "aig-wai",     label: "WAI · llama-3.1-8b (快 · 默认)",   group: "wai", real: true,  neurons: 110,  priceIn: 0,     priceOut: 0     },
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", stack: "aig-wai",     label: "WAI · llama-3.3-70b-fp8-fast (大模型)", group: "wai", real: true,  neurons: 850,  priceIn: 0,     priceOut: 0     },
  { id: "@cf/moonshotai/kimi-k2.6",                 stack: "aig-wai",     label: "WAI · kimi-k2.6 (Vision)",         group: "wai", real: true,  neurons: 1200, priceIn: 0,     priceOut: 0     },
  { id: "@cf/qwen/qwen3-30b-a3b-fp8",               stack: "aig-wai",     label: "WAI · qwen3-30b-a3b-fp8",          group: "wai", real: true,  neurons: 380,  priceIn: 0,     priceOut: 0     },

  // AIG · BYOK · Custom Provider · key 已绑在 dashboard
  { id: "mimo-v2.5",                                stack: "aig-mimo",    label: "AIG·Custom · mimo-v2.5 (小米)",     group: "aig-custom-byok", real: true,  priceIn: 0.10, priceOut: 0.40, vendorRef: "https://aistudio.xiaomi.com" },

  // AIG · BYOK · Built-in · DEEPSEEK_API_KEY 已配
  { id: "deepseek-chat",                            stack: "aig-ds",      label: "AIG·Built-in · deepseek-chat",     group: "aig-builtin-byok", real: true,  priceIn: 0.27, priceOut: 1.10, vendorRef: "https://api-docs.deepseek.com/quick_start/pricing" },

  // AIG · BYOK · Built-in · key 未配（路径示意 mock）
  { id: "anthropic/claude-sonnet-4.6",              stack: "aig-builtin", label: "AIG·Built-in · Claude Sonnet 4.6", group: "aig-builtin-mock", real: false, priceIn: 3.0,   priceOut: 15.0 },
  { id: "openai/gpt-5",                             stack: "aig-builtin", label: "AIG·Built-in · GPT-5",             group: "aig-builtin-mock", real: false, priceIn: 1.25,  priceOut: 10.0 },
  { id: "google/gemini-2.5-flash",                  stack: "aig-builtin", label: "AIG·Built-in · Gemini 2.5 Flash",  group: "aig-builtin-mock", real: false, priceIn: 0.30,  priceOut: 2.5  },
];

// 分组标签
export const OR_GROUPS = {
  free:        "🟢 OR free · 50 RPD",
  "paid-closed": "🔒 OR PAYG 闭源 · 演示选项",
  "paid-open":  "🪶 OR PAYG 开源",
};
export const CF_GROUPS = {
  wai:                "🌐 Workers AI 托管 · 免费 10K neurons/day",
  "aig-custom-byok":  "🛠 AIG · BYOK · Custom Provider",
  "aig-builtin-byok": "⚡ AIG · BYOK · Built-in",
  "aig-builtin-mock": "🎭 AIG · 路径示意 · key 未配（mock）",
};

// ─── 5 路径计费 schema ───
// 假设：1 req ≈ 1500 tokens（input 1000 + output 500），可调
export const AVG_TOKENS_PER_REQ = 1500;
export const FREE_REQ_PER_MONTH = 1_000_000; // OR BYOK 免费额度阈值

// 给定 OR 模型 + 月请求数 → 月预估 token 消费 USD
export function monthlyTokenCost(orModel, monthlyReq) {
  const avgPricePerMillion = (orModel.priceIn + orModel.priceOut) / 2;
  return monthlyReq * AVG_TOKENS_PER_REQ * avgPricePerMillion / 1_000_000;
}

/**
 * 计算 7 路径月账单
 * @param {object} orModel OR 模型（提供单价）
 * @param {object} cfModel CF 模型（提供 stack）
 * @param {number} monthlyReq 月请求数
 * @returns {object} 各路径月账单 USD
 */
export function calcBillingPaths(orModel, cfModel, monthlyReq) {
  const tokenCost = monthlyTokenCost(orModel, monthlyReq);
  const billableReq = Math.max(0, monthlyReq - FREE_REQ_PER_MONTH);
  const billableRatio = monthlyReq > 0 ? billableReq / monthlyReq : 0;

  return {
    vendor_direct:   { total: tokenCost,                                 platformFee: 0,                                   label: "Vendor 直连（基线）",          icon: "🏛️" },
    or_payg_card:    { total: tokenCost * 1.055,                         platformFee: tokenCost * 0.055,                   label: "OR PAYG · 信用卡 (+5.5%)",   icon: "🛒" },
    or_payg_crypto:  { total: tokenCost * 1.05,                          platformFee: tokenCost * 0.05,                    label: "OR PAYG · 加密币 (+5.0%)",   icon: "🛒" },
    or_byok:         { total: tokenCost + tokenCost * billableRatio * 0.05, platformFee: tokenCost * billableRatio * 0.05, label: "OR BYOK (前 1M 免费 · 超 5%)", icon: "🔑" },
    cf_aig_byok:     { total: tokenCost,                                 platformFee: 0,                                   label: "CF AIG · BYOK (0%)",         icon: "▸", isHighlight: true },
    cf_aig_ub:       { total: tokenCost * 1.05,                          platformFee: tokenCost * 0.05,                    label: "CF AIG · Unified Billing (+5%)", icon: "💳" },
    cf_wai:          { total: cfModel?.neurons ? (monthlyReq * cfModel.neurons * 0.011 / 1000) : null, platformFee: 0,     label: "CF Workers AI (按 neurons)",  icon: "🌐" },
  };
}

// 把 CF 下拉所选 stack 映射到 calcBillingPaths 的 key（用于高亮）
export function cfStackToBillingKey(cfStack, billingMode = "byok") {
  if (cfStack === "aig-wai") return "cf_wai";
  if (cfStack === "aig-mimo" || cfStack === "aig-ds") return "cf_aig_byok";
  if (cfStack === "aig-builtin") return billingMode === "unified-billing" ? "cf_aig_ub" : "cf_aig_byok";
  return "cf_aig_byok";
}

// 7 路径按"客户决策视角"分 4 组（同类配对 · 客户可一眼对比 OR/CF 同类）
export const BILLING_GROUPS = [
  {
    key: "baseline",
    title: "🏛️ 基线 · 不经任何网关",
    subtitle: "你自己直接和 vendor 对账，没有代理层",
    paths: ["vendor_direct"],
  },
  {
    key: "topup",
    title: "🛒 充值代付（OR vs CF 同类对比）",
    subtitle: "网关替你付钱给 vendor，在充值环节收手续费",
    paths: ["or_payg_card", "or_payg_crypto", "cf_aig_ub"],
  },
  {
    key: "byok",
    title: "🔑 BYOK 自带 key（OR vs CF 同类对比）",
    subtitle: "vendor 直接出账给你，网关只代理流量",
    paths: ["or_byok", "cf_aig_byok"],
  },
  {
    key: "managed",
    title: "🌐 CF 全栈托管 · 不走 vendor",
    subtitle: "CF 自家 GPU 跑开源模型，按 neurons 计费",
    paths: ["cf_wai"],
  },
];

// 每条路径的中文说明（不用 RPD / neurons 缩写）
export const BILLING_PATH_INFO = {
  vendor_direct:  { owner: "vendor", desc: "不经任何代理，自己跟 OpenAI / Anthropic / DeepSeek 等开发者出账"  },
  or_payg_card:   { owner: "or",     desc: "信用卡充钱给 OpenRouter，OR 在充值时加收 5.5% 手续费"            },
  or_payg_crypto: { owner: "or",     desc: "加密币充钱给 OpenRouter，OR 在充值时加收 5% 手续费"               },
  cf_aig_ub:      { owner: "cf",     desc: "在 Cloudflare 充 Credits，CF 替你付 vendor，充值时加 5% 手续费 · vendor 价透传不加价" },
  or_byok:        { owner: "or",     desc: "vendor 直接向你出账。OR 每月前 100 万次请求免手续费，超出部分按等价成本的 5% 抽成" },
  cf_aig_byok:    { owner: "cf",     desc: "vendor 直接向你出账。Cloudflare 全程 0% 手续费，不论调用多少都不抽成" },
  cf_wai:         { owner: "cf",     desc: "CF 自家 GPU 跑 Llama / Qwen / Kimi 等开源模型，不走 vendor 账单。每天 1 万次请求免费，超出按 $0.011 每千次神经元计费" },
};
