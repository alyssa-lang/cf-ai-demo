/**
 * CF AI Demo · Worker 入口（M3）
 *
 * 路由表：
 *   ① /api/cache-demo            → Response Cache
 *   ③ /api/routing-demo/simulate  → Dynamic Routing 跨产品 fallback
 *   ④ /api/edge-demo              → Workers AI 边缘 vs OR 第三方 provider
 *   /api/stats                    → 全局仪表数据
 *   /api/advanced/{ds,mimo}       → 高级模式真闭源 vendor 演示（placeholder · 真调 M6 接入）
 *   /api/advanced/quota           → 高级模式剩余次数（KV 计数 5/day per vendor）
 */

import { handleCacheDemo } from "./routes/cache-demo.js";
import { handleEdgeDemo } from "./routes/edge-demo.js";
import { handleRoutingDemo } from "./routes/routing-demo.js";
import { handleStats } from "./routes/stats.js";
import { handleAdvancedDemo, handleAdvancedQuota } from "./routes/advanced.js";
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
        if (pathname === "/api/advanced/quota" && request.method === "GET") {
          return await handleAdvancedQuota(request, env);
        }
        if (pathname === "/api/advanced/ds" && request.method === "POST") {
          return await handleAdvancedDemo("ds", request, env);
        }
        if (pathname === "/api/advanced/mimo" && request.method === "POST") {
          return await handleAdvancedDemo("mimo", request, env);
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
