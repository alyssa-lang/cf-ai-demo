/**
 * 类型定义 — Worker env + API request/response 契约。
 */

export interface Env {
  // bindings
  ASSETS: Fetcher;
  AI: Ai;

  // vars（wrangler.toml [vars]）
  DEFAULT_MODEL: string;
  EDGE_MODEL: string;
  MIMO_MODEL: string;

  DEMO_KV: KVNamespace;
  DEMO_DB: D1Database;

  // secrets（wrangler secret put 注入；M2 起用到）
  CF_ACCOUNT_ID?: string;
  CF_AIG_ID?: string;
  CF_AIG_TOKEN?: string;
  CF_API_TOKEN?: string;   // 用于调 CF GraphQL Analytics API (observe ③ 真打 demo)
  OPENROUTER_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  MIMO_API_KEY?: string;
}

// ─── /api/cache-demo ───
export type CfStack = "aig-wai" | "aig-mimo" | "aig-ds" | "aig-builtin";

export interface CacheDemoRequest {
  prompt: string;
  session_id: string;
  side: "cf" | "or";
  cf_stack?: CfStack;      // side='cf' 时必填，决定后端调哪个 lib
  cf_model?: string;       // side='cf' 时所选模型 id（@cf/... 或 mimo-v2-pro 或 anthropic/claude-...）
  or_model?: string;       // side='or' 时所选 OR 模型 id（默认 env.DEFAULT_MODEL）
}
export interface CacheDemoResponse {
  text: string;
  latency_ms: number;
  cost_usd: number;
  cache_hit: boolean;
  model: string;           // 实际打的 model
  side: "cf" | "or";
  stack: CfStack | "or-direct";
  mock: boolean;           // true = 未配 key 的 vendor 路径示意，未真调用
  reasoning?: string;      // thinking 模型的 reasoning_content
}

// ─── /api/edge-demo ───
export interface EdgeDemoRequest {
  prompt: string;
  session_id: string;
}
export interface EdgeDemoSide {
  text: string;
  latency_ms: number;
  model: string;
}
export interface EdgeDemoResponse {
  cf: EdgeDemoSide & { edge_region: string };
  or: EdgeDemoSide & { provider: string };
}

// ─── /api/routing-demo/simulate ───
export interface RoutingDemoRequest {
  session_id: string;
}
export type RoutingStatus = "ok" | "down" | "fallback" | "5xx";
export interface RoutingEvent {
  ts: number;
  route: "cf" | "or";
  status: RoutingStatus;
  vendor: string;
  latency_ms?: number;
  error?: string;
}
export interface RoutingDemoResponse {
  events: RoutingEvent[];
}

// ─── /api/stats ───
export interface StatsResponse {
  total_saved_usd: number;
  cache_hits: number;
  total_requests: number;
  cache_hit_rate: number;
}

// ─── /api/observability ───
export interface ObservabilityResponse {
  last_24h: {
    total_requests: number;
    cache_hit_rate: number;
    error_rate: number;
    avg_latency_ms: number;
    by_endpoint: Array<{ endpoint: string; count: number; avg_latency_ms: number }>;
    by_model:    Array<{ model: string;    count: number; avg_latency_ms: number }>;
  };
  latency_scatter: Array<{
    ts: number;
    latency_ms: number;
    endpoint: string;
    cache_hit: boolean;
    status: string;
  }>;
  timeline: Array<{
    hour: string;            // 'YYYY-MM-DD HH'
    requests: number;
    cache_hits: number;
    errors: number;
  }>;
  is_empty: boolean;         // true 表示 24h 内没数据，前端显 placeholder
}
