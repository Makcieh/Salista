export interface Env {
  DB: D1Database;
  AI?: Ai;
  PHOTOS?: R2Bucket;
  ASSETS: Fetcher;
  TMDB_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

export interface SessionUserRow {
  id: string;
  name: string;
  handle?: string;
  bio?: string;
  email: string;
  avatar_url: string;
  watcher_type?: string;
  auto_hide_filler?: number;
  save_watch_location?: number;
  created_at?: number;
  total_movies_offset: number;
  total_photos_offset: number;
  total_series_offset: number;
  total_plot_eps_offset: number;
}
