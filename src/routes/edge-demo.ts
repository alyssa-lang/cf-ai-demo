/**
 * POST /api/edge-demo
 *
 * 演示能力：④ Workers AI 边缘推理 vs OR 第三方 provider 网络转发
 *
 * v17 重构（M9）：
 *   - 后端拉 request.cf 真元数据（client_ip / country / city / lat / lon / colo）
 *   - 计算 CF 边缘 colo 与 OR provider datacenter 各自到 client 的距离
 *   - 拆三段延迟：distance / RTT 估算 / inference（= total - RTT）
 *   - 返 client / cf_edge / or_provider / cf_timing / or_timing 五块
 *
 * CF 路径：走 AIG-WAI compat 端点（含 system prompt + max_tokens 控制输出短）
 */

import { json, jsonError } from "../lib/respond.js";
import { callAIGWorkersAI } from "../lib/aig-wai.js";
import { callOpenRouterDirect } from "../lib/or.js";
import { recordSession, hashIp } from "../lib/db.js";
import { haversineKm, estimateRttMs, maskIp } from "../lib/geo.js";
import { lookupColo } from "../lib/cf-colos.js";
import { lookupProvider } from "../lib/or-providers.js";
import type { EdgeDemoRequest, Env } from "../types.js";

const OR_EDGE_MODEL = "meta-llama/llama-3.3-70b-instruct";

interface CfRequestMeta {
  country?: string;
  city?: string;
  latitude?: string;
  longitude?: string;
  colo?: string;
}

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

  // ─── 拉 request.cf 真元数据 ───
  const cfCtx = ((request as Request & { cf?: CfRequestMeta }).cf) || {};
  const clientIp = request.headers.get("cf-connecting-ip") || "unknown";
  const clientLat = parseFloat(cfCtx.latitude || "0") || 0;
  const clientLon = parseFloat(cfCtx.longitude || "0") || 0;
  const colo = lookupColo(cfCtx.colo);
  const ipHash = await hashIp(clientIp);

  // ─── 并发跑 CF + OR ───
  const cfTimed = timed(() => callAIGWorkersAI(env, env.EDGE_MODEL, body.prompt, 80));
  const orTimed = timed(() => callOpenRouterDirect(env, OR_EDGE_MODEL, body.prompt, 80));
  const [cfSettled, orSettled] = await Promise.all([cfTimed, orTimed]);

  // ─── 拿 OR provider name（响应里 data.provider 字段）+ 查坐标 ───
  const orProviderName = orSettled.ok ? (orSettled.value.provider || "Unknown") : "Unknown";
  const orProvider = lookupProvider(orProviderName);

  // ─── 距离 + 三段延迟 ───
  const cfDistance = haversineKm(clientLat, clientLon, colo.lat, colo.lon);
  const orDistance = haversineKm(clientLat, clientLon, orProvider.lat, orProvider.lon);
  const cfRtt = estimateRttMs(cfDistance);
  const orRtt = estimateRttMs(orDistance);
  const cfTotal = cfSettled.latency;
  const orTotal = orSettled.latency;

  if (!cfSettled.ok && !orSettled.ok) {
    const msg = `cf: ${cfSettled.error} · or: ${orSettled.error}`;
    recordSession(env, ctx, {
      session_id: body.session_id,
      endpoint: "edge-demo",
      model: env.EDGE_MODEL,
      latency_ms: cfTotal,
      status: "error",
      ip_hash: ipHash,
      error_msg: msg,
    });
    return jsonError(502, "both_upstream_failed", msg);
  }

  const resp = {
    client: {
      ip_masked: maskIp(clientIp),
      country: cfCtx.country || "Unknown",
      city: cfCtx.city || "Unknown",
      lat: clientLat,
      lon: clientLon,
    },
    cf_edge: {
      colo: colo.code,
      lat: colo.lat,
      lon: colo.lon,
      city: colo.city,
    },
    or_provider: {
      name: orProvider.name,
      datacenter: orProvider.datacenter,
      lat: orProvider.lat,
      lon: orProvider.lon,
      note: "approx · OR Provider Routing may vary per call",
    },
    cf: {
      text: cfSettled.ok ? cfSettled.value.text : `[CF Workers AI 调用失败：${cfSettled.error}]`,
      model: env.EDGE_MODEL,
    },
    or: {
      text: orSettled.ok ? orSettled.value.text : `[OR 调用失败：${orSettled.error}]`,
      model: OR_EDGE_MODEL,
      provider: orProviderName,
    },
    cf_timing: {
      total_ms: cfTotal,
      distance_km: cfDistance,
      rtt_estimate_ms: cfRtt,
      inference_ms: Math.max(0, cfTotal - cfRtt),
    },
    or_timing: {
      total_ms: orTotal,
      distance_km: orDistance,
      rtt_estimate_ms: orRtt,
      inference_ms: Math.max(0, orTotal - orRtt),
    },
  };

  const status = cfSettled.ok ? "success" : "fallback";
  recordSession(env, ctx, {
    session_id: body.session_id,
    endpoint: "edge-demo",
    model: env.EDGE_MODEL,
    latency_ms: cfTotal,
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
