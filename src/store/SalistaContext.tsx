import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { EMPTY_SALISTA_STATE } from '../data/seedData';
import { salistaApi } from '../lib/api';
import type {
  MediaType,
  MovieItem,
  SalistaState,
  SeriesItem,
  WatcherType,
  WatchMemory,
  WatchlistEntry,
} from '../types/media';

const STORAGE_KEY = 'salista_app_state_v2';

export interface AddScreeningPayload {
  mediaId?: string;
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
  isGuest: boolean;
  guestGateFeature: string | null;
  openGuestGate: (feature: string) => void;
  closeGuestGate: () => void;
  requireAccount: (feature: string) => boolean;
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
  updateProfile: (patch: {
    name?: string;
    handle?: string;
    bio?: string;
    avatarUrl?: string;
    watcherType?: WatcherType;
    autoHideFiller?: boolean;
    saveWatchLocation?: boolean;
  }) => Promise<void>;
  addScreening: (payload: AddScreeningPayload) => string;
  updateMovieRating: (movieId: string, rating: number, movieMeta?: Partial<MovieItem>) => void;
  updateWatchPhoto: (mediaId: string, photoUrl: string, movieMeta?: Partial<MovieItem>) => void;
  trackSeries: (series: SeriesItem) => void;
  removeSeries: (seriesId: string) => void;
  removeMovie: (movieId: string) => void;
  removeMemory: (memoryId: string) => void;
  toggleEpisodeWatched: (seriesId: string, episodeId: string, fallbackSeries?: SeriesItem) => void;
  toggleSeriesStatus: (seriesId: string) => void;
  addToWatchlist: (payload: {
    mediaId?: string;
    seriesId?: string;
    title: string;
    mediaType: MediaType;
    runtimeOrEps: string;
    genre: string;
    posterUrl?: string;
  }) => void;
  removeFromWatchlist: (id: string) => void;
}

const SalistaContext = createContext<SalistaContextValue | null>(null);

function loadLocalState(): SalistaState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SALISTA_STATE;
    const parsed = JSON.parse(raw) as Partial<SalistaState>;
    return {
      user: { ...EMPTY_SALISTA_STATE.user, ...(parsed.user ?? {}) },
      movies: Array.isArray(parsed.movies) ? parsed.movies : [],
      series: Array.isArray(parsed.series) ? parsed.series : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
    };
  } catch {
    return EMPTY_SALISTA_STATE;
  }
}

export function SalistaProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SalistaState>(loadLocalState);
  const [backendMode, setBackendMode] = useState<'cloudflare' | 'local'>('local');
  const [guestGateFeature, setGuestGateFeature] = useState<string | null>(null);

  const isGuest = state.user.isGuest || !state.user.isAuthenticated;

  const openGuestGate = (feature: string) => {
    setGuestGateFeature(feature);
  };

  const closeGuestGate = () => {
    setGuestGateFeature(null);
  };

  const requireAccount = (feature: string): boolean => {
    if (isGuest) {
      setGuestGateFeature(feature);
      return false;
    }
    return true;
  };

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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const stats = useMemo(() => {
    const watchedMovies = state.movies.filter((m) => m.status === 'watched');
    const watchedMoviesCount = watchedMovies.length;
    const photosCount = state.memories.filter((m) => Boolean(m.photoUrl)).length;
    const photoRatioPercent =
      watchedMoviesCount > 0
        ? Math.min(100, Math.round((photosCount / watchedMoviesCount) * 100))
        : 0;

    const ratedScores = [
      ...watchedMovies
        .map((m) => m.userRating)
        .filter((n): n is number => typeof n === 'number' && n > 0),
    ];
    const avgScore =
      ratedScores.length > 0
        ? (
            ratedScores.reduce((acc, n) => acc + n, 0) / ratedScores.length
          ).toFixed(1)
        : '—';

    const plotEpisodesWatched = state.series.reduce(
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
      seriesCount: state.series.length,
      plotEpisodesWatched,
      watchlistBadgeCount: state.watchlist.length,
    };
  }, [state]);

  const signInDemo = async (): Promise<AuthActionResult> => {
    const res = await salistaApi.demoSignIn();
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState({
        ...res.data.state,
        user: { ...res.data.state.user, isAuthenticated: true, isGuest: true },
      });
      return { ok: true };
    }
    setState({
      ...EMPTY_SALISTA_STATE,
      user: {
        ...EMPTY_SALISTA_STATE.user,
        name: 'Guest',
        handle: 'guest',
        isAuthenticated: true,
        isGuest: true,
      },
    });
    return { ok: true };
  };

  const signIn = async (
    email: string,
    password = '',
  ): Promise<AuthActionResult> => {
    const res = await salistaApi.signIn(email, password);
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState({
        ...res.data.state,
        user: { ...res.data.state.user, isAuthenticated: true, isGuest: false },
      });
      return { ok: true };
    }
    if (!res.networkError) {
      return { ok: false, error: res.error || 'Invalid email or password.' };
    }
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        email: email.trim(),
        isAuthenticated: true,
        isGuest: false,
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
      setState({
        ...res.data.state,
        user: { ...res.data.state.user, isAuthenticated: true, isGuest: false },
      });
      return { ok: true };
    }
    if (!res.networkError) {
      return { ok: false, error: res.error || 'Could not create account.' };
    }
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        name: name.trim() || 'Cinema Fan',
        email: email.trim(),
        isAuthenticated: true,
        isGuest: false,
      },
    }));
    return { ok: true };
  };

  const signOut = async () => {
    setState({
      ...EMPTY_SALISTA_STATE,
      user: { ...EMPTY_SALISTA_STATE.user, isAuthenticated: false, isGuest: false },
    });
    await salistaApi.signOut();
  };

  const updateProfile = async (patch: {
    name?: string;
    handle?: string;
    bio?: string;
    avatarUrl?: string;
    watcherType?: WatcherType;
    autoHideFiller?: boolean;
    saveWatchLocation?: boolean;
  }) => {
    if (!requireAccount('customize your Watcher Profile and preferences')) return;
    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        ...(patch.name !== undefined ? { name: patch.name.trim() || prev.user.name } : {}),
        ...(patch.handle !== undefined
          ? {
              handle: patch.handle
                .trim()
                .replace(/^@+/, '')
                .replace(/[^a-zA-Z0-9._-]/g, '')
                .toLowerCase(),
            }
          : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio.trim() } : {}),
        ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
        ...(patch.watcherType !== undefined ? { watcherType: patch.watcherType } : {}),
        ...(patch.autoHideFiller !== undefined
          ? { autoHideFiller: patch.autoHideFiller }
          : {}),
        ...(patch.saveWatchLocation !== undefined
          ? { saveWatchLocation: patch.saveWatchLocation }
          : {}),
      },
    }));

    const res = await salistaApi.updateProfile(patch);
    if (res.ok && res.data?.state) {
      setBackendMode('cloudflare');
      setState(res.data.state);
    }
  };

  const addScreening = (payload: AddScreeningPayload): string => {
    if (!requireAccount('log movies and save watch-time photos')) return '';
    const nowDate = new Date();
    const defaultShort = nowDate.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
    });
    const defaultMonth = nowDate.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });

    const slug =
      payload.mediaId ||
      payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      `movie-${Date.now()}`;

    const shortDateMatch = payload.watchedAtLabel.split('•')[0]?.trim() || defaultShort;
    const shortLocation = payload.location.split('•')[0]?.trim() || 'Cinema';
    const existing = state.movies.find(
      (m) =>
        m.id === slug ||
        m.title.toLowerCase() === payload.title.trim().toLowerCase(),
    );
    const targetMediaId = existing ? existing.id : slug;

    setState((prev) => {
      const existingMovie = prev.movies.find(
        (m) =>
          m.id === slug ||
          m.title.toLowerCase() === payload.title.trim().toLowerCase(),
      );
      const mediaId = existingMovie ? existingMovie.id : slug;
      const poster = payload.posterUrl || payload.photoUrl || '';
      const backdrop = payload.backdropUrl || poster;

      const updatedMovies: MovieItem[] = existingMovie
        ? prev.movies.map((m) =>
            m.id === existingMovie.id
              ? {
                  ...m,
                  mediaType: payload.mediaType || m.mediaType,
                  userRating: payload.rating,
                  status: 'watched',
                  watchedDateShort: shortDateMatch,
                  releaseDate: payload.releaseYear || m.releaseDate,
                  releaseYear: payload.releaseYear || m.releaseYear,
                  runtime: payload.runtime || m.runtime,
                  genres: payload.genres.length > 0 ? payload.genres : m.genres,
                  overallRating: payload.overallRating ?? m.overallRating,
                  synopsis: payload.synopsis || m.synopsis,
                  posterUrl: poster || m.posterUrl,
                  backdropUrl: backdrop || m.backdropUrl,
                }
              : m,
          )
        : [
            {
              id: mediaId,
              title: payload.title.trim(),
              mediaType: payload.mediaType,
              releaseDate: payload.releaseYear || String(nowDate.getFullYear()),
              releaseYear: payload.releaseYear || String(nowDate.getFullYear()),
              runtime: payload.runtime || '2h 00m',
              genres: payload.genres.length > 0 ? payload.genres : ['Film'],
              certification: 'PG-13',
              overallRating:
                payload.overallRating ?? Number((payload.rating * 2).toFixed(1)),
              votesLabel: 'Logged in Salista',
              userRating: payload.rating,
              status: 'watched',
              watchedDateShort: shortDateMatch,
              posterUrl: poster,
              backdropUrl: backdrop,
              synopsis:
                payload.synopsis ||
                payload.note.trim() ||
                'Saved to your Salista cinema diary.',
              cast: [],
            },
            ...prev.movies,
          ];

      const newMemory: WatchMemory = {
        id: `mem-${Date.now()}`,
        mediaId,
        title: payload.title.trim(),
        mediaType: payload.mediaType,
        watchedAtLabel: payload.watchedAtLabel.trim() || `${defaultShort}, ${nowDate.getFullYear()}`,
        shortDate: shortDateMatch,
        monthKey: defaultMonth,
        location: payload.location.trim() || 'Cinema',
        shortLocation,
        rating: payload.rating,
        photoUrl: payload.photoUrl || poster,
        note: payload.note.trim() || 'Logged in Salista.',
        createdAt: Date.now(),
      };

      const remainingWatchlist = prev.watchlist.filter(
        (w) =>
          w.mediaId !== mediaId &&
          w.title.toLowerCase() !== payload.title.trim().toLowerCase(),
      );

      return {
        ...prev,
        movies: updatedMovies,
        memories: [newMemory, ...prev.memories],
        watchlist: remainingWatchlist,
      };
    });

    void salistaApi.addScreening(payload).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });

    return targetMediaId;
  };

  const updateMovieRating = (
    movieId: string,
    rating: number,
    movieMeta?: Partial<MovieItem>,
  ) => {
    if (!requireAccount('rate movies and build your score history')) return;
    setState((prev) => {
      const exists = prev.movies.some((m) => m.id === movieId);
      const movies = exists
        ? prev.movies.map((m) =>
            m.id === movieId ? { ...m, userRating: rating, status: 'watched' as const } : m,
          )
        : movieMeta?.title
          ? [
              {
                id: movieId,
                title: movieMeta.title,
                mediaType: movieMeta.mediaType || 'movie',
                releaseDate: movieMeta.releaseDate || '',
                releaseYear: movieMeta.releaseYear || '',
                runtime: movieMeta.runtime || '2h 00m',
                genres: movieMeta.genres || ['Film'],
                certification: movieMeta.certification || 'PG-13',
                overallRating: movieMeta.overallRating ?? 8.0,
                votesLabel: movieMeta.votesLabel || 'Catalog',
                userRating: rating,
                status: 'watched' as const,
                watchedDateShort: new Date().toLocaleDateString('en-US', {
                  month: 'short',
                  day: '2-digit',
                }),
                posterUrl: movieMeta.posterUrl || '',
                backdropUrl: movieMeta.backdropUrl || movieMeta.posterUrl || '',
                synopsis: movieMeta.synopsis || '',
                cast: movieMeta.cast || [],
              },
              ...prev.movies,
            ]
          : prev.movies;

      return {
        ...prev,
        movies,
        memories: prev.memories.map((mem) =>
          mem.mediaId === movieId ? { ...mem, rating } : mem,
        ),
      };
    });

    void salistaApi.updateMovieRating(movieId, rating, movieMeta).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const updateWatchPhoto = (
    mediaId: string,
    photoUrl: string,
    movieMeta?: Partial<MovieItem>,
  ) => {
    if (!requireAccount('upload watch-time photos')) return;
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
      const nowDate = new Date();
      const shortDate = nowDate.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
      });
      const monthKey = nowDate.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });

      const newMemory: WatchMemory = {
        id: `mem-${Date.now()}`,
        mediaId,
        title: movie?.title || movieMeta?.title || 'Screening',
        mediaType: movie?.mediaType || movieMeta?.mediaType || 'movie',
        watchedAtLabel: `${shortDate}, ${nowDate.getFullYear()}`,
        shortDate,
        monthKey,
        location: 'Watch Photo',
        shortLocation: 'Watch Photo',
        rating: movie?.userRating ?? movieMeta?.userRating ?? 5.0,
        photoUrl,
        note: 'Captured watch-time photo.',
        createdAt: Date.now(),
      };
      return {
        ...prev,
        memories: [newMemory, ...prev.memories],
      };
    });

    void salistaApi.updateWatchPhoto(mediaId, photoUrl, movieMeta).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const trackSeries = (series: SeriesItem) => {
    if (!requireAccount('track TV shows and anime progress')) return;
    setState((prev) => {
      const exists = prev.series.some((s) => s.id === series.id);
      if (exists) {
        return {
          ...prev,
          series: prev.series.map((s) => {
            if (s.id !== series.id) return s;
            const existingMap = new Map(s.episodes.map((e) => [e.id, e]));
            for (const ep of series.episodes) {
              if (!existingMap.has(ep.id)) existingMap.set(ep.id, ep);
            }
            return {
              ...s,
              episodes: Array.from(existingMap.values()).sort(
                (a, b) => a.episodeNumber - b.episodeNumber,
              ),
              updatedAt: Date.now(),
            };
          }),
        };
      }
      return {
        ...prev,
        series: [{ ...series, updatedAt: Date.now() }, ...prev.series],
      };
    });

    void salistaApi.trackSeries(series).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const toggleEpisodeWatched = (
    seriesId: string,
    episodeId: string,
    fallbackSeries?: SeriesItem,
  ) => {
    if (!requireAccount('check off watched episodes')) return;
    setState((prev) => {
      let baseSeries = prev.series;
      const exists = baseSeries.some((s) => s.id === seriesId);
      if (!exists && fallbackSeries) {
        baseSeries = [{ ...fallbackSeries, updatedAt: Date.now() }, ...baseSeries];
      }

      return {
        ...prev,
        series: baseSeries.map((s) => {
          if (s.id !== seriesId) return s;
          let episodes = s.episodes;
          if (!episodes.some((e) => e.id === episodeId) && fallbackSeries) {
            const target = fallbackSeries.episodes.find((e) => e.id === episodeId);
            if (target) {
              episodes = [...episodes, target].sort(
                (a, b) => a.episodeNumber - b.episodeNumber,
              );
            }
          }
          let delta = 0;
          const updatedEpisodes = episodes.map((ep) => {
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
            episodes: updatedEpisodes,
            watchedEpisodes: nextWatched,
            updatedAt: Date.now(),
          };
        }),
      };
    });

    void salistaApi
      .toggleEpisodeWatched(seriesId, episodeId, fallbackSeries)
      .then((res) => {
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
              : Math.max(0, s.watchedEpisodes - 1),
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

  const removeSeries = (seriesId: string) => {
    setState((prev) => ({
      ...prev,
      series: prev.series.filter((s) => s.id !== seriesId),
    }));

    void salistaApi.removeSeries(seriesId).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const removeMovie = (movieId: string) => {
    setState((prev) => ({
      ...prev,
      movies: prev.movies.filter((m) => m.id !== movieId),
      memories: prev.memories.filter((mem) => mem.mediaId !== movieId),
    }));

    void salistaApi.removeMovie(movieId).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const removeMemory = (memoryId: string) => {
    setState((prev) => ({
      ...prev,
      memories: prev.memories.filter((mem) => mem.id !== memoryId),
    }));

    void salistaApi.removeMemory(memoryId).then((res) => {
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
      }
    });
  };

  const addToWatchlist = (payload: {
    mediaId?: string;
    seriesId?: string;
    title: string;
    mediaType: MediaType;
    runtimeOrEps: string;
    genre: string;
    posterUrl?: string;
  }) => {
    if (!requireAccount('save movies and shows to your watchlist')) return;
    const newEntry: WatchlistEntry = {
      id: `wl-${Date.now()}`,
      mediaId: payload.mediaId,
      seriesId: payload.seriesId,
      title: payload.title.trim(),
      mediaType: payload.mediaType,
      badgeLabel:
        payload.mediaType === 'anime'
          ? 'Anime • Plot Guide'
          : payload.mediaType === 'series'
            ? 'TV Show • Saved'
            : 'Movie • Saved',
      metaPrimary:
        payload.runtimeOrEps.trim() ||
        (payload.mediaType === 'movie' ? 'Movie' : 'Series'),
      metaSecondary: payload.genre.trim() || 'Saved',
      actionType: payload.mediaType === 'movie' ? 'log' : 'start',
      posterUrl: payload.posterUrl || '',
    };
    setState((prev) => ({
      ...prev,
      watchlist: [newEntry, ...prev.watchlist],
    }));

    void salistaApi.addToWatchlist(payload).then((res) => {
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

  return (
    <SalistaContext.Provider
      value={{
        state,
        backendMode,
        isGuest,
        guestGateFeature,
        openGuestGate,
        closeGuestGate,
        requireAccount,
        stats,
        signInDemo,
        signIn,
        signUp,
        signOut,
        updateProfile,
        addScreening,
        updateMovieRating,
        updateWatchPhoto,
        trackSeries,
        removeSeries,
        removeMovie,
        removeMemory,
        toggleEpisodeWatched,
        toggleSeriesStatus,
        addToWatchlist,
        removeFromWatchlist,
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
