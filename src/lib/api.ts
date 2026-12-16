import type { MediaType, SalistaState } from '../types/media';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  networkError?: boolean;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  const url = `${API_BASE}${path}`;
  try {
    const res = await fetch(url, {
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

export const salistaApi = {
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

  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  addScreening: (payload: {
    title: string;
    mediaType: MediaType;
    releaseYear: string;
    runtime: string;
    genres: string[];
    rating: number;
    photoUrl: string;
    watchedAtLabel: string;
    location: string;
    note: string;
  }) =>
    request<{ mediaId: string; state: SalistaState }>('/api/screenings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMovieRating: (movieId: string, rating: number) =>
    request<{ state: SalistaState }>(
      `/api/movies/${encodeURIComponent(movieId)}/rating`,
      {
        method: 'PATCH',
        body: JSON.stringify({ rating }),
      },
    ),

  updateWatchPhoto: (movieId: string, photoUrl: string) =>
    request<{ photoUrl: string; state: SalistaState }>(
      `/api/movies/${encodeURIComponent(movieId)}/photo`,
      {
        method: 'PATCH',
        body: JSON.stringify({ photoUrl }),
      },
    ),

  toggleEpisodeWatched: (seriesId: string, episodeId: string) =>
    request<{ state: SalistaState }>(
      `/api/series/${encodeURIComponent(seriesId)}/episodes/${encodeURIComponent(episodeId)}/toggle`,
      { method: 'PATCH' },
    ),

  toggleSeriesStatus: (seriesId: string) =>
    request<{ state: SalistaState }>(
      `/api/series/${encodeURIComponent(seriesId)}/status`,
      { method: 'PATCH' },
    ),

  addToWatchlist: (
    title: string,
    mediaType: MediaType,
    runtimeOrEps: string,
    genre: string,
  ) =>
    request<{ state: SalistaState }>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify({ title, mediaType, runtimeOrEps, genre }),
    }),

  removeFromWatchlist: (id: string) =>
    request<{ state: SalistaState }>(
      `/api/watchlist/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
};
