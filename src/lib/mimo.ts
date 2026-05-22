/**
 * MiMo（小米）真演封装 · 经 AIG Custom Provider（M7-step1 起）
 *
 * URL pattern:
 *   https://gateway.ai.cloudflare.com/v1/{CF_ACCOUNT_ID}/{CF_AIG_ID}/custom-mimo/v1/chat/completions
 *
 * 路径：AIG 提供 Custom Provider 让用户自定义任何 OpenAI-compatible upstream。
 * 用户已在 dashboard → AI Gateway → Custom Providers 配好：
 *   Name: Xiaomi
 *   Slug: custom-mimo
 *   Base URL: https://token-plan-sgp.xiaomimimo.com
 *   API Key: 绑定（请求时不需要再传）
 *
 * Headers:
 *   cf-aig-authorization: Bearer <CF_AIG_TOKEN>
 *   cf-aig-metadata:      {"track":"demo","scenario":"advanced-mimo","mode":"real-vendor"}
 *   注意：不带 Authorization（AIG 自动用 dashboard 存的 key 签名）
 *
 * Model：`mimo-v2-pro` (env.MIMO_MODEL 可覆盖，默认 v2-pro)
 * Available（GET /custom-mimo/v1/models 实测）：v2-pro / v2-omni / v2.5 / v2.5-pro / v2-tts / v2.5-tts*
 *
 * 注意：mimo-v2-pro 是 thinking 模型，部分 tokens 用于 reasoning_content。
 * 当 message.content 空时，调用方应 fallback 显示 reasoning_content。
 */

import type { Env } from "../types.js";

export interface MiMoResult {
  text: string;
  reasoning?: string;             // thinking 模型的 reasoning_content（如有）
  promptTokens: number;
  completionTokens: number;
  model: string;
  cacheHit: boolean;              // M7-step2：cache-demo preview 路径读 cf-aig-cache-status
}

interface MiMoChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
      reasoning_content?: string;
    };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string; code?: string };
}

const MIMO_TIMEOUT_MS = 60_000;
const MIMO_MODEL_DEFAULT = "mimo-v2-pro";
const MIMO_MAX_TOKENS_DEFAULT = 500;

export async function callMiMoViaAIG(
  env: Env,
  prompt: string,
  maxTokens: number = MIMO_MAX_TOKENS_DEFAULT,
): Promise<MiMoResult> {
  if (!env.CF_ACCOUNT_ID || !env.CF_AIG_ID || !env.CF_AIG_TOKEN) {
    throw new Error("missing AIG credentials");
  }

  const model = env.MIMO_MODEL || MIMO_MODEL_DEFAULT;
  const url = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.CF_AIG_ID}/custom-mimo/v1/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MIMO_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "cf-aig-authorization": `Bearer ${env.CF_AIG_TOKEN}`,
        "Content-Type": "application/json",
        "cf-aig-metadata": JSON.stringify({
          track: "demo",
          scenario: "advanced-mimo",
          mode: "real-vendor",
        }),
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
      }),
    });

    const cacheStatus = resp.headers.get("cf-aig-cache-status") || "";
    const cacheHit = cacheStatus.toUpperCase() === "HIT";

    let data: MiMoChatResponse;
    try {
      data = (await resp.json()) as MiMoChatResponse;
    } catch {
      throw new Error(`MiMo-via-AIG/${resp.status}: non-JSON response`);
    }

    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`MiMo-via-AIG/${resp.status}: ${msg}`);
    }

    const msg = data.choices?.[0]?.message;
    const text = msg?.content || "";
    const reasoning = msg?.reasoning_content;

    return {
      text,
      reasoning,
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      model: data.model || model,
      cacheHit,
    };
  } finally {
    clearTimeout(timeout);
  }
}
