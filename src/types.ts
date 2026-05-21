/**
 * 类型定义 — Worker env + API request/response 契约（M4）。
 */

export interface Env {
  // bindings
  ASSETS: Fetcher;
  AI: Ai;
  DEMO_KV: KVNamespace;
  DEMO_DB: D1Database;

  // vars
  DEFAULT_MODEL: string;
  EDGE_MODEL: string;
  DAILY_IP_LIMIT: string;
  DAILY_ADVANCED_LIMIT: string;

  // secrets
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
  preview?: boolean;
  model?: string;
}
export interface CacheDemoResponse {
  text: string;
  latency_ms: number;
  cost_usd: number;
  cache_hit: boolean;
  model: string;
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

// ─── /api/advanced/{vendor} ───
export type AdvancedVendor = "ds" | "mimo";
export interface AdvancedDemoRequest {
  prompt: string;
  session_id: string;
}
export interface AdvancedDemoResponse {
  vendor: AdvancedVendor;
  text: string;
  latency_ms: number;
  remaining: number;
  limit: number;
  simulated: boolean;
}
export interface AdvancedQuotaResponse {
  ds:   { remaining: number; limit: number };
  mimo: { remaining: number; limit: number };
}
