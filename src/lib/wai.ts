/**
 * Cloudflare Workers AI binding 封装。
 *
 * 用途：
 *   - edge-demo 的 CF 边缘路径（@cf/meta/llama-3.3-70b-instruct-fp8-fast）
 *   - routing-demo 的 fallback 路径（跨产品兜底 = 故事核心）
 *
 * 注意 env.AI 始终访问远端 CF 资源（即使本地 wrangler dev 也会真消耗 neurons），
 * 在 wrangler dev 下需要 wrangler login 或 CLOUDFLARE_API_TOKEN env。
 */

import type { Env } from "../types.js";

export interface WAIResult {
  text: string;
  model: string;
}

// env.AI.run 返回类型对 text generation 是 { response: string }
interface AITextGenResult {
  response?: string;
  result?: string;            // 某些模型 alt 字段
}

export async function callWorkersAI(
  env: Env,
  model: string,
  prompt: string,
  maxTokens: number = 120,
): Promise<WAIResult> {
  // workers-types 的 Ai 接口对 model 用强类型 union，自定义模型 id 时 cast
  const result = (await env.AI.run(model as unknown as Parameters<Ai["run"]>[0], {
    prompt,
    max_tokens: maxTokens,
  } as unknown as Parameters<Ai["run"]>[1])) as AITextGenResult;

  const text = result.response || result.result || "";
  return { text, model };
}
