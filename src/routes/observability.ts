/**
 * GET /api/observability
 *
 * 查 demo_sessions 表，全部聚合在 D1 SQL 里做，Worker 只组装 JSON 响应。
 * 24h 窗口：ts > now() - 86400000 ms
 *
 * 空表时 is_empty=true，前端显友好 placeholder。
 */

import { json, jsonError } from "../lib/respond.js";
import type { Env, ObservabilityResponse } from "../types.js";

export async function handleObservability(_request: Request, env: Env): Promise<Response> {
  if (!env.DEMO_DB) {
    return jsonError(503, "db_unavailable", "DEMO_DB binding not configured");
  }

  try {
    const cutoff = Date.now() - 86_400_000;       // 24h

    // 并发跑 4 个 D1 query
    const [overview, byEndpoint, byModel, recent, timeline] = await Promise.all([
      env.DEMO_DB.prepare(
        `SELECT
           COUNT(*)                                                    AS total,
           SUM(CASE WHEN cache_hit = 1 THEN 1 ELSE 0 END)               AS cache_hits,
           SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END)            AS errors,
           AVG(latency_ms)                                              AS avg_latency
         FROM demo_sessions
         WHERE ts > ?1`,
      ).bind(cutoff).first<{
        total: number;
        cache_hits: number | null;
        errors: number | null;
        avg_latency: number | null;
      }>(),

      env.DEMO_DB.prepare(
        `SELECT
           endpoint                                                     AS endpoint,
           COUNT(*)                                                     AS count,
           AVG(latency_ms)                                              AS avg_latency_ms
         FROM demo_sessions
         WHERE ts > ?1 AND endpoint IS NOT NULL
         GROUP BY endpoint
         ORDER BY count DESC`,
      ).bind(cutoff).all<{ endpoint: string; count: number; avg_latency_ms: number }>(),

      env.DEMO_DB.prepare(
        `SELECT
           model                                                        AS model,
           COUNT(*)                                                     AS count,
           AVG(latency_ms)                                              AS avg_latency_ms
         FROM demo_sessions
         WHERE ts > ?1
         GROUP BY model
         ORDER BY count DESC
         LIMIT 10`,
      ).bind(cutoff).all<{ model: string; count: number; avg_latency_ms: number }>(),

      env.DEMO_DB.prepare(
        `SELECT
           ts                                                           AS ts,
           latency_ms                                                   AS latency_ms,
           endpoint                                                     AS endpoint,
           cache_hit                                                    AS cache_hit,
           status                                                       AS status
         FROM demo_sessions
         WHERE ts > ?1
         ORDER BY ts DESC
         LIMIT 100`,
      ).bind(cutoff).all<{
        ts: number;
        latency_ms: number;
        endpoint: string | null;
        cache_hit: number;
        status: string;
      }>(),

      env.DEMO_DB.prepare(
        `SELECT
           strftime('%Y-%m-%d %H', datetime(ts/1000, 'unixepoch'))      AS hour,
           COUNT(*)                                                     AS requests,
           SUM(CASE WHEN cache_hit = 1 THEN 1 ELSE 0 END)               AS cache_hits,
           SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END)            AS errors
         FROM demo_sessions
         WHERE ts > ?1
         GROUP BY hour
         ORDER BY hour ASC`,
      ).bind(cutoff).all<{
        hour: string;
        requests: number;
        cache_hits: number | null;
        errors: number | null;
      }>(),
    ]);

    const total = overview?.total ?? 0;
    const isEmpty = total === 0;

    const resp: ObservabilityResponse = {
      last_24h: {
        total_requests: total,
        cache_hit_rate: total > 0 ? (overview!.cache_hits ?? 0) / total : 0,
        error_rate:     total > 0 ? (overview!.errors ?? 0) / total : 0,
        avg_latency_ms: Math.round(overview?.avg_latency ?? 0),
        by_endpoint: (byEndpoint.results ?? []).map((r) => ({
          endpoint: r.endpoint,
          count: r.count,
          avg_latency_ms: Math.round(r.avg_latency_ms),
        })),
        by_model: (byModel.results ?? []).map((r) => ({
          model: r.model,
          count: r.count,
          avg_latency_ms: Math.round(r.avg_latency_ms),
        })),
      },
      latency_scatter: (recent.results ?? []).map((r) => ({
        ts: r.ts,
        latency_ms: r.latency_ms,
        endpoint: r.endpoint ?? "unknown",
        cache_hit: r.cache_hit === 1,
        status: r.status,
      })),
      timeline: (timeline.results ?? []).map((r) => ({
        hour: r.hour,
        requests: r.requests,
        cache_hits: r.cache_hits ?? 0,
        errors: r.errors ?? 0,
      })),
      is_empty: isEmpty,
    };

    return json(resp);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown D1 error";
    return jsonError(500, "observability_query_failed", msg);
  }
}
