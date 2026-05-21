/**
 * DeepSeek 真演封装 · 走 AIG 体现 BYOK 故事完整
 *
 * URL: https://gateway.ai.cloudflare.com/v1/{CF_ACCOUNT_ID}/{CF_AIG_ID}/deepseek/v1/chat/completions
 * Headers:
 *   cf-aig-authorization: Bearer <CF_AIG_TOKEN>
 *   Authorization:        Bearer <DEEPSEEK_API_KEY>
 *   cf-aig-metadata:      标记 track/scenario/mode 供 AIG dashboard 看
 */

import type { Env } from "../types.js";

export interface DSResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
  model: string;
}

interface DSChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string };
}

const DS_TIMEOUT_MS = 60_000;
const DS_MODEL = "deepseek-chat";

export async function callDeepSeekViaAIG(
  env: Env,
  prompt: string,
  maxTokens: number = 200,
): Promise<DSResult> {
  if (!env.CF_ACCOUNT_ID || !env.CF_AIG_ID || !env.CF_AIG_TOKEN) {
    throw new Error("missing AIG credentials");
  }
  if (!env.DEEPSEEK_API_KEY) {
    throw new Error("missing DEEPSEEK_API_KEY");
  }

  const url = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.CF_AIG_ID}/deepseek/v1/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DS_TIMEOUT_MS);

  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "cf-aig-authorization": `Bearer ${env.CF_AIG_TOKEN}`,
        "Authorization": `Bearer ${env.DEEPSEEK_API_KEY}`,
        "Content-Type": "application/json",
        "cf-aig-metadata": JSON.stringify({
          track: "demo",
          scenario: "advanced-ds",
          mode: "real-vendor",
        }),
      },
      body: JSON.stringify({
        model: DS_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
      }),
    });

    let data: DSChatResponse;
    try {
      data = (await resp.json()) as DSChatResponse;
    } catch {
      throw new Error(`DS-via-AIG/${resp.status}: non-JSON response`);
    }

    if (!resp.ok || data.error) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(`DS-via-AIG/${resp.status}: ${msg}`);
    }

    return {
      text: data.choices?.[0]?.message?.content || "",
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      model: data.model || DS_MODEL,
    };
  } finally {
    clearTimeout(timeout);
  }
}
