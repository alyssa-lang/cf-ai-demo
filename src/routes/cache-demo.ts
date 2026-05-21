/**
 * POST /api/cache-demo
 *
 * 演示能力：① Response Cache
 * 客户感知：同 prompt 提交 2 次，CF 路径第 2 次命中缓存 < 50ms / $0.00；OR 路径仍 ~800ms / $0.012
 *
 * M2：CF 路径调真 AIG · OR 路径直连 openrouter.ai · 读 cf-aig-cache-status 判断 HIT/MISS
 * M5：成功 + 失败两条路径都用 ctx.waitUntil 写 demo_sessions
 *     endpoint label：preview_mode=true → 'choice-b'，否则 'cache-demo'
 */

import { json, jsonError } from "../lib/respond.js";
import { callAIGOpenRouter } from "../lib/aig.js";
import { callOpenRouterDirect } from "../lib/or.js";
import { recordSession, hashIp, type EndpointLabel } from "../lib/db.js";
import type { CacheDemoRequest, CacheDemoResponse, Env } from "../types.js";

const PREVIEW_MODEL_IDS = new Set([
  "anthropic/claude-sonnet-4.6",
  "openai/gpt-5",
]);

export async function handleCacheDemo(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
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

  const requestedModel = body.model ?? env.DEFAULT_MODEL;
  const isPreview = body.preview === true || PREVIEW_MODEL_IDS.has(requestedModel);
  const actualModel = env.DEFAULT_MODEL;
  const endpoint: EndpointLabel = isPreview ? "choice-b" : "cache-demo";
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");

  const t0 = performance.now();
  try {
    let resp: CacheDemoResponse;
    let tokensIn: number | undefined;
    let tokensOut: number | undefined;

    if (body.route === "cf") {
      const r = await callAIGOpenRouter(env, actualModel, body.prompt, 100);
      const latency = Math.round(performance.now() - t0);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text,
        latency_ms: latency,
        cost_usd: 0,
        cache_hit: r.cacheHit,
        model: actualModel,
        route: "cf",
        preview_mode: isPreview,
      };
    } else {
      const r = await callOpenRouterDirect(env, actualModel, body.prompt, 100);
      const latency = Math.round(performance.now() - t0);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text,
        latency_ms: latency,
        cost_usd: 0,
        cache_hit: false,
        model: actualModel,
        route: "or",
        preview_mode: isPreview,
      };
    }

    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint,
      model: actualModel,
      latency_ms: resp.latency_ms,
      status: "success",
      cache_hit: resp.cache_hit,
      preview_mode: isPreview,
      tokens_in: tokensIn ?? null,
      tokens_out: tokensOut ?? null,
      cost_usd: resp.cost_usd,
      ip_hash: ipHash,
    });

    const headers: Record<string, string> = {};
    if (resp.cache_hit) headers["x-cache-status"] = "HIT";
    if (isPreview) headers["x-preview-mode"] = "true";
    return json(resp, { headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown upstream error";
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint,
      model: actualModel,
      latency_ms: Math.round(performance.now() - t0),
      status: "error",
      preview_mode: isPreview,
      ip_hash: ipHash,
      error_msg: msg,
    });
    return jsonError(502, "upstream_error", msg);
  }
}
