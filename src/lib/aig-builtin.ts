/**
 * AIG Built-in / Unified Billing 路径 · mock 短路封装
 *
 * 当客户在 UI 选 Claude / GPT / Gemini 这类需 vendor key 的模型，但 demo 未配 key 时，
 * 返回路径示意 mock，不真调用任何上游。客户看到完整路径 + URL pattern + 计费方式，
 * 用于"我自己配 key 后就能跑"的认知建立。
 *
 * 真要跑的路径：客户 fork repo 后 wrangler secret put ANTHROPIC_API_KEY / OPENAI_API_KEY
 * 然后改 lib 切到对应的真调用（类似 lib/ds.ts 的结构）。
 */

import type { Env } from "../types.js";

export type BuiltinVendor = "anthropic" | "openai" | "google";

export interface AIGBuiltinMockResult {
  text: string;
  cacheHit: false;
  promptTokens: 0;
  completionTokens: 0;
  model: string;
  mock: true;
  urlPattern: string;
  billingMode: "byok" | "unified-billing";
}

const VENDOR_PATHS: Record<BuiltinVendor, string> = {
  anthropic: "/v1/{acc}/cf-ai-demo-main/anthropic/v1/messages",
  openai:    "/v1/{acc}/cf-ai-demo-main/openai/v1/chat/completions",
  google:    "/v1/{acc}/cf-ai-demo-main/google-ai-studio/v1/models/...",
};

const VENDOR_LABELS: Record<BuiltinVendor, string> = {
  anthropic: "Anthropic",
  openai:    "OpenAI",
  google:    "Google AI Studio",
};

function detectVendor(model: string): BuiltinVendor {
  if (model.startsWith("anthropic/") || model.startsWith("claude")) return "anthropic";
  if (model.startsWith("openai/") || model.startsWith("gpt")) return "openai";
  if (model.startsWith("google/") || model.startsWith("gemini")) return "google";
  return "anthropic"; // fallback
}

export async function callAIGBuiltinMock(
  _env: Env,
  model: string,
  prompt: string,
  billingMode: "byok" | "unified-billing" = "byok",
): Promise<AIGBuiltinMockResult> {
  const vendor = detectVendor(model);
  const vendorLabel = VENDOR_LABELS[vendor];
  const billingLabel = billingMode === "byok"
    ? "BYOK · vendor 直收 · AIG 0% 手续费"
    : "Unified Billing · CF Credits 代付 · 5% 充值费";

  const text = `[路径示意 · 未真调用]
您选了 ${model} 经 AI Gateway → ${vendorLabel} ${billingMode === "byok" ? "BYOK Built-in" : "Unified Billing"} 路径。

URL pattern: ${VENDOR_PATHS[vendor].replace("{acc}", "<your-account-id>")}
计费方式:    ${billingLabel}

部署真调用步骤：
1) 在 CF AIG dashboard 加 ${vendorLabel} provider key（或启用 Unified Billing）
2) wrangler secret put ${vendor.toUpperCase()}_API_KEY（仅 BYOK 需要）
3) 改 cache-demo.ts 的 aig-builtin 分支 → 走真 lib 调用

prompt 摘要："${prompt.slice(0, 60)}${prompt.length > 60 ? "…" : ""}"`;

  return {
    text,
    cacheHit: false,
    promptTokens: 0,
    completionTokens: 0,
    model,
    mock: true,
    urlPattern: VENDOR_PATHS[vendor],
    billingMode,
  };
}
