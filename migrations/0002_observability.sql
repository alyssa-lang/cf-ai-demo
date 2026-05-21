-- CF AI Demo · D1 schema 0002 · observability columns
-- M5: 给 demo_sessions 加 endpoint / ip_hash / tokens_in / tokens_out 列
-- 不动 0001 已有列；旧列 (prompt_preview / prompt_hash / response_chars) M5 不再写入但保留

ALTER TABLE demo_sessions ADD COLUMN endpoint   TEXT;
ALTER TABLE demo_sessions ADD COLUMN ip_hash    TEXT;
ALTER TABLE demo_sessions ADD COLUMN tokens_in  INTEGER;
ALTER TABLE demo_sessions ADD COLUMN tokens_out INTEGER;

CREATE INDEX IF NOT EXISTS idx_demo_sessions_endpoint    ON demo_sessions (endpoint);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_endpoint_ts ON demo_sessions (endpoint, ts);
CREATE INDEX IF NOT EXISTS idx_demo_sessions_status_ts   ON demo_sessions (status, ts);
