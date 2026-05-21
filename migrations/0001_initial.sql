-- CF AI Demo · D1 schema 0001 initial
-- BUILD-BRIEF §7.1 隐私：D1 只存 metadata（model / latency / cost / cache_hit / ts），不存客户 prompt 完整文本
-- 但保留 prompt_hash 用于跨 session 去重统计，长 prompt 截断 200 字符存 prompt_preview 仅供调试

CREATE TABLE IF NOT EXISTS demo_sessions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id      TEXT    NOT NULL,
  route           TEXT    NOT NULL,           -- 'cf' | 'or' | 'wai-fallback' | 'advanced-ds' | 'advanced-mimo'
  model           TEXT    NOT NULL,           -- 实际打的 model id (Choice B 下是 v4-flash:free)
  prompt_preview  TEXT,                       -- 前 200 字符（DEBUG · §7.1 不存完整 prompt）
  prompt_hash     TEXT,                       -- SHA-256 prompt[0..2000]，用于去重统计
  response_chars  INTEGER,                    -- 响应字符数（粗略估计 token）
  latency_ms      INTEGER NOT NULL,
  cost_usd        REAL    NOT NULL DEFAULT 0,
  cache_hit       INTEGER NOT NULL DEFAULT 0, -- 0/1（SQLite 没 BOOLEAN）
  preview_mode    INTEGER NOT NULL DEFAULT 0,
  status          TEXT    NOT NULL,           -- 'ok' | 'error'
  error_message   TEXT,
  ts              INTEGER NOT NULL            -- Unix ms
);

CREATE INDEX IF NOT EXISTS idx_demo_sessions_ts          ON demo_sessions (ts);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_session_id  ON demo_sessions (session_id);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_route_ts    ON demo_sessions (route, ts);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_cache_hit   ON demo_sessions (cache_hit);
