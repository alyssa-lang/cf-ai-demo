/**
 * GET /api/observe/graphql-demo
 *
 * 真打 CF GraphQL Analytics API · 拉 cf-ai-demo-main 过去 24 小时的实际流量统计
 * 客户看到的是"在 AIG dashboard 之外，您能通过 GraphQL 拿到什么数据"的实证
 *
 * 需要 wrangler secret put CF_API_TOKEN 的 token 具备:
 *   Account Analytics: Read 权限
 *
 * Token 缺失时返友好提示，不抛 500
 */

import { json, jsonError } from "../lib/respond.js";
import type { Env } from "../types.js";

const GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql";

interface GraphQLResp {
  data?: {
    viewer?: {
      accounts?: Array<{
        requests?: Array<{
          count: number;
          dimensions: {
            model?: string;
            provider?: string;
            gateway?: string;
            datetimeHour?: string;
          };
        }>;
      }>;
    };
  };
  errors?: Array<{ message: string }>;
}

export async function handleObserveGraphQL(_request: Request, env: Env): Promise<Response> {
  if (!env.CF_API_TOKEN) {
    return json({
      ok: false,
      error: "missing_token",
      message: "未配 CF_API_TOKEN secret · 演示部署时需 `wrangler secret put CF_API_TOKEN` 注入一个 Account Analytics: Read 权限的 token",
    }, { status: 200 });
  }
  if (!env.CF_ACCOUNT_ID) {
    return jsonError(500, "missing_config", "CF_ACCOUNT_ID not set");
  }

  // 拉过去 24h 的 cf-ai-demo-main 流量统计 · 按 hour + model + provider 分组
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
  const since = yesterday.toISOString().slice(0, 19) + "Z";
  const until = now.toISOString().slice(0, 19) + "Z";

  const query = `
    query AIGStats($acc: String!, $since: Time!, $until: Time!) {
      viewer {
        accounts(filter: { accountTag: $acc }) {
          requests: aiGatewayRequestsAdaptiveGroups(
            limit: 100
            filter: {
              datetimeHour_geq: $since,
              datetimeHour_leq: $until,
              gateway: "cf-ai-demo-main"
            }
            orderBy: [datetimeHour_DESC]
          ) {
            count
            dimensions {
              model
              provider
              gateway
              datetimeHour
            }
          }
        }
      }
    }
  `;

  const t0 = performance.now();
  try {
    const resp = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.CF_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        variables: { acc: env.CF_ACCOUNT_ID, since, until },
      }),
    });

    const data = (await resp.json()) as GraphQLResp;
    const latencyMs = Math.round(performance.now() - t0);

    if (data.errors) {
      return json({
        ok: false,
        error: "graphql_error",
        message: data.errors.map((e) => e.message).join("; "),
        raw: data,
      }, { status: 200 });
    }

    const rows = data.data?.viewer?.accounts?.[0]?.requests ?? [];

    // 客户端友好聚合：总请求数 / 按 model 分组 / 按 hour 时序
    const totalRequests = rows.reduce((a, r) => a + (r.count || 0), 0);
    const byModel: Record<string, number> = {};
    const byProvider: Record<string, number> = {};
    const byHour: Record<string, number> = {};
    for (const r of rows) {
      const m = r.dimensions.model || "(unknown)";
      const p = r.dimensions.provider || "(unknown)";
      const h = r.dimensions.datetimeHour || "(unknown)";
      byModel[m] = (byModel[m] || 0) + (r.count || 0);
      byProvider[p] = (byProvider[p] || 0) + (r.count || 0);
      byHour[h] = (byHour[h] || 0) + (r.count || 0);
    }

    return json({
      ok: true,
      query_meta: {
        gateway: "cf-ai-demo-main",
        window: { since, until },
        latency_ms: latencyMs,
        raw_row_count: rows.length,
      },
      stats: {
        total_requests: totalRequests,
        by_model: byModel,
        by_provider: byProvider,
        by_hour: byHour,
      },
      raw_rows: rows.slice(0, 20), // 前 20 行原始数据让客户看到 GraphQL 真返回的结构
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return jsonError(502, "fetch_failed", msg);
  }
}
