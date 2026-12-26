-- Preserve unparseable legacy labels. New values use the viewer's local calendar.
ALTER TABLE watch_memories ADD COLUMN watched_local TEXT;
