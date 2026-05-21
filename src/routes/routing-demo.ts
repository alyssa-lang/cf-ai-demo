/**
 * POST /api/routing-demo/simulate
 *
 * 演示能力：③ Dynamic Routing 跨产品 fallback
 * M2：双 fetch 模拟 — 真 invalid AIG（down）+ 真 WAI binding（fallback）
 * 5 events: cf ok(mock) / or ok(mock) / cf down(真) / cf fallback(真) / or 5xx(mock)
 */

import { json, jsonError } from "../lib/respond.js";
import { callAIGOpenRouter } from "../lib/aig.js";
import { callWorkersAI } from "../lib/wai.js";
import type { Env, RoutingDemoRequest, RoutingDemoResponse, RoutingEvent } from "../types.js";

const INVALID_MODEL_ID = "deepseek/deepseek-v0-does-not-exist:free";

export async function handleRoutingDemo(request: Request, env: Env): Promise<Response> {
  let body: RoutingDemoRequest;
  try {
    body = (await request.json()) as RoutingDemoRequest;
  } catch {
    return jsonError(400, "bad_request", "invalid JSON body");
  }
  if (!body.session_id) {
    return jsonError(400, "bad_request", "session_id is required");
  }

  const events: RoutingEvent[] = [];
  const baseTs = Date.now();

  events.push({ ts: baseTs,        route: "cf", status: "ok",   vendor: "openrouter", latency_ms: mockLatency(280, 380) });
  events.push({ ts: baseTs + 800,  route: "or", status: "ok",   vendor: "openrouter", latency_ms: mockLatency(820, 1100) });

  const tBad = performance.now();
  try {
    await callAIGOpenRouter(env, INVALID_MODEL_ID, "ping", 5);
    events.push({ ts: baseTs + 1800, route: "cf", status: "ok", vendor: "openrouter", latency_ms: Math.round(performance.now() - tBad) });
  } catch (err) {
    events.push({
      ts: baseTs + 1800,
      route: "cf",
      status: "down",
      vendor: "openrouter",
      error: shortError(err instanceof Error ? err.message : "upstream error"),
    });
  }

  const tWai = performance.now();
  try {
    await callWorkersAI(env, env.EDGE_MODEL, "ping", 5);
    events.push({ ts: baseTs + 1900, route: "cf", status: "fallback", vendor: "workers-ai", latency_ms: Math.round(performance.now() - tWai) });
  } catch (err) {
    events.push({
      ts: baseTs + 1900,
      route: "cf",
      status: "fallback",
      vendor: "workers-ai",
      error: shortError(err instanceof Error ? err.message : "WAI unavailable"),
    });
  }

  events.push({
    ts: baseTs + 2700,
    route: "or",
    status: "5xx",
    vendor: "openrouter",
    error: "provider.order exhausted, no fallback configured",
  });

  const resp: RoutingDemoResponse = { events };
  return json(resp);
}

function mockLatency(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min));
}

function shortError(msg: string): string {
  return msg.length > 80 ? msg.slice(0, 77) + "…" : msg;
}
