-- Retain the newest exact catalog match per user. Leave free-text and
-- ambiguous legacy entries untouched until their identity can be established.
DELETE FROM watchlist WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY user_id, media_id ORDER BY created_at DESC, id DESC
    ) AS position FROM watchlist
    WHERE media_id IS NOT NULL AND media_id <> '' AND series_id IS NULL
  ) WHERE position > 1
);
DELETE FROM watchlist WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY user_id, series_id ORDER BY created_at DESC, id DESC
    ) AS position FROM watchlist
    WHERE series_id IS NOT NULL AND series_id <> '' AND media_id IS NULL
  ) WHERE position > 1
);
CREATE UNIQUE INDEX watchlist_movie ON watchlist(user_id, media_id)
  WHERE media_id IS NOT NULL AND media_id <> '' AND series_id IS NULL;
CREATE UNIQUE INDEX watchlist_series ON watchlist(user_id, series_id)
  WHERE series_id IS NOT NULL AND series_id <> '' AND media_id IS NULL;
