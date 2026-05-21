/**
 * POST /api/advanced/{vendor}  · 高级模式 · 真闭源 vendor 演示
 * GET  /api/advanced/quota     · 拉今日剩余次数
 *
 * M3：完整实现 KV 计数（日 5 次） + UI 流程；真调 vendor 留 M6
 *     若 env.{DEEPSEEK,MIMO}_API_KEY 未配置 → simulated=true，回 mock 文本
 *     若已配置 → 返回 placeholder（真调代码 M6 接入）
 */

import { json, jsonError } from "../lib/respond.js";
import { checkAndIncrement, peek } from "../lib/ratelimit.js";
import type {
  AdvancedDemoRequest,
  AdvancedDemoResponse,
  AdvancedQuotaResponse,
  AdvancedVendor,
  Env,
} from "../types.js";

const DAILY_LIMIT_DEFAULT = 5;

function dailyLimit(env: Env): number {
  const n = parseInt(env.DAILY_ADVANCED_LIMIT || "", 10);
  return Number.isFinite(n) && n > 0 ? n : DAILY_LIMIT_DEFAULT;
}

function scopeKey(vendor: AdvancedVendor): string {
  return `adv:${vendor}`;
}

export async function handleAdvancedQuota(_request: Request, env: Env): Promise<Response> {
  const limit = dailyLimit(env);
  const [ds, mimo] = await Promise.all([
    peek(env, scopeKey("ds"), "global", limit),
    peek(env, scopeKey("mimo"), "global", limit),
  ]);
  const resp: AdvancedQuotaResponse = {
    ds:   { remaining: ds.remaining,   limit },
    mimo: { remaining: mimo.remaining, limit },
  };
  return json(resp);
}

export async function handleAdvancedDemo(
  vendor: AdvancedVendor,
  request: Request,
  env: Env,
): Promise<Response> {
  let body: AdvancedDemoRequest;
  try {
    body = (await request.json()) as AdvancedDemoRequest;
  } catch {
    return jsonError(400, "bad_request", "invalid JSON body");
  }
  if (!body.prompt) return jsonError(400, "bad_request", "prompt is required");
  if (!body.session_id) return jsonError(400, "bad_request", "session_id is required");

  const limit = dailyLimit(env);
  const rl = await checkAndIncrement(env, scopeKey(vendor), "global", limit);
  if (!rl.allowed) {
    return jsonError(
      429,
      "advanced_quota_exhausted",
      `今日 ${vendorLabel(vendor)} 真演配额 ${limit} 次已用完 · 明天再试或自配 key`,
    );
  }

  const hasKey = vendor === "ds" ? !!env.DEEPSEEK_API_KEY : !!env.MIMO_API_KEY;
  const t0 = performance.now();
  let text: string;
  let simulated: boolean;
  if (!hasKey) {
    text = mockText(vendor, body.prompt);
    simulated = true;
  } else {
    text = `[真演 ${vendorLabel(vendor)} 待接入 · keys 已配，真调代码 M6 milestone 接入]`;
    simulated = false;
  }
  const latency = Math.round(performance.now() - t0);

  const resp: AdvancedDemoResponse = {
    vendor,
    text,
    latency_ms: latency,
    remaining: rl.remaining,
    limit,
    simulated,
  };
  return json(resp);
}

function vendorLabel(v: AdvancedVendor): string {
  return v === "ds" ? "DeepSeek" : "MiMo";
}

function mockText(vendor: AdvancedVendor, prompt: string): string {
  const label = vendorLabel(vendor);
  return `[${label} 真演占位 · M6 部署后接真 key]\n你的 prompt："${prompt.slice(0, 80)}${prompt.length > 80 ? "…" : ""}"\nAIG dashboard 已记录此 BYOK 调用，真演时此处显示 ${label} 真实回复 + latency + cost。`;
}
