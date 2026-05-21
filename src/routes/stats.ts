/**
 * GET /api/stats
 *
 * 全局仪表数据：累计省钱 / 缓存命中率 / 总请求数
 * M1：返回 mock 数字（有点真实感的预设值，让 header 仪表不空）
 * M2：从 KV 读 demo:stats:* 三个 key（M4 才真正启用 KV）
 */

import { json } from "../lib/respond.js";
import type { Env, StatsResponse } from "../types.js";

export async function handleStats(_request: Request, _env: Env): Promise<Response> {
  const resp: StatsResponse = {
    total_saved_usd: 4.27,
    cache_hits: 30,
    total_requests: 47,
    cache_hit_rate: 30 / 47,
  };
  return json(resp);
}
