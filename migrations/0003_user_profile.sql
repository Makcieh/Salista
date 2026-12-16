-- Add Watcher Profile fields and user preferences to users table

ALTER TABLE users ADD COLUMN handle TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN watcher_type TEXT NOT NULL DEFAULT 'plot';
ALTER TABLE users ADD COLUMN auto_hide_filler INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN save_watch_location INTEGER NOT NULL DEFAULT 1;
