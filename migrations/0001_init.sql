-- Salista D1 (SQLite) initial schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  total_movies_offset INTEGER NOT NULL DEFAULT 146,
  total_photos_offset INTEGER NOT NULL DEFAULT 90,
  total_series_offset INTEGER NOT NULL DEFAULT 13,
  total_plot_eps_offset INTEGER NOT NULL DEFAULT 311,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS movies (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'movie',
  release_date TEXT NOT NULL,
  release_year TEXT NOT NULL,
  runtime TEXT NOT NULL,
  genres_json TEXT NOT NULL,
  certification TEXT NOT NULL DEFAULT 'PG-13',
  overall_rating REAL NOT NULL DEFAULT 8.0,
  votes_label TEXT NOT NULL DEFAULT '12K votes',
  user_rating REAL,
  status TEXT NOT NULL DEFAULT 'watched',
  watched_date_short TEXT,
  poster_url TEXT NOT NULL,
  backdrop_url TEXT NOT NULL,
  synopsis TEXT NOT NULL,
  cast_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS series (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'anime',
  format_label TEXT NOT NULL,
  season_label TEXT NOT NULL,
  season_full_label TEXT NOT NULL,
  rating REAL NOT NULL DEFAULT 4.5,
  overall_rating REAL NOT NULL DEFAULT 8.5,
  status TEXT NOT NULL DEFAULT 'watching',
  total_episodes INTEGER NOT NULL DEFAULT 12,
  watched_episodes INTEGER NOT NULL DEFAULT 0,
  poster_url TEXT NOT NULL,
  backdrop_url TEXT NOT NULL,
  next_cue_label TEXT NOT NULL DEFAULT 'All Canon',
  counts_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS episodes (
  id TEXT NOT NULL,
  series_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  classification TEXT NOT NULL,
  runtime TEXT NOT NULL,
  skip_recommended INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL,
  watched INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, series_id) REFERENCES series(user_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(user_id, series_id, episode_number);

CREATE TABLE IF NOT EXISTS watch_memories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  media_type TEXT NOT NULL DEFAULT 'movie',
  watched_at_label TEXT NOT NULL,
  short_date TEXT NOT NULL,
  month_key TEXT NOT NULL,
  location TEXT NOT NULL,
  short_location TEXT NOT NULL,
  rating REAL NOT NULL,
  photo_url TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_memories_user_created ON watch_memories(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watchlist (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  media_id TEXT,
  series_id TEXT,
  title TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'movie',
  badge_label TEXT NOT NULL,
  meta_primary TEXT NOT NULL,
  meta_secondary TEXT NOT NULL,
  action_type TEXT NOT NULL DEFAULT 'log',
  poster_url TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_watchlist_user_created ON watchlist(user_id, created_at DESC);
