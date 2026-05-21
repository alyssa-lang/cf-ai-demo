/**
 * MiMo（小米）真演封装 · 直连（AIG built-in 不支持 MiMo · 抓取日 2026-05-21）
 *
 * Base URL: https://api.xiaomimimo.com/v1
 * Endpoint: /chat/completions  · OpenAI-compatible
 * Models（按 platform.xiaomimimo.com 2026 文档）：
 *   - mimo-v2-flash    ← 当前默认（轻量低延迟）
 *   - mimo-v2-pro      flagship reasoning
 *   - mimo-v2-omni     multimodal
 *   - mimo-v2.5-pro    latest text reasoning
 *
 * 不走 AIG：MiMo 不在 AIG built-in provider list，且不想额外要求用户在
 * dashboard 配 Custom Provider。等 AIG 后续支持后可改 BYOK 路径。
 */

import type { Env } from "../types.js";

export interface MiMoResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
  model: string;
}

interface MiMoChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string; code?: string };
}

const MIMO_TIMEOUT_MS = 60_000;
const MIMO_MODEL = "mimo-v2-flash";
const MIMO_URL = "https://api.xiaomimimo.com/v1/chat/completions";

export async function callMiMoDirect(
  env: Env,
  prompt: string,
  maxTokens: number = 200,
): Promise<MiMoResult> {
  if (!env.MIMO_API_KEY) {
    throw new Error("missing MIMO_API_KEY");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MIMO_TIMEOUT_MS);

  try {
    const resp = await fetch(MIMO_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Authorization": `Bearer ${env.MIMO_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MIMO_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
      }),
    });

    let data: MiMoChatResponse;
    try {
      data = (await resp.json()) as MiMoChatResponse;
    } catch {
      throw new Error(`MiMo/${resp.status}: non-JSON response`);
    }

    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`MiMo/${resp.status}: ${msg}`);
    }

    return {
      text: data.choices?.[0]?.message?.content || "",
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      model: data.model || MIMO_MODEL,
    };
  } finally {
    clearTimeout(timeout);
  }
}
