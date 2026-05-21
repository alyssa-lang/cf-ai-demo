/**
 * CF AI Demo · Worker 入口（M2）
 *
 * 路由表：
 *   ① /api/cache-demo            → Response Cache
 *   ② BYOK 费率                   → 纯前端计算
 *   ③ /api/routing-demo/simulate  → Dynamic Routing 跨产品 fallback（双 fetch 模拟）
 *   ④ /api/edge-demo              → Workers AI 边缘 vs OR 第三方 provider
 *   /api/stats                    → 全局仪表数据
 */

import { handleCacheDemo } from "./routes/cache-demo.js";
import { handleEdgeDemo } from "./routes/edge-demo.js";
import { handleRoutingDemo } from "./routes/routing-demo.js";
import { handleStats } from "./routes/stats.js";
import { jsonError } from "./lib/respond.js";
import type { Env } from "./types.js";

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/")) {
      try {
        if (pathname === "/api/cache-demo" && request.method === "POST") {
          return await handleCacheDemo(request, env);
        }
        if (pathname === "/api/edge-demo" && request.method === "POST") {
          return await handleEdgeDemo(request, env);
        }
        if (pathname === "/api/routing-demo/simulate" && request.method === "POST") {
          return await handleRoutingDemo(request, env);
        }
        if (pathname === "/api/stats" && request.method === "GET") {
          return await handleStats(request, env);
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
