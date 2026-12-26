import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { EMPTY_SALISTA_STATE } from '../data/seedData';
import { salistaApi, type ApiResult } from '../lib/api';
import { watchedFilms } from '../utils/diary';
import type { SalistaState } from '../types/media';

type WriteAction<K extends keyof typeof salistaApi> =
  (...args: Parameters<typeof salistaApi[K]>) => Promise<boolean>;

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface SalistaContextValue {
  state: SalistaState;
  backendMode: 'cloudflare' | 'local';
  isGuest: boolean;
  loadingAccount: boolean;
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
  signOut: () => Promise<boolean>;
  addScreening: (payload: Parameters<typeof salistaApi.addScreening>[0]) => Promise<string | undefined>;
  updateProfile: WriteAction<'updateProfile'>;
  updateMovieRating: WriteAction<'updateMovieRating'>;
  updateWatchPhoto: WriteAction<'updateWatchPhoto'>;
  trackSeries: WriteAction<'trackSeries'>;
  removeSeries: WriteAction<'removeSeries'>;
  removeMovie: WriteAction<'removeMovie'>;
  updateMemory: WriteAction<'updateMemory'>;
  removeMemory: WriteAction<'removeMemory'>;
  toggleEpisodeWatched: WriteAction<'toggleEpisodeWatched'>;
  toggleSeriesStatus: WriteAction<'toggleSeriesStatus'>;
  addToWatchlist: WriteAction<'addToWatchlist'>;
  removeFromWatchlist: WriteAction<'removeFromWatchlist'>;
}

const SalistaContext = createContext<SalistaContextValue | null>(null);

const SIGN_OUT_PENDING = 'salista_signout_pending';
const SIGN_OUT_ERROR = 'Sign-out was not confirmed. Reconnect and retry before leaving this device.';

function markSignOut(pending: boolean) {
  try {
    if (pending) {
      localStorage.setItem(SIGN_OUT_PENDING, '1');
      localStorage.removeItem('salista_app_state_v2');
    } else {
      localStorage.removeItem(SIGN_OUT_PENDING);
    }
  } catch {
    // Storage is optional. Server-side revocation must still run.
  }
}

export function SalistaProvider({ children }: { children: ReactNode }) {
  // A cached diary cannot establish a session. Only render state confirmed by the Worker.
  const [state, setState] = useState(EMPTY_SALISTA_STATE);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [error, setError] = useState('');
  const [retrySignOut, setRetrySignOut] = useState(false);
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const session = useRef(0);
  const writes = useRef(Promise.resolve());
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

  function clearSession() {
    session.current++;
    writes.current = Promise.resolve();
    setState(EMPTY_SALISTA_STATE);
    setLoadingAccount(false);
    setError('');
    setOffline(false);
    setRetrySignOut(false);
    setBackendMode('local');
    closeGuestGate();
  }

  useEffect(() => {
    const current = ++session.current;
    try {
      if (localStorage.getItem(SIGN_OUT_PENDING)) {
        setLoadingAccount(false);
        setError(SIGN_OUT_ERROR);
        setRetrySignOut(true);
        return;
      }
    } catch {
      // No stored sign-out marker is available.
    }
    void salistaApi.bootstrap().then((res) => {
      if (current !== session.current) return;
      setLoadingAccount(false);
      if (res.ok && res.data?.state) {
        setBackendMode('cloudflare');
        setState(res.data.state);
        setOffline(false);
      } else {
        setOffline(true);
      }
    });
    return () => { session.current++; };
  }, [attempt]);

  const stats = useMemo(() => {
    const watchedMovies = watchedFilms(state);
    const watchedMoviesCount = watchedMovies.length;
    const photosCount = state.memories.filter((m) => Boolean(m.photoUrl)).length;
    const photoRatioPercent =
      watchedMoviesCount > 0
        ? Math.min(100, Math.round((photosCount / watchedMoviesCount) * 100))
        : 0;

    // Average integer tenths so a midpoint such as 4.35 rounds to 4.4.
    const ratedScores = watchedMovies
      .map((movie) => movie.userRating)
      .filter((rating): rating is number => typeof rating === 'number' && rating > 0);
    const totalTenths = ratedScores.reduce((sum, rating) => sum + Math.round(rating * 10), 0);
    const avgScore = ratedScores.length
      ? (Math.round(totalTenths / ratedScores.length) / 10).toFixed(1)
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

  async function authenticate(
    request: () => Promise<ApiResult<{ state: SalistaState }>>,
    guest = false,
  ): Promise<AuthActionResult> {
    clearSession();
    const current = session.current;
    const res = await request();
    if (current !== session.current) return { ok: false };
    const next = res.data?.state;
    if (res.ok && next?.user.isAuthenticated && next.user.isGuest === guest) {
      markSignOut(false);
      setBackendMode('cloudflare');
      setState(next);
      return { ok: true };
    }
    if (guest) {
      setState({
        ...EMPTY_SALISTA_STATE,
        user: { ...EMPTY_SALISTA_STATE.user, name: 'Guest', handle: 'guest', isGuest: true },
      });
      return { ok: true };
    }
    return {
      ok: false,
      error: res.networkError ? 'Unable to connect. Check your connection and try again.'
        : res.error || 'Could not confirm your session. Try again.',
    };
  }

  const signInDemo = () => authenticate(salistaApi.demoSignIn, true);
  const signIn = (email: string, password = '') =>
    authenticate(() => salistaApi.signIn(email, password));
  const signUp = (name: string, email: string, password = '') =>
    authenticate(() => salistaApi.signUp(name, email, password));

  const signOut = async () => {
    clearSession();
    const current = session.current;
    markSignOut(true);
    const res = await salistaApi.signOut();
    if (session.current !== current) return false;
    if (!res.ok) {
      setError(SIGN_OUT_ERROR);
      setRetrySignOut(true);
      return false;
    }
    markSignOut(false);
    setRetrySignOut(false);
    return true;
  };

  const renderedSession = session.current;
  // Each write returns a full snapshot. Serialize sends so a slow reply cannot
  // replace the result of a newer action or populate a different session.
  function mutate<T extends { state: SalistaState }>(
    send: () => Promise<ApiResult<T>>,
  ): Promise<T | undefined> {
    if (renderedSession !== session.current || !requireAccount('save changes')) return Promise.resolve(undefined);
    const current = session.current;
    const result = writes.current.then(async () => {
      if (session.current !== current) return;
      const res = await send();
      if (session.current !== current) return;
      const next = res.data?.state;
      if (res.status === 401 || res.status === 403 ||
          (next && (!next.user.isAuthenticated || next.user.isGuest || next.user.email !== state.user.email))) {
        clearSession();
        setError('Your session changed. Sign in again to save changes.');
        return;
      }
      if (!res.ok || !next) {
        setError(res.networkError ? 'Could not confirm the change. Check your connection and try again.'
          : res.error || 'Could not save changes. Try again.');
        return;
      }
      setState(next);
      setError('');
      return res.data;
    });
    writes.current = result.then(() => undefined);
    return result;
  }

  function writeAction<Args extends unknown[]>(
    send: (...args: Args) => Promise<ApiResult<{ state: SalistaState }>>,
  ) {
    return async (...args: Args) => Boolean(await mutate(() => send(...args)));
  }

  const addScreening: SalistaContextValue['addScreening'] = async payload =>
    (await mutate(() => salistaApi.addScreening(payload)))?.mediaId;

  return (
    <SalistaContext.Provider
      value={{
        state,
        backendMode,
        isGuest,
        loadingAccount,
        guestGateFeature,
        openGuestGate,
        closeGuestGate,
        requireAccount,
        stats,
        signInDemo,
        signIn,
        signUp,
        signOut,
        updateProfile: writeAction(salistaApi.updateProfile),
        addScreening,
        updateMovieRating: writeAction(salistaApi.updateMovieRating),
        updateWatchPhoto: writeAction(salistaApi.updateWatchPhoto),
        trackSeries: writeAction(salistaApi.trackSeries),
        removeSeries: writeAction(salistaApi.removeSeries),
        removeMovie: writeAction(salistaApi.removeMovie),
        updateMemory: writeAction(salistaApi.updateMemory),
        removeMemory: writeAction(salistaApi.removeMemory),
        toggleEpisodeWatched: writeAction(salistaApi.toggleEpisodeWatched),
        toggleSeriesStatus: writeAction(salistaApi.toggleSeriesStatus),
        addToWatchlist: writeAction(salistaApi.addToWatchlist),
        removeFromWatchlist: writeAction(salistaApi.removeFromWatchlist),
      }}
    >
      {(error || offline) && (
        <div role="alert" className="fixed inset-x-3 top-3 z-[100] mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[#FFB4AB]/40 bg-[#291D22] p-3 text-sm text-[#FFB4AB] shadow-lg">
          {error || 'Could not load your account. You can still browse as a guest.'}
          {retrySignOut ? (
            <button type="button" onClick={() => void signOut()}>Retry sign-out</button>
          ) : offline ? (
            <button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button>
          ) : (
            <button type="button" onClick={() => setError('')}>Dismiss</button>
          )}
        </div>
      )}
      {children}
    </SalistaContext.Provider>
  );
}

export function useSalista() {
  const ctx = useContext(SalistaContext);
  if (!ctx) throw new Error('useSalista must be used within SalistaProvider');
  return ctx;
}
