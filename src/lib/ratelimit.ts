/**
 * KV-based 计数限流。
 *
 * 当前生效场景（2026-05-21 v2.2）：
 *   - 高级模式 DS/MiMo 真调日 5 次（DATA-SOURCES §5.6）
 *
 * 通用 IP 30/day 限流已移除（4 层兜底已够，详 DESIGN-SPEC §10）。
 * API 通用化保留，供未来加新限流场景使用。
 *
 * 设计：
 *   - key 格式：`{scope}:{id}:{YYYY-MM-DD}` · ttl = 86400s
 *   - 原子性：KV 不支持事务，先 get 再 put — 极端并发下可能多记 1-2 次，对 demo 限流足够
 */

import type { Env } from "../types.js";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
}

const TTL_SECONDS = 86_400;

function todayKey(scope: string, id: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return `${scope}:${id}:${today}`;
}

/** 检查并 +1 计数。allowed=false 表示已超限（计数不会再 +1）。 */
export async function checkAndIncrement(
  env: Env,
  scope: string,
  id: string,
  limit: number,
): Promise<RateLimitResult> {
  if (!env.DEMO_KV) {
    // KV 未配置时退化为放行（dev 调试用）
    return { allowed: true, remaining: limit, limit };
  }
  const key = todayKey(scope, id);
  const current = parseInt((await env.DEMO_KV.get(key)) || "0", 10);
  if (current >= limit) {
    return { allowed: false, remaining: 0, limit };
  }
  await env.DEMO_KV.put(key, String(current + 1), { expirationTtl: TTL_SECONDS });
  return { allowed: true, remaining: limit - (current + 1), limit };
}

/** 只读：当前计数与 remaining，不增加。 */
export async function peek(
  env: Env,
  scope: string,
  id: string,
  limit: number,
): Promise<RateLimitResult> {
  if (!env.DEMO_KV) {
    return { allowed: true, remaining: limit, limit };
  }
  const key = todayKey(scope, id);
  const current = parseInt((await env.DEMO_KV.get(key)) || "0", 10);
  return {
    allowed: current < limit,
    remaining: Math.max(0, limit - current),
    limit,
  };
}
