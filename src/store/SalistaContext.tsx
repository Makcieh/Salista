import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ARTWORK, INITIAL_SEED_STATE } from '../data/seedData';
import { salistaApi } from '../lib/api';
import type {
  MediaType,
  MovieItem,
  SalistaState,
  WatchMemory,
  WatchlistEntry,
} from '../types/media';

const STORAGE_KEY = 'salista_app_state_v1';

export interface AddScreeningPayload {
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
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface SalistaContextValue {
  state: SalistaState;
  backendMode: 'cloudflare' | 'local';
  stats: {
    watchedMoviesCount: number;
    photosCount: number;
    photoRatioPercent: number;
    avgScore: string;
    seriesCount: number;
    plotEpisodesWatched: number;
    watchlistBadgeCount: number;
  };
  signInDemo: () => Promise<AuthActionResult>;
  signIn: (email: string, password?: string) => Promise<AuthActionResult>;
  signUp: (name: string, email: string, password?: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  addScreening: (payload: AddScreeningPayload) => string;
  updateMovieRating: (movieId: string, rating: number) => void;
  updateWatchPhoto: (mediaId: string, photoUrl: string) => void;
  toggleEpisodeWatched: (seriesId: string, episodeId: string) => void;
  toggleSeriesStatus: (seriesId: string) => void;
  addToWatchlist: (title: string, mediaType: MediaType, runtimeOrEps: string, genre: string) => void;
  removeFromWatchlist: (id: string) => void;
  resetDemoData: () => void;
}

const SalistaContext = createContext<SalistaContextValue | null>(null);

function loadLocalState(): SalistaState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SEED_STATE;
    const parsed = JSON.parse(raw) as Partial<SalistaState>;
    return {
      user: { ...INITIAL_SEED_STATE.user, ...(parsed.user ?? {}) },
      movies: Array.isArray(parsed.movies) ? parsed.movies : INITIAL_SEED_STATE.movies,
      series: Array.isArray(parsed.series) ? parsed.series : INITIAL_SEED_STATE.series,
      memories: Array.isArray(parsed.memories) ? parsed.memories : INITIAL_SEED_STATE.memories,
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : INITIAL_SEED_STATE.watchlist,
    };
  } catch {
    return INITIAL_SEED_STATE;
  }
}

export function SalistaProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SalistaState>(loadLocalState);
  const [backendMode, setBackendMode] = useState<'cloudflare' | 'local'>('local');

  // Hydrate from Cloudflare Workers D1 if available
  useEffect(() => {
    let cancelled = false;
    void salistaApi.bootstrap().then((res) => {
      if (cancelled) return;
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist local cache as fallback / instant cold boot
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const stats = useMemo(() => {
    const watchedMovies = state.movies.filter((m) => m.status === 'watched');
    const watchedMoviesCount = state.user.totalMoviesOffset + watchedMovies.length;
    const photosCount = state.user.totalPhotosOffset + state.memories.length;
    const photoRatioPercent = Math.min(
      100,
      Math.round((photosCount / Math.max(1, watchedMoviesCount)) * 100),
    );

    const ratedScores = [
      ...watchedMovies.map((m) => m.userRating ?? 4.5),
      ...state.memories.map((mem) => mem.rating),
    ];
    const avgNumeric =
      ratedScores.length > 0
        ? ratedScores.reduce((acc, n) => acc + n, 0) / ratedScores.length
        : 4.6;
    const avgScore = avgNumeric.toFixed(1);

    const canonWatchedNow = state.series.reduce(
      (sum, s) =>
        sum +
        s.episodes.filter(
          (ep) =>
            ep.watched &&
            (ep.classification === 'canon' || ep.classification === 'mixed'),
        ).length,
      0,
    );

    return {
      watchedMoviesCount,
      photosCount,
      photoRatioPercent,
      avgScore,
      seriesCount: state.user.totalSeriesOffset + state.series.length,
      plotEpisodesWatched: state.user.totalPlotEpsOffset + canonWatchedNow,
      watchlistBadgeCount: 11 + state.watchlist.length,
    };
  }, [state]);

  const signInDemo = async (): Promise<AuthActionResult> => {
    const res = await salistaApi.demoSignIn();
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState(res.data.state);
      return { ok: true };
    }
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, isAuthenticated: true },
    }));
    return { ok: true };
  };

  const signIn = async (
    email: string,
    password = '',
  ): Promise<AuthActionResult> => {
    const res = await salistaApi.signIn(email, password);
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState(res.data.state);
      return { ok: true };
    }
    if (!res.networkError) {
      return { ok: false, error: res.error || 'Invalid email or password.' };
    }
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        email: email.trim() || prev.user.email,
        isAuthenticated: true,
      },
    }));
    return { ok: true };
  };

  const signUp = async (
    name: string,
    email: string,
    password = '',
  ): Promise<AuthActionResult> => {
    const res = await salistaApi.signUp(name, email, password);
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState(res.data.state);
      return { ok: true };
    }
    if (!res.networkError) {
      return { ok: false, error: res.error || 'Could not create account.' };
    }
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        name: name.trim() || 'Maya Chen',
        email: email.trim() || prev.user.email,
        isAuthenticated: true,
      },
    }));
    return { ok: true };
  };

  const signOut = async () => {
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, isAuthenticated: false },
    }));
    await salistaApi.signOut();
  };

  const addScreening = (payload: AddScreeningPayload): string => {
    const slug =
      payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `movie-${Date.now()}`;

    const shortDateMatch = payload.watchedAtLabel.split('•')[0]?.trim() || 'Dec 16';
    const shortLocation = payload.location.split('•')[0]?.trim() || 'Local Cinema';
    const monthKey = shortDateMatch.startsWith('Nov') ? 'Nov 2026' : 'Dec 2026';

    const existing = state.movies.find(
      (m) => m.title.toLowerCase() === payload.title.trim().toLowerCase(),
    );
    const targetMediaId = existing ? existing.id : slug;

    // Optimistic local update
    setState((prev) => {
      const existingMovie = prev.movies.find(
        (m) => m.title.toLowerCase() === payload.title.trim().toLowerCase(),
      );
      const mediaId = existingMovie ? existingMovie.id : slug;

      const updatedMovies: MovieItem[] = existingMovie
        ? prev.movies.map((m) =>
            m.id === existingMovie.id
              ? {
                  ...m,
                  userRating: payload.rating,
                  status: 'watched',
                  watchedDateShort: shortDateMatch,
                  runtime: payload.runtime || m.runtime,
                  genres: payload.genres.length > 0 ? payload.genres : m.genres,
                }
              : m,
          )
        : [
            {
              id: mediaId,
              title: payload.title.trim(),
              mediaType: payload.mediaType,
              releaseDate: `${shortDateMatch}, ${payload.releaseYear || '2026'}`,
              releaseYear: payload.releaseYear || '2026',
              runtime: payload.runtime || '2h 05min',
              genres: payload.genres.length > 0 ? payload.genres : ['Sci-Fi'],
              certification: 'PG-13',
              overallRating: Number((payload.rating * 1.8).toFixed(1)),
              votesLabel: '12K votes',
              userRating: payload.rating,
              status: 'watched',
              watchedDateShort: shortDateMatch,
              posterUrl: payload.photoUrl || ARTWORK.neonRequiemPoster,
              backdropUrl: payload.photoUrl || ARTWORK.neonRequiemBackdrop,
              synopsis:
                payload.note.trim() ||
                'Logged directly to your Salista cinema diary with a personal watch-night photo.',
              cast: [
                { id: 'nc1', name: 'Julian Vance', role: 'Lead', avatar: ARTWORK.cast1 },
                { id: 'nc2', name: 'Elena Rostova', role: 'Co-Star', avatar: ARTWORK.cast2 },
              ],
            },
            ...prev.movies,
          ];

      const newMemory: WatchMemory = {
        id: `mem-${Date.now()}`,
        mediaId,
        title: payload.title.trim(),
        mediaType: payload.mediaType,
        watchedAtLabel: payload.watchedAtLabel.includes('2026')
          ? payload.watchedAtLabel
          : `${shortDateMatch}, 2026 • ${payload.watchedAtLabel.split('•')[1]?.trim() || '8:30 PM'}`,
        shortDate: shortDateMatch,
        monthKey,
        location: payload.location.trim() || 'Century Cinema',
        shortLocation,
        rating: payload.rating,
        photoUrl: payload.photoUrl || ARTWORK.watchPhotoCinemaNight,
        note: payload.note.trim() || 'Memorable screening saved to Salista.',
        createdAt: Date.now(),
      };

      const remainingWatchlist = prev.watchlist.filter(
        (w) => w.title.toLowerCase() !== payload.title.trim().toLowerCase(),
      );

      return {
        ...prev,
        movies: updatedMovies,
        memories: [newMemory, ...prev.memories],
        watchlist: remainingWatchlist,
      };
    });

    // Background sync to Cloudflare D1 + R2
    void salistaApi.addScreening(payload).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });

    return targetMediaId;
  };

  const updateMovieRating = (movieId: string, rating: number) => {
    setState((prev) => ({
      ...prev,
      movies: prev.movies.map((m) =>
        m.id === movieId ? { ...m, userRating: rating } : m,
      ),
      memories: prev.memories.map((mem) =>
        mem.mediaId === movieId ? { ...mem, rating } : mem,
      ),
    }));

    void salistaApi.updateMovieRating(movieId, rating).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const updateWatchPhoto = (mediaId: string, photoUrl: string) => {
    setState((prev) => {
      const hasMemory = prev.memories.some((m) => m.mediaId === mediaId);
      if (hasMemory) {
        let updatedFirst = false;
        return {
          ...prev,
          memories: prev.memories.map((mem) => {
            if (mem.mediaId === mediaId && !updatedFirst) {
              updatedFirst = true;
              return { ...mem, photoUrl };
            }
            return mem;
          }),
        };
      }

      const movie = prev.movies.find((m) => m.id === mediaId);
      if (!movie) return prev;
      const newMemory: WatchMemory = {
        id: `mem-${Date.now()}`,
        mediaId,
        title: movie.title,
        mediaType: movie.mediaType,
        watchedAtLabel: 'Dec 16, 2026 • 8:00 PM',
        shortDate: 'Dec 16',
        monthKey: 'Dec 2026',
        location: 'Alamo IMAX',
        shortLocation: 'Alamo IMAX',
        rating: movie.userRating ?? 4.5,
        photoUrl,
        note: 'Updated watch-time photo captured right from the screening.',
        createdAt: Date.now(),
      };
      return {
        ...prev,
        memories: [newMemory, ...prev.memories],
      };
    });

    void salistaApi.updateWatchPhoto(mediaId, photoUrl).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const toggleEpisodeWatched = (seriesId: string, episodeId: string) => {
    setState((prev) => ({
      ...prev,
      series: prev.series.map((s) => {
        if (s.id !== seriesId) return s;
        let delta = 0;
        const episodes = s.episodes.map((ep) => {
          if (ep.id !== episodeId) return ep;
          delta = ep.watched ? -1 : 1;
          return { ...ep, watched: !ep.watched };
        });
        const nextWatched = Math.max(
          0,
          Math.min(s.totalEpisodes, s.watchedEpisodes + delta),
        );
        return {
          ...s,
          episodes,
          watchedEpisodes: nextWatched,
          updatedAt: Date.now(),
        };
      }),
    }));

    void salistaApi.toggleEpisodeWatched(seriesId, episodeId).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const toggleSeriesStatus = (seriesId: string) => {
    setState((prev) => ({
      ...prev,
      series: prev.series.map((s) => {
        if (s.id !== seriesId) return s;
        const nextStatus = s.status === 'watching' ? 'watched' : 'watching';
        return {
          ...s,
          status: nextStatus,
          watchedEpisodes:
            nextStatus === 'watched'
              ? s.totalEpisodes
              : Math.max(1, s.watchedEpisodes - 1),
          updatedAt: Date.now(),
        };
      }),
    }));

    void salistaApi.toggleSeriesStatus(seriesId).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const addToWatchlist = (
    title: string,
    mediaType: MediaType,
    runtimeOrEps: string,
    genre: string,
  ) => {
    const newEntry: WatchlistEntry = {
      id: `wl-${Date.now()}`,
      title: title.trim(),
      mediaType,
      badgeLabel:
        mediaType === 'anime'
          ? 'Anime • Plot Guide'
          : mediaType === 'series'
            ? 'TV Show • Saved'
            : 'Movie • Saved',
      metaPrimary:
        runtimeOrEps.trim() || (mediaType === 'movie' ? '2h 00m' : '12 Eps'),
      metaSecondary: genre.trim() || 'Sci-Fi • 8.2',
      actionType: mediaType === 'movie' ? 'log' : 'start',
      posterUrl:
        mediaType === 'anime'
          ? ARTWORK.astralBladePoster
          : mediaType === 'series'
            ? ARTWORK.neonPrecinctPoster
            : ARTWORK.glassMeridianPoster,
    };
    setState((prev) => ({
      ...prev,
      watchlist: [newEntry, ...prev.watchlist],
    }));

    void salistaApi
      .addToWatchlist(title, mediaType, runtimeOrEps, genre)
      .then((res) => {
        if (res.ok && res.data?.state) {
          setBackendMode('cloudflare');
          setState(res.data.state);
        }
      });
  };

  const removeFromWatchlist = (id: string) => {
    setState((prev) => ({
      ...prev,
      watchlist: prev.watchlist.filter((w) => w.id !== id),
    }));

    void salistaApi.removeFromWatchlist(id).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_SEED_STATE);
  };

  return (
    <SalistaContext.Provider
      value={{
        state,
        backendMode,
        stats,
        signInDemo,
        signIn,
        signUp,
        signOut,
        addScreening,
        updateMovieRating,
        updateWatchPhoto,
        toggleEpisodeWatched,
        toggleSeriesStatus,
        addToWatchlist,
        removeFromWatchlist,
        resetDemoData,
      }}
    >
      {children}
    </SalistaContext.Provider>
  );
}

export function useSalista() {
  const ctx = useContext(SalistaContext);
  if (!ctx) throw new Error('useSalista must be used within SalistaProvider');
  return ctx;
}
