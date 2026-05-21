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
  DAILY_IP_LIMIT: string;
  DAILY_ADVANCED_LIMIT: string;

  DEMO_KV: KVNamespace;
  DEMO_DB: D1Database;

  // secrets（wrangler secret put 注入；M2 起用到）
  CF_ACCOUNT_ID?: string;
  CF_AIG_ID?: string;
  CF_AIG_TOKEN?: string;
  OPENROUTER_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  MIMO_API_KEY?: string;
}

// ─── /api/cache-demo ───
export interface CacheDemoRequest {
  prompt: string;
  route: "cf" | "or";
  session_id: string;
  preview?: boolean;       // Choice B 模拟模式 flag
  model?: string;          // 客户在 UI 选的 model id（preview=true 时后端忽略实际打 v4-flash）
}
export interface CacheDemoResponse {
  text: string;
  latency_ms: number;
  cost_usd: number;
  cache_hit: boolean;
  model: string;           // 实际打的 model（preview 模式下与 request.model 可能不一致）
  route: "cf" | "or";
  preview_mode?: boolean;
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

// ─── /api/advanced/{vendor} (高级模式 · 真闭源 vendor) ───
export type AdvancedVendor = "ds" | "mimo";
export interface AdvancedDemoRequest {
  prompt: string;
  session_id: string;
}
export interface AdvancedDemoResponse {
  vendor: AdvancedVendor;
  text: string;
  latency_ms: number;
  remaining: number;     // 今日剩余次数
  limit: number;         // 日上限（5）
  simulated: boolean;    // true 表示后端只做了 KV 计数没真调（key 未配）；M4 接 key 后 false
}
export interface AdvancedQuotaResponse {
  ds:   { remaining: number; limit: number };
  mimo: { remaining: number; limit: number };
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
