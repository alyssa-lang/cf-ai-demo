/**
 * Dynamic Routing v2 · 真 dashboard named routes 演示
 *
 * 4 个 endpoint 全部走 AIG compat 端点 + `model=dynamic/<route-name>`：
 *   POST /api/routing/v2/failover    → dynamic/failover-demo    (Claude → WAI fallback)
 *   POST /api/routing/v2/ab          → dynamic/ab-test-demo     (metadata.variant 路由)
 *   POST /api/routing/v2/conditional → dynamic/conditional-demo (metadata.user_plan 路由)
 *   POST /api/routing/v2/budget      → dynamic/budget-demo      (rate-count 触发降级)
 *
 * 每个 endpoint 读响应头 cf-aig-model / cf-aig-provider 拿真实命中模型。
 * metadata 通过 cf-aig-metadata HEADER 传，路由元素引用 metadata.<key>。
 */

import { json, jsonError } from "../lib/respond.js";
import { recordSession, hashIp, type EndpointLabel } from "../lib/db.js";
import type { Env } from "../types.js";

const AIG_TIMEOUT_MS = 60_000;

interface DynamicRouteResult {
  text: string;
  reasoning?: string;
  cfAigModel: string;
  cfAigProvider: string;
  cacheHit: boolean;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
}

interface ChatResp {
  choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
}

async function callDynamicRoute(
  env: Env,
  routeName: string,
  prompt: string,
  metadata: Record<string, unknown>,
  maxTokens: number = 80,
): Promise<DynamicRouteResult> {
  if (!env.CF_ACCOUNT_ID || !env.CF_AIG_ID || !env.CF_AIG_TOKEN) {
    throw new Error("missing AIG credentials");
  }
  const url = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.CF_AIG_ID}/compat/chat/completions`;
  const t0 = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AIG_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "cf-aig-authorization": `Bearer ${env.CF_AIG_TOKEN}`,
        "cf-aig-metadata": JSON.stringify(metadata),
        // 关闭 cache：AIG 默认 cache key=SHA-256(body)，不含 metadata header
        // 而 conditional/budget route 都靠 metadata 路由，若 cache 命中会返
        // 同模型的响应，掩盖 metadata 实际生效
        "cf-aig-skip-cache": "true",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: `dynamic/${routeName}`,
        messages: [
          { role: "system", content: "用最简洁的一两句话回答，不要超过 60 字。" },
          { role: "user", content: prompt },
        ],
        max_tokens: maxTokens,
      }),
    });

    const cfAigModel = resp.headers.get("cf-aig-model") || "";
    const cfAigProvider = resp.headers.get("cf-aig-provider") || "";
    const cacheHit = (resp.headers.get("cf-aig-cache-status") || "").toUpperCase() === "HIT";

    let data: ChatResp;
    try {
      data = (await resp.json()) as ChatResp;
    } catch {
      throw new Error(`AIG-dynamic/${resp.status}: non-JSON`);
    }
    if (!resp.ok || data.error) {
      throw new Error(`AIG-dynamic/${resp.status}: ${data.error?.message || "HTTP error"}`);
    }
    const msg = data.choices?.[0]?.message;
    return {
      text: msg?.content || msg?.reasoning_content || "",
      reasoning: msg?.reasoning_content,
      cfAigModel,
      cfAigProvider,
      cacheHit,
      latencyMs: Math.round(performance.now() - t0),
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
    };
  } finally {
    clearTimeout(timeout);
  }
}

interface BaseReq {
  prompt: string;
  session_id: string;
}

interface AbReq extends BaseReq { variant: "new" | "old"; }
interface CondReq extends BaseReq { user_plan: "paid" | "free"; }
interface BudgetReq extends BaseReq { budget_session: string; }

function wrap(handler: (req: Request, env: Env, ctx: ExecutionContext, endpoint: EndpointLabel) => Promise<Response>, endpoint: EndpointLabel) {
  return (req: Request, env: Env, ctx: ExecutionContext) => handler(req, env, ctx, endpoint);
}

export const handleRoutingFailover = wrap(async (request, env, ctx) => {
  const body = (await request.json()) as BaseReq;
  if (!body.prompt || !body.session_id) return jsonError(400, "bad_request", "prompt + session_id required");
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  try {
    const r = await callDynamicRoute(env, "failover-demo", body.prompt, { route: "failover", session: body.session_id });
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "routing-demo",
      model: r.cfAigModel,
      latency_ms: r.latencyMs,
      status: "success",
      tokens_in: r.promptTokens || null,
      tokens_out: r.completionTokens || null,
      ip_hash: ipHash,
    });
    return json({
      ok: true,
      route: "failover-demo",
      text: r.text || r.reasoning || "(空响应)",
      latency_ms: r.latencyMs,
      cf_aig_model: r.cfAigModel,
      cf_aig_provider: r.cfAigProvider,
      cache_hit: r.cacheHit,
      metadata_sent: { route: "failover", session: body.session_id },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return jsonError(502, "dynamic_route_error", msg);
  }
}, "routing-demo");

export const handleRoutingAb = wrap(async (request, env, ctx) => {
  const body = (await request.json()) as AbReq;
  if (!body.prompt || !body.session_id) return jsonError(400, "bad_request", "prompt + session_id required");
  // 服务端兜底：未传 variant 就 70/30 随机
  const variant = body.variant || (Math.random() < 0.7 ? "new" : "old");
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  try {
    const r = await callDynamicRoute(env, "ab-test-demo", body.prompt, { variant, session: body.session_id });
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "routing-demo",
      model: r.cfAigModel,
      latency_ms: r.latencyMs,
      status: "success",
      ip_hash: ipHash,
    });
    return json({
      ok: true,
      route: "ab-test-demo",
      text: r.text || r.reasoning || "(空响应)",
      latency_ms: r.latencyMs,
      cf_aig_model: r.cfAigModel,
      cf_aig_provider: r.cfAigProvider,
      variant_sent: variant,
      metadata_sent: { variant, session: body.session_id },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return jsonError(502, "dynamic_route_error", msg);
  }
}, "routing-demo");

export const handleRoutingConditional = wrap(async (request, env, ctx) => {
  const body = (await request.json()) as CondReq;
  if (!body.prompt || !body.session_id || (body.user_plan !== "paid" && body.user_plan !== "free")) {
    return jsonError(400, "bad_request", "prompt + session_id + user_plan(paid|free) required");
  }
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  try {
    const r = await callDynamicRoute(env, "conditional-demo", body.prompt, { user_plan: body.user_plan, session: body.session_id });
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "routing-demo",
      model: r.cfAigModel,
      latency_ms: r.latencyMs,
      status: "success",
      ip_hash: ipHash,
    });
    return json({
      ok: true,
      route: "conditional-demo",
      text: r.text || r.reasoning || "(空响应)",
      latency_ms: r.latencyMs,
      cf_aig_model: r.cfAigModel,
      cf_aig_provider: r.cfAigProvider,
      user_plan_sent: body.user_plan,
      metadata_sent: { user_plan: body.user_plan, session: body.session_id },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return jsonError(502, "dynamic_route_error", msg);
  }
}, "routing-demo");

export const handleRoutingBudget = wrap(async (request, env, ctx) => {
  const body = (await request.json()) as BudgetReq;
  if (!body.prompt || !body.session_id || !body.budget_session) {
    return jsonError(400, "bad_request", "prompt + session_id + budget_session required");
  }
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  try {
    const r = await callDynamicRoute(env, "budget-demo", body.prompt, { demo_session: body.budget_session, session: body.session_id });
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "routing-demo",
      model: r.cfAigModel,
      latency_ms: r.latencyMs,
      status: "success",
      ip_hash: ipHash,
    });
    return json({
      ok: true,
      route: "budget-demo",
      text: r.text || r.reasoning || "(空响应)",
      latency_ms: r.latencyMs,
      cf_aig_model: r.cfAigModel,
      cf_aig_provider: r.cfAigProvider,
      budget_session: body.budget_session,
      metadata_sent: { demo_session: body.budget_session, session: body.session_id },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return jsonError(502, "dynamic_route_error", msg);
  }
}, "routing-demo");
