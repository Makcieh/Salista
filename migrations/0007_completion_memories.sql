-- A completion belongs to one watch-through. An explicit rewatch clears
-- the pointer on the series, leaving the previous diary entry intact.
ALTER TABLE series ADD COLUMN completion_memory_id TEXT;
-- NULL identifies a regular screening. An empty string is a completion
-- without catalog artwork. Keep a snapshot if tracking stops.
ALTER TABLE watch_memories ADD COLUMN completion_poster TEXT;

-- Use existing diary entries where available. Older records have no
-- reliable finish date, so group these separately instead of dating them today.
UPDATE series SET completion_memory_id = COALESCE((
  SELECT m.id FROM watch_memories m
  WHERE m.user_id = series.user_id AND m.media_id = series.id
    AND m.media_type = series.media_type
  ORDER BY m.created_at DESC LIMIT 1
), 'finish-' || lower(hex(randomblob(16))))
WHERE status = 'watched' AND media_type IN ('anime', 'series');

INSERT INTO watch_memories (
  id, user_id, media_id, title, media_type, watched_at_label, short_date,
  month_key, location, short_location, rating, photo_url, note, created_at, completion_poster
)
SELECT completion_memory_id, user_id, id, title, media_type, 'Previously completed',
  'Completed', 'Earlier', '', '', 0, '', '', 0, poster_url
FROM series WHERE completion_memory_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM watch_memories m WHERE m.id = series.completion_memory_id
);
