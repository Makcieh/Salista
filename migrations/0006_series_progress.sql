-- Bulk completion covers episodes known at the time, including unloaded pages.
-- Explicit per-episode checks take precedence when a user makes an exception.
ALTER TABLE series ADD COLUMN watched_through INTEGER NOT NULL DEFAULT 0;
UPDATE series SET watched_through = total_episodes
  WHERE status = 'watched' AND watched_episodes = total_episodes;
UPDATE episodes SET watched = 1 WHERE EXISTS (
  SELECT 1 FROM series WHERE series.user_id = episodes.user_id
    AND series.id = episodes.series_id AND series.watched_through > 0
);
UPDATE series SET watched_episodes = MIN(total_episodes, (
  SELECT COUNT(*) FROM episodes WHERE episodes.user_id = series.user_id
    AND episodes.series_id = series.id AND episodes.watched = 1
)) WHERE watched_through = 0;
UPDATE series SET status = CASE WHEN watched_episodes = total_episodes AND total_episodes > 0
  THEN 'watched' ELSE 'watching' END;
