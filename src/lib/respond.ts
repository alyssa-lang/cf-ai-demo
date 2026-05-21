/**
 * JSON 响应工具 — 统一 content-type / CORS / 错误格式。
 */

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json<T>(body: T, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init?.headers || {}) },
  });
}

export function jsonError(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, { status });
}
