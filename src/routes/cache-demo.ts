/**
 * POST /api/cache-demo
 *
 * v3 中央 dispatcher · 接收前端双下拉的选择，按 side + cf_stack 派发到对应 lib。
 *
 * 路径纯度规则：
 *   CF 列必须是 CF 自家资产（Workers AI 托管 / AIG-BYOK Custom Provider / AIG-Built-in / mock）
 *   OR 列必须是 OR 直连
 *
 * 派发表（按 body.side + body.cf_stack）：
 *   side=or                    → lib/or.ts (使用 body.or_model)
 *   side=cf, stack=aig-wai     → lib/aig-wai.ts (使用 body.cf_model · 默认 env.EDGE_MODEL)
 *   side=cf, stack=aig-mimo    → lib/mimo.ts (Custom Provider · cf_model 覆盖 env.MIMO_MODEL)
 *   side=cf, stack=aig-ds      → lib/ds.ts (AIG built-in · DEEPSEEK_API_KEY 必配)
 *   side=cf, stack=aig-builtin → lib/aig-builtin.ts (mock · 路径示意 · key 未配)
 *
 * demo 不加任何代码限流 · 撞的就是 OR/CF 平台真硬限。
 */

import { json, jsonError } from "../lib/respond.js";
import { callAIGWorkersAI } from "../lib/aig-wai.js";
import { callMiMoViaAIG } from "../lib/mimo.js";
import { callDeepSeekViaAIG } from "../lib/ds.js";
import { callAIGBuiltinMock } from "../lib/aig-builtin.js";
import { callOpenRouterDirect } from "../lib/or.js";
import { recordSession, hashIp, type EndpointLabel } from "../lib/db.js";
import type { CacheDemoRequest, CacheDemoResponse, CfStack, Env } from "../types.js";

const VALID_CF_STACKS: CfStack[] = ["aig-wai", "aig-mimo", "aig-ds", "aig-builtin"];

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
  if (body.side !== "cf" && body.side !== "or") {
    return jsonError(400, "bad_request", "side must be 'cf' or 'or'");
  }
  if (!body.session_id) {
    return jsonError(400, "bad_request", "session_id is required");
  }
  if (body.side === "cf" && (!body.cf_stack || !VALID_CF_STACKS.includes(body.cf_stack))) {
    return jsonError(400, "bad_request", `cf_stack must be one of ${VALID_CF_STACKS.join("|")}`);
  }

  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  const endpoint: EndpointLabel = body.side === "cf"
    ? endpointForCfStack(body.cf_stack!)
    : "cache-demo";

  const t0 = performance.now();
  try {
    let resp: CacheDemoResponse;
    let tokensIn = 0;
    let tokensOut = 0;

    if (body.side === "or") {
      const orModel = body.or_model || env.DEFAULT_MODEL;
      const r = await callOpenRouterDirect(env, orModel, body.prompt, 50);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text,
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: false,
        model: orModel,
        side: "or",
        stack: "or-direct",
        mock: false,
      };
    } else if (body.cf_stack === "aig-wai") {
      // 默认用 8b（小模型 generation 快）· 70b 保留供用户切换；max_tokens 50 + system 限简短
      const cfModel = body.cf_model || "@cf/meta/llama-3.1-8b-instruct";
      const r = await callAIGWorkersAI(env, cfModel, body.prompt, 50);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text,
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: r.cacheHit,
        model: r.model,
        side: "cf",
        stack: "aig-wai",
        mock: false,
      };
    } else if (body.cf_stack === "aig-mimo") {
      const r = await callMiMoViaAIG(env, body.prompt, 300);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text || r.reasoning || "(空响应)",
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: r.cacheHit,
        model: r.model,
        side: "cf",
        stack: "aig-mimo",
        mock: false,
        reasoning: r.reasoning,
      };
    } else if (body.cf_stack === "aig-ds") {
      const r = await callDeepSeekViaAIG(env, body.prompt, 300);
      tokensIn = r.promptTokens;
      tokensOut = r.completionTokens;
      resp = {
        text: r.text,
        latency_ms: Math.round(performance.now() - t0),
        cost_usd: 0,
        cache_hit: false,
        model: r.model,
        side: "cf",
        stack: "aig-ds",
        mock: false,
      };
    } else {
      // aig-builtin · mock 路径示意
      const cfModel = body.cf_model || "anthropic/claude-sonnet-4.6";
      const r = await callAIGBuiltinMock(env, cfModel, body.prompt, "byok");
      resp = {
        text: r.text,
        latency_ms: 0,
        cost_usd: 0,
        cache_hit: false,
        model: r.model,
        side: "cf",
        stack: "aig-builtin",
        mock: true,
      };
    }

    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint,
      model: resp.model,
      latency_ms: resp.latency_ms,
      status: resp.mock ? "success" : "success",
      cache_hit: resp.cache_hit,
      preview_mode: resp.mock,
      tokens_in: tokensIn || null,
      tokens_out: tokensOut || null,
      cost_usd: resp.cost_usd,
      ip_hash: ipHash,
    });

    const headers: Record<string, string> = {};
    if (resp.cache_hit) headers["x-cache-status"] = "HIT";
    if (resp.mock) headers["x-mock"] = "true";
    return json(resp, { headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown upstream error";
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint,
      model: body.cf_model || body.or_model || "unknown",
      latency_ms: Math.round(performance.now() - t0),
      status: "error",
      preview_mode: false,
      ip_hash: ipHash,
      error_msg: msg,
    });
    return jsonError(502, "upstream_error", msg);
  }
}

function endpointForCfStack(stack: CfStack): EndpointLabel {
  switch (stack) {
    case "aig-wai":     return "cache-demo";
    case "aig-mimo":    return "advanced-mimo";
    case "aig-ds":      return "advanced-ds";
    case "aig-builtin": return "choice-b";
  }
}
