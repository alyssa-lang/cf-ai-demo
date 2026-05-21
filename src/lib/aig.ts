/**
 * AI Gateway · OpenRouter built-in provider 封装。
 *
 * URL pattern（已验证 · 抓取日 2026-05-20）：
 *   https://gateway.ai.cloudflare.com/v1/{ACCOUNT_ID}/{GATEWAY_ID}/openrouter/v1/chat/completions
 * 注意是 /openrouter/v1/ 不带 /api/（详 DATA-SOURCES §3.3.1）。
 *
 * 双 header auth（透传模式）：
 *   cf-aig-authorization: Bearer <AIG_TOKEN>
 *   Authorization:        Bearer <OR_KEY>
 */

import type { Env } from "../types.js";

export interface AIGResult {
  text: string;
  cacheHit: boolean;
  promptTokens: number;
  completionTokens: number;
  cacheStatus: string;        // 原始 cf-aig-cache-status 值，便于 console log 调试
}

interface ORChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; code?: number };
}

// v4-flash 是 thinking 模型，首字节延迟可达 10-30 秒；预留 60s
const AIG_TIMEOUT_MS = 60_000;

export async function callAIGOpenRouter(
  env: Env,
  model: string,
  prompt: string,
  maxTokens: number = 100,
): Promise<AIGResult> {
  if (!env.CF_ACCOUNT_ID || !env.CF_AIG_ID || !env.CF_AIG_TOKEN || !env.OPENROUTER_API_KEY) {
    throw new Error(
      "missing AIG credentials (CF_ACCOUNT_ID / CF_AIG_ID / CF_AIG_TOKEN / OPENROUTER_API_KEY)",
    );
  }

  const url = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.CF_AIG_ID}/openrouter/v1/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AIG_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "cf-aig-authorization": `Bearer ${env.CF_AIG_TOKEN}`,
        "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
      }),
    });

    const cacheStatus = resp.headers.get("cf-aig-cache-status") || "";
    const cacheHit = cacheStatus.toUpperCase() === "HIT";

    let data: ORChatCompletionResponse;
    try {
      data = (await resp.json()) as ORChatCompletionResponse;
    } catch {
      throw new Error(`AIG/${resp.status}: non-JSON response`);
    }

    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`AIG/${resp.status}: ${msg}`);
    }
    const text = data.choices?.[0]?.message?.content || "";
    return {
      text,
      cacheHit,
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      cacheStatus,
    };
  } finally {
    clearTimeout(timeout);
  }
}
