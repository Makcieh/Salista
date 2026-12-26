import type {
  CatalogSearchItem,
  CatalogSeriesResponse,
  MediaType,
  MovieItem,
  SalistaState,
  SeriesItem,
  WatcherType,
} from '../types/media';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  networkError?: boolean;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function mediaUrl(src: string, base = API_BASE) {
  return src.startsWith('/api/photos/') ? base + src : src;
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  const url = `${API_BASE}${path}`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout?.(30000),
      credentials: API_BASE ? 'include' : 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        networkError: true,
        error: 'Backend API unavailable',
      };
    }

    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json.error || `Request failed (${res.status})`,
      };
    }

    return { ok: true, status: res.status, data: json };
  } catch {
    return {
      ok: false,
      status: 0,
      networkError: true,
      error: 'Could not reach Cloudflare Workers API',
    };
  }
}

export function localWatchTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export const salistaApi = {
  // Live Catalog APIs (Jikan/MAL, TVMaze, iTunes/TMDB)
  searchCatalog: (
    query: string,
    type: 'all' | 'movie' | 'anime' | 'series' = 'all',
  ) =>
    request<{ results: CatalogSearchItem[] }>(
      `/api/catalog/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
    ),

  getTrendingCatalog: () =>
    request<{ results: CatalogSearchItem[] }>('/api/catalog/trending'),

  getVibeSuggestions: (vibe: WatcherType) =>
    request<{
      results: (CatalogSearchItem & { kicker: string; tagline: string })[];
      vibe: WatcherType;
    }>(`/api/catalog/suggestions?vibe=${encodeURIComponent(vibe)}`),

  updateProfile: (payload: {
    name?: string;
    handle?: string;
    bio?: string;
    avatarUrl?: string;
    watcherType?: WatcherType;
    autoHideFiller?: boolean;
    saveWatchLocation?: boolean;
  }) =>
    request<{ state: SalistaState }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getCatalogMovie: (id: string) =>
    request<{ movie: MovieItem }>(`/api/catalog/movie/${encodeURIComponent(id)}`),

  getCatalogSeries: (id: string, season = 1) =>
    request<CatalogSeriesResponse>(
      `/api/catalog/series/${encodeURIComponent(id)}?season=${season}&page=${season}`,
    ),

  classifySeriesWithAi: (id: string, season = 1, force = true) =>
    request<CatalogSeriesResponse>(
      `/api/catalog/series/${encodeURIComponent(id)}/ai-classify`,
      {
        method: 'POST',
        body: JSON.stringify({ season, page: season, force }),
      },
    ),

  // Auth & Bootstrap
  bootstrap: () =>
    request<{ state: SalistaState; backend: string }>('/api/bootstrap'),

  demoSignIn: () =>
    request<{ state: SalistaState }>('/api/auth/demo', { method: 'POST' }),

  signIn: (email: string, password: string) =>
    request<{ state: SalistaState }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  signUp: (name: string, email: string, password: string) =>
    request<{ state: SalistaState }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),

  signOut: () =>
    request<{ ok: boolean }>('/api/auth/signout', { method: 'POST' }),

  // User Data Mutations
  addScreening: (payload: {
    mediaId?: string;
    watchlistId?: string;
    requestId?: string;
    title: string;
    mediaType: MediaType;
    releaseYear: string;
    runtime: string;
    genres: string[];
    rating: number;
    photoUrl: string;
    posterUrl?: string;
    backdropUrl?: string;
    synopsis?: string;
    overallRating?: number;
    watchedLocal: string;
    location: string;
    note: string;
  }) =>
    request<{ mediaId: string; state: SalistaState }>('/api/screenings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMovieRating: (
    movieId: string,
    rating: number,
    movie?: Partial<MovieItem>,
  ) =>
    request<{ state: SalistaState }>(
      `/api/movies/${encodeURIComponent(movieId)}/rating`,
      {
        method: 'PATCH',
        body: JSON.stringify({ rating, movie }),
      },
    ),

  updateWatchPhoto: (
    movieId: string,
    photoUrl: string,
    movie?: Partial<MovieItem>,
  ) =>
    request<{ photoUrl: string; state: SalistaState }>(
      `/api/movies/${encodeURIComponent(movieId)}/photo`,
      {
        method: 'PATCH',
        body: JSON.stringify({ photoUrl, movie, watchedLocal: localWatchTime() }),
      },
    ),

  trackSeries: (series: SeriesItem) =>
    request<{ state: SalistaState }>('/api/series/track', {
      method: 'POST',
      body: JSON.stringify({ series }),
    }),

  toggleEpisodeWatched: (
    seriesId: string,
    episodeId: string,
    series?: SeriesItem,
  ) =>
    request<{ state: SalistaState }>(
      `/api/series/${encodeURIComponent(seriesId)}/episodes/${encodeURIComponent(episodeId)}/toggle`,
      {
        method: 'PATCH',
        body: JSON.stringify({ series, watchedLocal: localWatchTime() }),
      },
    ),

  toggleSeriesStatus: (seriesId: string) =>
    request<{ state: SalistaState }>(
      `/api/series/${encodeURIComponent(seriesId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ watchedLocal: localWatchTime() }) },
    ),

  removeSeries: (seriesId: string) =>
    request<{ state: SalistaState }>(
      `/api/series/${encodeURIComponent(seriesId)}`,
      { method: 'DELETE' },
    ),

  removeMovie: (movieId: string) =>
    request<{ state: SalistaState }>(
      `/api/movies/${encodeURIComponent(movieId)}`,
      { method: 'DELETE' },
    ),

  updateMemory: (memoryId: string, changes: { rating: number; note: string; photoUrl?: string }) =>
    request<{ state: SalistaState }>(
      `/api/memories/${encodeURIComponent(memoryId)}`,
      { method: 'PATCH', body: JSON.stringify(changes) },
    ),

  removeMemory: (memoryId: string) =>
    request<{ state: SalistaState }>(
      `/api/memories/${encodeURIComponent(memoryId)}`,
      { method: 'DELETE' },
    ),

  addToWatchlist: (payload: {
    mediaId?: string;
    seriesId?: string;
    title: string;
    mediaType: MediaType;
    runtimeOrEps: string;
    genre: string;
    posterUrl?: string;
  }) =>
    request<{ state: SalistaState }>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeFromWatchlist: (id: string) =>
    request<{ state: SalistaState }>(
      `/api/watchlist/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
};
