/**
 * CF AI Demo · Worker 入口（M4）
 *
 * IP 限流（M4）：所有"演示动作"endpoint 每 IP 每天 30 次（env.DAILY_IP_LIMIT）。
 * 只读 endpoint (/api/stats、/api/advanced/quota) 不限流。
 */

import { handleCacheDemo } from "./routes/cache-demo.js";
import { handleEdgeDemo } from "./routes/edge-demo.js";
import { handleRoutingDemo } from "./routes/routing-demo.js";
import { handleStats } from "./routes/stats.js";
import { handleAdvancedDemo, handleAdvancedQuota } from "./routes/advanced.js";
import { jsonError } from "./lib/respond.js";
import { checkAndIncrement } from "./lib/ratelimit.js";
import type { Env } from "./types.js";

const RATE_LIMITED_PATHS = new Set([
  "/api/cache-demo",
  "/api/edge-demo",
  "/api/routing-demo/simulate",
  "/api/advanced/ds",
  "/api/advanced/mimo",
]);

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/")) {
      try {
        if (RATE_LIMITED_PATHS.has(pathname) && request.method === "POST") {
          const ip = clientIp(request);
          const limit = parseInt(env.DAILY_IP_LIMIT || "30", 10);
          const rl = await checkAndIncrement(env, "ip", ip, limit);
          if (!rl.allowed) {
            return jsonError(
              429,
              "ip_quota_exhausted",
              `今日 ${limit} 次 demo 额度已用完，欢迎 fork repo 自己跑无限次`,
            );
          }
        }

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
