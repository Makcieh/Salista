-- Cache AI-verified Plot / Filler / Mixed / Recap episode classifications in D1

CREATE TABLE IF NOT EXISTS ai_episode_cache (
  series_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  classification TEXT NOT NULL,
  reason TEXT NOT NULL,
  model TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (series_id, episode_number)
);

CREATE INDEX IF NOT EXISTS idx_ai_episode_cache_series ON ai_episode_cache(series_id);
