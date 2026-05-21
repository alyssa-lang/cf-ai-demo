/**
 * POST /api/edge-demo
 *
 * 演示能力：④ Workers AI 边缘推理
 * M2：CF 用 WAI binding · OR 用直连，并发但各自计时
 * M5：记一条 endpoint='edge-demo'，status 按 CF 侧成功与否
 */

import { json, jsonError } from "../lib/respond.js";
import { callWorkersAI } from "../lib/wai.js";
import { callOpenRouterDirect } from "../lib/or.js";
import { recordSession, hashIp } from "../lib/db.js";
import type { EdgeDemoRequest, EdgeDemoResponse, Env } from "../types.js";

const OR_EDGE_MODEL = "meta-llama/llama-3.3-70b-instruct";

export async function handleEdgeDemo(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  let body: EdgeDemoRequest;
  try {
    body = (await request.json()) as EdgeDemoRequest;
  } catch {
    return jsonError(400, "bad_request", "invalid JSON body");
  }
  if (!body.prompt) {
    return jsonError(400, "bad_request", "prompt is required");
  }

  const cfCtx = (request as Request & { cf?: { colo?: string } }).cf;
  const edgeRegion = cfCtx?.colo ?? "LOCAL";
  const ipHash = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");

  const cfTimed = timed(() => callWorkersAI(env, env.EDGE_MODEL, body.prompt, 120));
  const orTimed = timed(() => callOpenRouterDirect(env, OR_EDGE_MODEL, body.prompt, 120));
  const [cfSettled, orSettled] = await Promise.all([cfTimed, orTimed]);

  if (!cfSettled.ok && !orSettled.ok) {
    const msg = `cf: ${cfSettled.error} · or: ${orSettled.error}`;
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "edge-demo",
      model: env.EDGE_MODEL,
      latency_ms: cfSettled.latency,
      status: "error",
      ip_hash: ipHash,
      error_msg: msg,
    });
    return jsonError(502, "both_upstream_failed", msg);
  }

  const resp: EdgeDemoResponse = {
    cf: {
      text: cfSettled.ok ? cfSettled.value.text : `[CF Workers AI 调用失败：${cfSettled.error}]`,
      latency_ms: cfSettled.latency,
      model: env.EDGE_MODEL,
      edge_region: edgeRegion,
    },
    or: {
      text: orSettled.ok ? orSettled.value.text : `[OR 调用失败：${orSettled.error}]`,
      latency_ms: orSettled.latency,
      model: OR_EDGE_MODEL,
      provider: orSettled.ok ? orSettled.value.provider ?? "openrouter" : "openrouter",
    },
  };

  const status = cfSettled.ok ? "success" : "fallback";
  recordSession(env, ctx, {
    session_id: body.session_id,
    endpoint: "edge-demo",
    model: env.EDGE_MODEL,
    latency_ms: cfSettled.latency,
    status,
    tokens_out: cfSettled.ok ? estimateTokens(cfSettled.value.text) : null,
    ip_hash: ipHash,
    error_msg: cfSettled.ok ? null : cfSettled.error,
  });

  return json(resp);
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 3));
}

type Timed<T> =
  | { ok: true; value: T; latency: number }
  | { ok: false; error: string; latency: number };

async function timed<T>(fn: () => Promise<T>): Promise<Timed<T>> {
  const start = performance.now();
  try {
    const value = await fn();
    return { ok: true, value, latency: Math.round(performance.now() - start) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "unknown",
      latency: Math.round(performance.now() - start),
    };
  }
}
