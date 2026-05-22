/**
 * CF AI Demo · Worker 入口
 *
 * 演示能力对照（路由表）：
 *   /api/cache-demo            → Response Cache + AIG-WAI / AIG-BYOK-MiMo / AIG-DS / AIG-Built-in mock
 *   /api/edge-demo             → Workers AI 边缘 vs OR 第三方 provider
 *   /api/routing-demo/simulate → Dynamic Routing 跨产品 fallback
 *   /api/stats                 → 全局仪表数据
 *   /api/observability         → D1 24h 聚合
 *
 * 限流策略（v3 起）：
 *   demo 代码不加任何人为限制 · 撞的就是平台真硬限：
 *   OR free 50 RPD · WAI 10K neurons/day · BYOK 用您 vendor key 配额 · UB 用 CF Credits 余额。
 */

import { handleCacheDemo } from "./routes/cache-demo.js";
import { handleEdgeDemo } from "./routes/edge-demo.js";
import {
  handleRoutingFailover,
  handleRoutingAb,
  handleRoutingConditional,
  handleRoutingBudget,
} from "./routes/routing-v2.js";
import { handleStats } from "./routes/stats.js";
import { handleObservability } from "./routes/observability.js";
import { handleObserveGraphQL } from "./routes/observe-graphql.js";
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
        if (pathname === "/api/routing/v2/failover" && request.method === "POST") {
          return await handleRoutingFailover(request, env, ctx);
        }
        if (pathname === "/api/routing/v2/ab" && request.method === "POST") {
          return await handleRoutingAb(request, env, ctx);
        }
        if (pathname === "/api/routing/v2/conditional" && request.method === "POST") {
          return await handleRoutingConditional(request, env, ctx);
        }
        if (pathname === "/api/routing/v2/budget" && request.method === "POST") {
          return await handleRoutingBudget(request, env, ctx);
        }
        if (pathname === "/api/stats" && request.method === "GET") {
          return await handleStats(request, env);
        }
        if (pathname === "/api/observability" && request.method === "GET") {
          return await handleObservability(request, env);
        }
        if (pathname === "/api/observe/graphql-demo" && request.method === "GET") {
          return await handleObserveGraphQL(request, env);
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
