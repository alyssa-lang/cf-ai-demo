/**
 * CF AI Demo · Worker 入口
 *
 * 演示能力对照（路由表）：
 *   ① /api/cache-demo            → Response Cache
 *   ② BYOK 费率                   → 纯前端计算
 *   ③ /api/routing-demo/simulate  → Dynamic Routing 跨产品 fallback
 *   ④ /api/edge-demo              → Workers AI 边缘 vs OR 第三方 provider
 *   ⑤ 观测                        → 前端 Chart.js（D1 实时数据）
 *   /api/stats                    → 全局仪表数据
 *   /api/observability            → D1 24h 聚合（M5）
 *   /api/advanced/{ds,mimo}       → 高级模式真闭源 vendor 演示（独立 5/day 限流）
 *   /api/advanced/quota           → 高级模式剩余次数
 *
 * 限流策略（M5 修订）：
 *   - 高级模式 5/day 保留（保护用户 vendor 配额）
 *   - 通用 IP 30/day 已移除：4 层兜底（AIG cache / OR free 50 RPD / WAI 10K neurons / 高级模式独立限）够用
 */

import { handleCacheDemo } from "./routes/cache-demo.js";
import { handleEdgeDemo } from "./routes/edge-demo.js";
import { handleRoutingDemo } from "./routes/routing-demo.js";
import { handleStats } from "./routes/stats.js";
import { handleAdvancedDemo, handleAdvancedQuota } from "./routes/advanced.js";
import { handleObservability } from "./routes/observability.js";
import { jsonError } from "./lib/respond.js";
import type { Env } from "./types.js";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/")) {
      try {
        if (pathname === "/api/cache-demo" && request.method === "POST") {
          return await handleCacheDemo(request, env, ctx);
        }
        if (pathname === "/api/edge-demo" && request.method === "POST") {
          return await handleEdgeDemo(request, env, ctx);
        }
        if (pathname === "/api/routing-demo/simulate" && request.method === "POST") {
          return await handleRoutingDemo(request, env, ctx);
        }
        if (pathname === "/api/stats" && request.method === "GET") {
          return await handleStats(request, env);
        }
        if (pathname === "/api/observability" && request.method === "GET") {
          return await handleObservability(request, env);
        }
        if (pathname === "/api/advanced/quota" && request.method === "GET") {
          return await handleAdvancedQuota(request, env);
        }
        if (pathname === "/api/advanced/ds" && request.method === "POST") {
          return await handleAdvancedDemo("ds", request, env, ctx);
        }
        if (pathname === "/api/advanced/mimo" && request.method === "POST") {
          return await handleAdvancedDemo("mimo", request, env, ctx);
        }
        return jsonError(404, "not_found", `unknown route: ${request.method} ${pathname}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "unknown error";
        return jsonError(500, "internal_error", msg);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
