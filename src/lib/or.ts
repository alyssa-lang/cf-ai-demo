/**
 * OpenRouter 直连封装（对照路径，不走 AIG）。
 *
 * 用途：
 *   - cache-demo 的 OR 对照路径（让客户看到 "OR 没有 response cache"）
 *   - routing-demo 的 OR 5xx 路径（provider.order=["anthropic"] + allow_fallbacks=false 强制失败）
 *
 * 不该用：
 *   - 任何需要展示 CF AIG 治理能力的场景 — 那种走 lib/aig.ts
 */

import type { Env } from "../types.js";

export interface ORResult {
  text: string;
  cacheHit: false;            // OR 无 response cache，恒 false
  promptTokens: number;
  completionTokens: number;
  provider?: string;          // 实际执行的 upstream provider（OR 元数据）
}

interface ORChatCompletionResponse {
  choices?: Array<{ message?: { content?: string; reasoning_content?: string; reasoning?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  provider?: string;
  error?: { message?: string; code?: number };
}

const OR_TIMEOUT_MS = 60_000;

export interface ORExtraOptions {
  /** 强制 provider 顺序（demo §3.3 故障演练用） */
  providerOrder?: string[];
  /** OR provider 链 fallback 开关。demo §3.3 OR 5xx 场景下设 false */
  allowFallbacks?: boolean;
}

export async function callOpenRouterDirect(
  env: Env,
  model: string,
  prompt: string,
  maxTokens: number = 100,
  extra: ORExtraOptions = {},
): Promise<ORResult> {
  if (!env.OPENROUTER_API_KEY) {
    throw new Error("missing OPENROUTER_API_KEY");
  }

  const url = "https://openrouter.ai/api/v1/chat/completions";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OR_TIMEOUT_MS);

  const reqBody: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: "用最简洁的一两句话回答，不要超过 60 字。" },
      { role: "user", content: prompt },
    ],
    max_tokens: maxTokens,
  };
  if (extra.providerOrder) {
    reqBody.provider = {
      order: extra.providerOrder,
      allow_fallbacks: extra.allowFallbacks !== false,
    };
  } else {
    // 厂商专属 vendor 模型（xiaomi / minimax / moonshot 等）必须用 provider.only 锁死
    // 否则 OR 找不到 endpoint 会 404
    const vendorPrefix = model.split("/")[0];
    if (["xiaomi", "minimax", "moonshot"].includes(vendorPrefix)) {
      reqBody.provider = { only: [vendorPrefix], allow_fallbacks: false };
    }
  }

  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        // OR 推荐标识应用（不强制）
        "HTTP-Referer": "https://cf-ai-demo.workers.dev",
        "X-Title": "CF AI Demo",
      },
      body: JSON.stringify(reqBody),
    });

    let data: ORChatCompletionResponse;
    try {
      data = (await resp.json()) as ORChatCompletionResponse;
    } catch {
      throw new Error(`OR/${resp.status}: non-JSON response`);
    }
    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`OR/${resp.status}: ${msg}`);
    }
    const msg = data.choices?.[0]?.message;
    // thinking 模型（xiaomi/mimo, deepseek-r1 等）content 可能空，fallback 到 reasoning_content
    const text = msg?.content || msg?.reasoning_content || msg?.reasoning || "";
    return {
      text,
      cacheHit: false,
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      provider: data.provider,
    };
  } finally {
    clearTimeout(timeout);
  }
}
