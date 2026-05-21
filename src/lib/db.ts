/**
 * D1 demo_sessions 写入封装。
 *
 * 用 ctx.waitUntil 非阻塞写，写失败仅 console.error，不影响响应。
 * 隐私：IP 通过 SHA-256 + salt 截 16 hex 字符存（无法逆推为真 IP）。
 */

import type { Env } from "../types.js";

export type SessionStatus = "success" | "error" | "fallback";
export type EndpointLabel =
  | "cache-demo"
  | "choice-b"
  | "edge-demo"
  | "routing-demo"
  | "advanced-ds"
  | "advanced-mimo";

export interface SessionRecord {
  session_id: string;
  endpoint: EndpointLabel;
  model: string;
  latency_ms: number;
  status: SessionStatus;
  cache_hit?: boolean;
  preview_mode?: boolean;
  tokens_in?: number | null;
  tokens_out?: number | null;
  cost_usd?: number;
  ip_hash?: string | null;
  error_msg?: string | null;
}

/** 用 SHA-256 + 应用盐截 16 hex 字符；无法逆推真 IP，但同 IP 哈希稳定 */
export async function hashIp(ip: string): Promise<string> {
  const buf = new TextEncoder().encode(`${ip}:cf-ai-demo`);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest).slice(0, 8))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 非阻塞写一条 session record；DB 未配置则 silent 跳过 */
export function recordSession(env: Env, ctx: ExecutionContext, rec: SessionRecord): void {
  if (!env.DEMO_DB) return;

  const stmt = env.DEMO_DB.prepare(
    `INSERT INTO demo_sessions
       (session_id, route, endpoint, model, latency_ms, cache_hit, preview_mode,
        tokens_in, tokens_out, cost_usd, ip_hash, status, error_message, ts)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`,
  ).bind(
    rec.session_id,
    rec.endpoint,                                // mirror endpoint → route（0001 NOT NULL）
    rec.endpoint,
    rec.model,
    rec.latency_ms,
    rec.cache_hit ? 1 : 0,
    rec.preview_mode ? 1 : 0,
    rec.tokens_in ?? null,
    rec.tokens_out ?? null,
    rec.cost_usd ?? 0,
    rec.ip_hash ?? null,
    rec.status,
    rec.error_msg ? rec.error_msg.slice(0, 200) : null,
    Date.now(),
  );

  ctx.waitUntil(
    stmt.run().catch((e) => {
      console.error("D1 insert failed:", e instanceof Error ? e.message : e);
    }),
  );
}
