/**
 * POST /api/cache-demo
 *
 * 演示能力：① Response Cache
 * 客户感知：同 prompt 提交 2 次，CF 路径第 2 次命中缓存 < 50ms / $0.00；OR 路径仍 ~800ms / $0.012
 *
 * M2：CF 路径调真 AIG · OR 路径直连 openrouter.ai · 读 cf-aig-cache-status 判断 HIT/MISS
 *     latency 用 performance.now() 测；cost：free 模型恒为 0，但保留 token 字段供未来切付费
 */

import { json, jsonError } from "../lib/respond.js";
import { callAIGOpenRouter } from "../lib/aig.js";
import { callOpenRouterDirect } from "../lib/or.js";
import type { CacheDemoRequest, CacheDemoResponse, Env } from "../types.js";

export async function handleCacheDemo(request: Request, env: Env): Promise<Response> {
  let body: CacheDemoRequest;
  try {
    body = (await request.json()) as CacheDemoRequest;
  } catch {
    return jsonError(400, "bad_request", "invalid JSON body");
  }

  if (!body.prompt || typeof body.prompt !== "string") {
    return jsonError(400, "bad_request", "prompt is required");
  }
  if (body.route !== "cf" && body.route !== "or") {
    return jsonError(400, "bad_request", "route must be 'cf' or 'or'");
  }
  if (!body.session_id) {
    return jsonError(400, "bad_request", "session_id is required");
  }

  const actualModel = env.DEFAULT_MODEL;
  const t0 = performance.now();
  try {
    let resp: CacheDemoResponse;
    if (body.route === "cf") {
      const r = await callAIGOpenRouter(env, actualModel, body.prompt, 100);
      resp = {
        text: r.text,
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: r.cacheHit,
        model: actualModel,
        route: "cf",
      };
    } else {
      const r = await callOpenRouterDirect(env, actualModel, body.prompt, 100);
      resp = {
        text: r.text,
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: false,
        model: actualModel,
        route: "or",
      };
    }
    const headers: Record<string, string> = {};
    if (resp.cache_hit) headers["x-cache-status"] = "HIT";
    return json(resp, { headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown upstream error";
    return jsonError(502, "upstream_error", msg);
  }
}
