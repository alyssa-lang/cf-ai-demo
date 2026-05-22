/**
 * AI Gateway · Workers AI provider 封装（OpenAI-compat unified endpoint）。
 *
 * URL pattern（developers.cloudflare.com/ai-gateway/usage/chat-completion/）：
 *   https://gateway.ai.cloudflare.com/v1/{ACCOUNT_ID}/{GATEWAY_ID}/compat/chat/completions
 *
 * Auth：单 header（同账号 AIG → WAI 不需要上游 token）
 *   cf-aig-authorization: Bearer <CF_AIG_TOKEN>
 *
 * Model 格式（compat 端点要求 provider 前缀）：
 *   workers-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast
 *
 * 价值：与 lib/wai.ts 不同 —— binding 直调 AI runtime 不经 AIG，不享 response cache；
 *      本路径走 AIG，故 cf-aig-cache-status 头会按 gateway cache 设置正常返回 HIT/MISS。
 */

import type { Env } from "../types.js";

export interface AIGWAIResult {
  text: string;
  cacheHit: boolean;
  promptTokens: number;
  completionTokens: number;
  cacheStatus: string;
  model: string;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string; code?: number };
}

const AIG_WAI_TIMEOUT_MS = 60_000;

export async function callAIGWorkersAI(
  env: Env,
  model: string,
  prompt: string,
  maxTokens: number = 120,
): Promise<AIGWAIResult> {
  if (!env.CF_ACCOUNT_ID || !env.CF_AIG_ID || !env.CF_AIG_TOKEN) {
    throw new Error("missing AIG credentials (CF_ACCOUNT_ID / CF_AIG_ID / CF_AIG_TOKEN)");
  }

  const url = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.CF_AIG_ID}/compat/chat/completions`;
  const compatModel = model.startsWith("workers-ai/") ? model : `workers-ai/${model}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AIG_WAI_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "cf-aig-authorization": `Bearer ${env.CF_AIG_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: compatModel,
        messages: [
          { role: "system", content: "用最简洁的一两句话回答，不要超过 60 字。" },
          { role: "user", content: prompt },
        ],
        max_tokens: maxTokens,
      }),
    });

    const cacheStatus = resp.headers.get("cf-aig-cache-status") || "";
    const cacheHit = cacheStatus.toUpperCase() === "HIT";

    let data: ChatCompletionResponse;
    try {
      data = (await resp.json()) as ChatCompletionResponse;
    } catch {
      throw new Error(`AIG-WAI/${resp.status}: non-JSON response`);
    }

    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`AIG-WAI/${resp.status}: ${msg}`);
    }

    return {
      text: data.choices?.[0]?.message?.content || "",
      cacheHit,
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      cacheStatus,
      model: data.model || compatModel,
    };
  } finally {
    clearTimeout(timeout);
  }
}
