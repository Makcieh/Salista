import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type {
  CastMember,
  EpisodeClassification,
  MediaType,
  MovieItem,
  SalistaState,
  SeriesItem,
  WatcherType,
  WatchMemory,
  WatchlistEntry,
} from '../src/types/media';
import {
  applyAiOverlayToSeries,
  classifySeriesEpisodesWithAi,
  enrichMovieMetadataWithAi,
  getCachedAiVerdicts,
} from './aiClassifier';
import {
  getAniListAnimeGuide,
  getImdbMovieDetail,
  getKitsuAnimeGuide,
  getTmdbMovieDetail,
  getTrendingCatalog,
  getTvMazeGuide,
  getVibeSuggestions,
  searchCatalog,
} from './catalog';
import { createSessionToken, hashPassword, verifyPassword } from './crypto';
import { maybeStorePhotoInR2, storeRawFileInR2 } from './photos';
import type { Env, SessionUserRow } from './types';

const SESSION_COOKIE = 'salista_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const GUEST_EMAIL = 'guest@salista.app';

const app = new Hono<{ Bindings: Env }>();

// Allow Capacitor Android/iOS mobile app origins to call Cloudflare Workers API with session cookies
app.use(
  '/api/*',
  cors({
    origin: (origin) => {
      if (
        origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        origin === 'capacitor://localhost' ||
        origin.startsWith('http://127.0.0.1:') ||
        origin.startsWith('http://localhost:')
      ) {
        return origin;
      }
      return '';
    },
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
    credentials: true,
  }),
);

function setSessionCookie(c: Context<{ Bindings: Env }>, token: string) {
  const isSecure = new URL(c.req.url).protocol === 'https:';
  const origin = c.req.header('origin') || '';
  const isCrossOriginApp =
    origin === 'https://localhost' || origin === 'capacitor://localhost';
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isCrossOriginApp && isSecure ? 'None' : 'Lax',
    secure: isSecure,
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

async function createSession(
  c: Context<{ Bindings: Env }>,
  userId: string,
): Promise<void> {
  const token = createSessionToken();
  const now = Date.now();
  await c.env.DB.prepare(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(token, userId, now + SESSION_TTL_MS, now)
    .run();
  setSessionCookie(c, token);
}

const USER_SELECT_COLS = `id, name, handle, bio, email, avatar_url, watcher_type, auto_hide_filler, save_watch_location, created_at, total_movies_offset, total_photos_offset, total_series_offset, total_plot_eps_offset`;

async function ensureGuestUser(db: D1Database): Promise<SessionUserRow> {
  const existing = await db
    .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE email = ?`)
    .bind(GUEST_EMAIL)
    .first<SessionUserRow>();

  if (existing) return existing;

  const userId = 'user-guest-clean';
  const passwordHash = await hashPassword(createSessionToken());
  await db
    .prepare(
      `INSERT OR IGNORE INTO users (
        id, name, handle, bio, email, password_hash, avatar_url,
        watcher_type, auto_hide_filler, save_watch_location,
        total_movies_offset, total_photos_offset, total_series_offset, total_plot_eps_offset, created_at
      ) VALUES (?, ?, ?, '', ?, ?, '', 'plot', 0, 1, 0, 0, 0, 0, ?)`,
    )
    .bind(userId, 'Cinema Fan', 'cinemafan', GUEST_EMAIL, passwordHash, Date.now())
    .run();

  const created = await db
    .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .bind(userId)
    .first<SessionUserRow>();

  if (!created) throw new Error('Failed to initialize guest account in D1');
  return created;
}

async function getAuthenticatedUser(
  c: Context<{ Bindings: Env }>,
): Promise<SessionUserRow | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.handle, u.bio, u.email, u.avatar_url,
            u.watcher_type, u.auto_hide_filler, u.save_watch_location, u.created_at,
            u.total_movies_offset, u.total_photos_offset, u.total_series_offset, u.total_plot_eps_offset
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
  )
    .bind(token, Date.now())
    .first<SessionUserRow>();

  return row ?? null;
}

async function requireRegisteredUser(
  c: Context<{ Bindings: Env }>,
): Promise<SessionUserRow | null> {
  const authed = await getAuthenticatedUser(c);
  if (!authed || authed.email === GUEST_EMAIL) {
    return null;
  }
  return authed;
}

function guestForbiddenResponse(c: Context<{ Bindings: Env }>, feature = 'use this feature') {
  return c.json(
    {
      error: `Create a free Salista account to ${feature}.`,
      requiresAuth: true,
    },
    403,
  );
}

async function loadUserState(
  db: D1Database,
  user: SessionUserRow,
  isAuthenticated: boolean,
): Promise<SalistaState> {
  const [moviesRes, seriesRes, episodesRes, memoriesRes, watchlistRes] =
    await Promise.all([
      db
        .prepare('SELECT * FROM movies WHERE user_id = ? ORDER BY created_at DESC')
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare('SELECT * FROM series WHERE user_id = ? ORDER BY updated_at DESC')
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT * FROM episodes WHERE user_id = ? ORDER BY episode_number ASC',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT * FROM watch_memories WHERE user_id = ? ORDER BY created_at DESC',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT * FROM watchlist WHERE user_id = ? ORDER BY created_at DESC',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
    ]);

  const movies: MovieItem[] = (moviesRes.results ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mediaType: (r.media_type as MediaType) || 'movie',
    releaseDate: String(r.release_date),
    releaseYear: String(r.release_year),
    runtime: String(r.runtime),
    genres: JSON.parse(String(r.genres_json || '[]')) as string[],
    certification: String(r.certification),
    overallRating: Number(r.overall_rating),
    votesLabel: String(r.votes_label),
    userRating: r.user_rating !== null ? Number(r.user_rating) : undefined,
    status: (r.status as MovieItem['status']) || 'watched',
    watchedDateShort: r.watched_date_short
      ? String(r.watched_date_short)
      : undefined,
    posterUrl: String(r.poster_url),
    backdropUrl: String(r.backdrop_url),
    synopsis: String(r.synopsis),
    cast: JSON.parse(String(r.cast_json || '[]')) as CastMember[],
  }));

  const episodesBySeries = new Map<string, SeriesItem['episodes']>();
  for (const r of episodesRes.results ?? []) {
    const sid = String(r.series_id);
    const list = episodesBySeries.get(sid) ?? [];
    list.push({
      id: String(r.id),
      code: String(r.code),
      episodeNumber: Number(r.episode_number),
      title: String(r.title),
      classification: r.classification as EpisodeClassification,
      runtime: String(r.runtime),
      skipRecommended: Number(r.skip_recommended) === 1,
      notes: String(r.notes),
      watched: Number(r.watched) === 1,
    });
    episodesBySeries.set(sid, list);
  }

  const series: SeriesItem[] = (seriesRes.results ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mediaType: (r.media_type as 'anime' | 'series') || 'anime',
    formatLabel: String(r.format_label),
    seasonLabel: String(r.season_label),
    seasonFullLabel: String(r.season_full_label),
    rating: Number(r.rating),
    overallRating: Number(r.overall_rating),
    status: (r.status as 'watching' | 'watched') || 'watching',
    totalEpisodes: Number(r.total_episodes),
    watchedEpisodes: Number(r.watched_episodes),
    posterUrl: String(r.poster_url),
    backdropUrl: String(r.backdrop_url),
    nextCueLabel: String(r.next_cue_label),
    counts: JSON.parse(
      String(r.counts_json || '{"canon":0,"filler":0,"mixed":0,"recap":0}'),
    ) as SeriesItem['counts'],
    updatedAt: Number(r.updated_at),
    episodes: episodesBySeries.get(String(r.id)) ?? [],
  }));

  const memories: WatchMemory[] = (memoriesRes.results ?? []).map((r) => ({
    id: String(r.id),
    mediaId: String(r.media_id),
    title: String(r.title),
    subtitle: r.subtitle ? String(r.subtitle) : undefined,
    mediaType: (r.media_type as MediaType) || 'movie',
    watchedAtLabel: String(r.watched_at_label),
    shortDate: String(r.short_date),
    monthKey: String(r.month_key),
    location: String(r.location),
    shortLocation: String(r.short_location),
    rating: Number(r.rating),
    photoUrl: String(r.photo_url),
    note: String(r.note),
    createdAt: Number(r.created_at),
  }));

  const watchlist: WatchlistEntry[] = (watchlistRes.results ?? []).map((r) => ({
    id: String(r.id),
    mediaId: r.media_id ? String(r.media_id) : undefined,
    seriesId: r.series_id ? String(r.series_id) : undefined,
    title: String(r.title),
    mediaType: (r.media_type as MediaType) || 'movie',
    badgeLabel: String(r.badge_label),
    metaPrimary: String(r.meta_primary),
    metaSecondary: String(r.meta_secondary),
    actionType: (r.action_type as 'log' | 'start') || 'log',
    posterUrl: String(r.poster_url),
  }));

  const defaultHandle = user.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20) || 'watcher';
  const createdYear = user.created_at
    ? String(new Date(user.created_at).getFullYear())
    : String(new Date().getFullYear());
  const rawVibe = (user.watcher_type || 'plot') as WatcherType;
  const watcherType: WatcherType = ['horror', 'chill', 'plot', 'scifi', 'binge'].includes(rawVibe)
    ? rawVibe
    : 'plot';

  const isGuest = user.email === GUEST_EMAIL;

  return {
    user: {
      name: isGuest ? 'Guest' : user.name,
      handle: isGuest ? 'guest' : (user.handle || '').trim() || defaultHandle,
      bio: user.bio || '',
      email: isGuest ? '' : user.email,
      avatarUrl: user.avatar_url,
      memberSince: createdYear,
      watcherType,
      autoHideFiller: Number(user.auto_hide_filler ?? 0) === 1,
      saveWatchLocation: Number(user.save_watch_location ?? 1) === 1,
      isAuthenticated,
      isGuest,
      totalMoviesOffset: 0,
      totalPhotosOffset: 0,
      totalSeriesOffset: 0,
      totalPlotEpsOffset: 0,
    },
    movies,
    series,
    memories,
    watchlist,
  };
}

async function upsertSeriesAndEpisodes(
  db: D1Database,
  userId: string,
  series: SeriesItem,
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO series (
          id, user_id, title, media_type, format_label, season_label, season_full_label,
          rating, overall_rating, status, total_episodes, watched_episodes,
          poster_url, backdrop_url, next_cue_label, counts_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, id) DO UPDATE SET
          title = excluded.title,
          poster_url = excluded.poster_url,
          backdrop_url = excluded.backdrop_url,
          total_episodes = excluded.total_episodes,
          next_cue_label = excluded.next_cue_label,
          counts_json = excluded.counts_json,
          updated_at = excluded.updated_at`,
      )
      .bind(
        series.id,
        userId,
        series.title,
        series.mediaType,
        series.formatLabel,
        series.seasonLabel,
        series.seasonFullLabel,
        series.rating,
        series.overallRating,
        series.status || 'watching',
        series.totalEpisodes,
        series.watchedEpisodes || 0,
        series.posterUrl,
        series.backdropUrl,
        series.nextCueLabel,
        JSON.stringify(series.counts),
        Date.now(),
      ),
  ];

  for (const ep of series.episodes) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO episodes (
            id, series_id, user_id, code, episode_number, title, classification,
            runtime, skip_recommended, notes, watched
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          ep.id,
          series.id,
          userId,
          ep.code,
          ep.episodeNumber,
          ep.title,
          ep.classification,
          ep.runtime,
          ep.skipRecommended ? 1 : 0,
          ep.notes,
          ep.watched ? 1 : 0,
        ),
    );
  }

  await db.batch(statements);
}

/* ============================
   HEALTH & LIVE CATALOG APIS
   ============================ */

app.get('/api/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({
    ok: row?.ok === 1,
    runtime: 'cloudflare-workers',
    database: 'd1',
    storage: c.env.PHOTOS ? 'r2' : 'd1-inline',
    ai: c.env.GEMINI_API_KEY
      ? 'gemini-2.5-flash'
      : c.env.AI
        ? 'cloudflare-workers-ai (llama-3.3-70b)'
        : 'disabled',
    catalog: {
      anime: 'kitsu+animefillerlist+ai',
      tv: 'tvmaze+ai',
      movies: c.env.TMDB_API_KEY ? 'tmdb-v3' : 'imdb',
    },
  });
});

app.get('/api/catalog/search', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const rawType = (c.req.query('type') || 'all').toLowerCase();
  const type =
    rawType === 'movie' || rawType === 'anime' || rawType === 'series'
      ? rawType
      : 'all';

  if (!q) {
    return c.json({ results: [] });
  }

  const results = await searchCatalog(q, type, c.env.TMDB_API_KEY);
  return c.json({ results });
});

app.get('/api/catalog/trending', async (c) => {
  const results = await getTrendingCatalog(c.env.TMDB_API_KEY);
  return c.json({ results });
});

app.get('/api/catalog/suggestions', async (c) => {
  const raw = (c.req.query('vibe') || 'plot').toLowerCase();
  const vibe: WatcherType = ['horror', 'chill', 'plot', 'scifi', 'binge'].includes(raw)
    ? (raw as WatcherType)
    : 'plot';
  const results = await getVibeSuggestions(vibe, c.env.TMDB_API_KEY);
  return c.json({ results, vibe });
});

app.get('/api/catalog/movie/:id', async (c) => {
  const id = c.req.param('id');
  let movie: MovieItem | null = null;

  if (id.startsWith('tmdb-') && c.env.TMDB_API_KEY) {
    movie = await getTmdbMovieDetail(id, c.env.TMDB_API_KEY);
  } else if (id.startsWith('imdb-')) {
    movie = await getImdbMovieDetail(id);
    if (
      movie &&
      (movie.runtime === 'Feature Film' ||
        movie.genres.length === 0 ||
        (movie.genres.length === 1 && movie.genres[0] === 'Movie'))
    ) {
      const enriched = await enrichMovieMetadataWithAi(c.env, movie);
      if (enriched) {
        movie = {
          ...movie,
          runtime: enriched.runtime,
          genres: enriched.genres,
          certification: enriched.certification,
          overallRating: enriched.overallRating,
          synopsis: enriched.synopsis || movie.synopsis,
        };
      }
    }
  }

  if (!movie) {
    return c.json({ error: 'Movie not found in live catalog' }, 404);
  }
  return c.json({ movie });
});

app.get('/api/catalog/series/:id', async (c) => {
  const id = c.req.param('id');
  const seasonOrPage = Math.max(
    1,
    Number(c.req.query('season') || c.req.query('page') || '1') || 1,
  );
  const forceAi = c.req.query('ai') === '1';

  let guide = null;
  if (id.startsWith('kitsu-')) {
    guide = await getKitsuAnimeGuide(id, seasonOrPage);
  } else if (id.startsWith('al-')) {
    guide = await getAniListAnimeGuide(id, seasonOrPage);
  } else if (id.startsWith('tvmaze-')) {
    guide = await getTvMazeGuide(id, seasonOrPage);
  }

  if (!guide) {
    return c.json({ error: 'Series episode guide not found' }, 404);
  }

  // Always check cached AI verdicts first; automatically run AI for TV shows or non-AFL anime!
  const needsAutoAi =
    forceAi || (guide.source !== 'kitsu-afl' && guide.source !== 'anilist-afl');

  if (needsAutoAi) {
    const aiRes = await classifySeriesEpisodesWithAi(c.env, guide.series, forceAi);
    return c.json({
      ...guide,
      series: aiRes.series,
      aiVerified: aiRes.aiVerified,
      aiModel: aiRes.aiModel,
    });
  }

  // Even for AFL shows, overlay any previously AI-verified classifications from D1 cache
  const cached = await getCachedAiVerdicts(c.env.DB, guide.series.id);
  if (cached.size > 0) {
    const firstModel = Array.from(cached.values())[0]?.model ?? null;
    return c.json({
      ...guide,
      series: applyAiOverlayToSeries(guide.series, cached),
      aiVerified: true,
      aiModel: firstModel,
    });
  }

  return c.json({
    ...guide,
    aiVerified: false,
    aiModel: null,
  });
});

app.post('/api/catalog/series/:id/ai-classify', async (c) => {
  const registered = await requireRegisteredUser(c);
  if (!registered) {
    return guestForbiddenResponse(c, 'run on-demand AI episode analysis');
  }
  const id = c.req.param('id');
  const body = await c.req
    .json<{ season?: number; page?: number; force?: boolean }>()
    .catch(() => ({
      season: 1,
      page: 1,
      force: true,
    }));
  const seasonOrPage = Math.max(
    1,
    Number(body.season || body.page || 1) || 1,
  );
  const force = body.force !== false;

  let guide = null;
  if (id.startsWith('kitsu-')) {
    guide = await getKitsuAnimeGuide(id, seasonOrPage);
  } else if (id.startsWith('al-')) {
    guide = await getAniListAnimeGuide(id, seasonOrPage);
  } else if (id.startsWith('tvmaze-')) {
    guide = await getTvMazeGuide(id, seasonOrPage);
  }

  if (!guide) {
    return c.json({ error: 'Series episode guide not found' }, 404);
  }

  const aiRes = await classifySeriesEpisodesWithAi(c.env, guide.series, force);
  if (!aiRes.aiVerified) {
    return c.json(
      { error: 'AI classifier is currently unavailable. Please try again.' },
      503,
    );
  }

  // Also sync updated classifications into user's tracked series if already saved in D1
  const authed = await getAuthenticatedUser(c);
  if (authed) {
    const tracked = await c.env.DB.prepare(
      'SELECT id FROM series WHERE user_id = ? AND id = ?',
    )
      .bind(authed.id, id)
      .first<{ id: string }>();

    if (tracked) {
      const updateStmts = aiRes.series.episodes.map((ep) =>
        c.env.DB.prepare(
          `UPDATE episodes
           SET classification = ?, skip_recommended = ?, notes = ?
           WHERE user_id = ? AND series_id = ? AND id = ?`,
        ).bind(
          ep.classification,
          ep.skipRecommended ? 1 : 0,
          ep.notes,
          authed.id,
          id,
          ep.id,
        ),
      );
      if (updateStmts.length > 0) {
        await c.env.DB.batch(updateStmts);
      }
    }
  }

  return c.json({
    ...guide,
    series: aiRes.series,
    aiVerified: true,
    aiModel: aiRes.aiModel,
  });
});

/* ============================
   AUTH & BOOTSTRAP
   ============================ */

app.get('/api/bootstrap', async (c) => {
  const authed = await getAuthenticatedUser(c);
  if (authed) {
    const state = await loadUserState(c.env.DB, authed, true);
    return c.json({ state, backend: 'cloudflare-d1' });
  }
  const guest = await ensureGuestUser(c.env.DB);
  const state = await loadUserState(c.env.DB, guest, false);
  return c.json({ state, backend: 'cloudflare-d1' });
});

app.post('/api/auth/demo', async (c) => {
  const guest = await ensureGuestUser(c.env.DB);
  await createSession(c, guest.id);
  const state = await loadUserState(c.env.DB, guest, true);
  return c.json({ state });
});

app.post('/api/auth/signup', async (c) => {
  const body = await c.req.json<{
    name?: string;
    email?: string;
    password?: string;
  }>();

  const name = (body.name ?? '').trim();
  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';

  if (!name) {
    return c.json({ error: 'Please enter your name.' }, 400);
  }
  if (!email || !email.includes('@')) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }
  if (password.length < 4) {
    return c.json({ error: 'Password must be at least 4 characters.' }, 400);
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM users WHERE email = ?',
  )
    .bind(email)
    .first<{ id: string }>();

  if (existing) {
    return c.json({ error: 'An account with this email already exists.' }, 409);
  }

  const userId = `user-${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(password);
  await c.env.DB.prepare(
    `INSERT INTO users (
      id, name, email, password_hash, avatar_url,
      total_movies_offset, total_photos_offset, total_series_offset, total_plot_eps_offset, created_at
    ) VALUES (?, ?, ?, ?, '', 0, 0, 0, 0, ?)`,
  )
    .bind(userId, name, email, passwordHash, Date.now())
    .run();

  await createSession(c, userId);

  const user = await c.env.DB.prepare(
    `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
  )
    .bind(userId)
    .first<SessionUserRow>();

  if (!user) return c.json({ error: 'Account creation failed.' }, 500);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

app.post('/api/auth/signin', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';

  const user = await c.env.DB.prepare(
    `SELECT ${USER_SELECT_COLS}, password_hash FROM users WHERE email = ?`,
  )
    .bind(email)
    .first<SessionUserRow & { password_hash: string }>();

  if (!user) {
    return c.json({ error: 'No account found for that email. Please create one first.' }, 401);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  await createSession(c, user.id);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.post('/api/auth/signout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE token = ?')
      .bind(token)
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (c) => {
  const body = await c.req.json<{ email?: string }>();
  const email = (body.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return c.json({ error: 'Please provide a valid email address.' }, 400);
  }
  return c.json({
    ok: true,
    message: `If an account exists for ${email}, a reset link has been queued.`,
  });
});

// Update Watcher Profile (name, handle, bio, avatar, watcher type, preferences)
app.patch('/api/profile', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'customize your Watcher Profile');
  const body = await c.req.json<{
    name?: string;
    handle?: string;
    bio?: string;
    avatarUrl?: string;
    watcherType?: WatcherType;
    autoHideFiller?: boolean;
    saveWatchLocation?: boolean;
  }>();

  const nextName =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 48)
      : user.name;
  const nextHandle =
    typeof body.handle === 'string'
      ? body.handle
          .trim()
          .replace(/^@+/, '')
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .toLowerCase()
          .slice(0, 24)
      : user.handle || '';
  const nextBio =
    typeof body.bio === 'string' ? body.bio.trim().slice(0, 140) : user.bio || '';

  let nextAvatar = user.avatar_url;
  if (typeof body.avatarUrl === 'string') {
    nextAvatar = body.avatarUrl
      ? await maybeStorePhotoInR2(c.env.PHOTOS, user.id, body.avatarUrl)
      : '';
  }

  const nextVibe =
    body.watcherType &&
    ['horror', 'chill', 'plot', 'scifi', 'binge'].includes(body.watcherType)
      ? body.watcherType
      : user.watcher_type || 'plot';

  const nextAutoHide =
    typeof body.autoHideFiller === 'boolean'
      ? body.autoHideFiller
        ? 1
        : 0
      : Number(user.auto_hide_filler ?? 0);

  const nextSaveLoc =
    typeof body.saveWatchLocation === 'boolean'
      ? body.saveWatchLocation
        ? 1
        : 0
      : Number(user.save_watch_location ?? 1);

  await c.env.DB.prepare(
    `UPDATE users
     SET name = ?, handle = ?, bio = ?, avatar_url = ?,
         watcher_type = ?, auto_hide_filler = ?, save_watch_location = ?
     WHERE id = ?`,
  )
    .bind(
      nextName,
      nextHandle,
      nextBio,
      nextAvatar,
      nextVibe,
      nextAutoHide,
      nextSaveLoc,
      user.id,
    )
    .run();

  const updated = await c.env.DB.prepare(
    `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
  )
    .bind(user.id)
    .first<SessionUserRow>();

  if (!updated) return c.json({ error: 'Profile update failed' }, 500);
  const state = await loadUserState(c.env.DB, updated, true);
  return c.json({ state });
});

/* ============================
   PHOTOS (R2 OR D1 INLINE)
   ============================ */

app.post('/api/photos', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'upload watch-time photos');
  const contentType = c.req.header('content-type') || '';

  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') {
        return c.json({ error: 'Missing file upload' }, 400);
      }
      if (!c.env.PHOTOS) {
        return c.json(
          { error: 'R2 bucket not enabled yet; upload as base64 JSON.' },
          503,
        );
      }
      const photoUrl = await storeRawFileInR2(c.env.PHOTOS, user.id, file);
      return c.json({ photoUrl }, 201);
    }

    const body = await c.req.json<{ photoUrl?: string }>();
    if (!body.photoUrl) {
      return c.json({ error: 'Missing photoUrl payload' }, 400);
    }
    const storedUrl = await maybeStorePhotoInR2(
      c.env.PHOTOS,
      user.id,
      body.photoUrl,
    );
    return c.json({ photoUrl: storedUrl }, 201);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Photo upload failed' },
      400,
    );
  }
});

app.get('/api/photos/:userId/:filename', async (c) => {
  if (!c.env.PHOTOS) return c.notFound();
  const userId = c.req.param('userId');
  const filename = c.req.param('filename');
  const key = `photos/${userId}/${filename}`;

  const object = await c.env.PHOTOS.get(key);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  if (!headers.has('cache-control')) {
    headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  return new Response(object.body, { headers });
});

/* ============================
   MOVIES, WATCH MEMORIES, SERIES, WATCHLIST
   ============================ */

app.post('/api/screenings', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'log movies and watch photos');
  const body = await c.req.json<{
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
  }>();

  const title = (body.title ?? '').trim();
  if (!title) {
    return c.json({ error: 'Title is required.' }, 400);
  }

  const storedPhotoUrl = body.photoUrl
    ? await maybeStorePhotoInR2(c.env.PHOTOS, user.id, body.photoUrl)
    : '';

  const nowDate = new Date();
  const defaultShortDate = nowDate.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
  });
  const defaultMonthKey = nowDate.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  const shortDate = body.watchedAtLabel.split('•')[0]?.trim() || defaultShortDate;
  const shortLocation = body.location.split('•')[0]?.trim() || 'Cinema';
  const monthKey = defaultMonthKey;
  const now = Date.now();

  const slug =
    body.mediaId ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') ||
    `movie-${now}`;

  const existing = await c.env.DB.prepare(
    'SELECT id FROM movies WHERE user_id = ? AND (id = ? OR lower(title) = lower(?))',
  )
    .bind(user.id, slug, title)
    .first<{ id: string }>();

  const mediaId = existing ? existing.id : slug;
  const poster = body.posterUrl || storedPhotoUrl || '';
  const backdrop = body.backdropUrl || poster;

  if (existing) {
    await c.env.DB.prepare(
      `UPDATE movies
       SET media_type = ?, user_rating = ?, status = 'watched', watched_date_short = ?,
           release_date = CASE WHEN ? != '' THEN ? ELSE release_date END,
           release_year = CASE WHEN ? != '' THEN ? ELSE release_year END,
           runtime = ?, genres_json = ?,
           overall_rating = CASE WHEN ? > 0 THEN ? ELSE overall_rating END,
           synopsis = CASE WHEN ? != '' THEN ? ELSE synopsis END,
           poster_url = CASE WHEN ? != '' THEN ? ELSE poster_url END,
           backdrop_url = CASE WHEN ? != '' THEN ? ELSE backdrop_url END
       WHERE user_id = ? AND id = ?`,
    )
      .bind(
        body.mediaType || 'movie',
        body.rating,
        shortDate,
        body.releaseYear || '',
        body.releaseYear || '',
        body.releaseYear || '',
        body.releaseYear || '',
        body.runtime || '2h 00m',
        JSON.stringify(body.genres?.length ? body.genres : ['Film']),
        body.overallRating ?? 0,
        body.overallRating ?? 0,
        body.synopsis || '',
        body.synopsis || '',
        poster,
        poster,
        backdrop,
        backdrop,
        user.id,
        mediaId,
      )
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO movies (
        id, user_id, title, media_type, release_date, release_year, runtime,
        genres_json, certification, overall_rating, votes_label, user_rating,
        status, watched_date_short, poster_url, backdrop_url, synopsis, cast_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        mediaId,
        user.id,
        title,
        body.mediaType || 'movie',
        body.releaseYear || String(nowDate.getFullYear()),
        body.releaseYear || String(nowDate.getFullYear()),
        body.runtime || '2h 00m',
        JSON.stringify(body.genres?.length ? body.genres : ['Film']),
        'PG-13',
        body.overallRating ?? Number((body.rating * 2).toFixed(1)),
        'Logged in Salista',
        body.rating,
        'watched',
        shortDate,
        poster,
        backdrop,
        body.synopsis || body.note?.trim() || 'Saved to your Salista cinema diary.',
        '[]',
        now,
      )
      .run();
  }

  const memoryId = `mem-${crypto.randomUUID()}`;
  const fullWatchedAt = body.watchedAtLabel.trim() || `${defaultShortDate}, ${nowDate.getFullYear()}`;

  await c.env.DB.prepare(
    `INSERT INTO watch_memories (
      id, user_id, media_id, title, subtitle, media_type, watched_at_label,
      short_date, month_key, location, short_location, rating, photo_url, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      memoryId,
      user.id,
      mediaId,
      title,
      null,
      body.mediaType || 'movie',
      fullWatchedAt,
      shortDate,
      monthKey,
      body.location?.trim() || 'Cinema',
      shortLocation,
      body.rating,
      storedPhotoUrl || poster,
      body.note?.trim() || 'Logged in Salista.',
      now,
    )
    .run();

  await c.env.DB.prepare(
    'DELETE FROM watchlist WHERE user_id = ? AND (media_id = ? OR lower(title) = lower(?))',
  )
    .bind(user.id, mediaId, title)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ mediaId, state }, 201);
});

app.patch('/api/movies/:id/rating', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'rate movies');
  const movieId = c.req.param('id');
  const body = await c.req.json<{ rating: number; movie?: Partial<MovieItem> }>();
  const rating = Math.max(1, Math.min(5, Number(body.rating)));

  const existing = await c.env.DB.prepare(
    'SELECT id FROM movies WHERE user_id = ? AND id = ?',
  )
    .bind(user.id, movieId)
    .first<{ id: string }>();

  if (!existing && body.movie?.title) {
    const m = body.movie;
    await c.env.DB.prepare(
      `INSERT INTO movies (
        id, user_id, title, media_type, release_date, release_year, runtime,
        genres_json, certification, overall_rating, votes_label, user_rating,
        status, watched_date_short, poster_url, backdrop_url, synopsis, cast_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'watched', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        movieId,
        user.id,
        m.title,
        m.mediaType || 'movie',
        m.releaseDate || '',
        m.releaseYear || '',
        m.runtime || '2h 00m',
        JSON.stringify(m.genres || ['Film']),
        m.certification || 'PG-13',
        m.overallRating ?? 8.0,
        m.votesLabel || 'Catalog',
        rating,
        new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
        m.posterUrl || '',
        m.backdropUrl || m.posterUrl || '',
        m.synopsis || '',
        JSON.stringify(m.cast || []),
        Date.now(),
      )
      .run();
  } else {
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE movies SET user_rating = ?, status = \'watched\' WHERE user_id = ? AND id = ?',
      ).bind(rating, user.id, movieId),
      c.env.DB.prepare(
        'UPDATE watch_memories SET rating = ? WHERE user_id = ? AND media_id = ?',
      ).bind(rating, user.id, movieId),
    ]);
  }

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.patch('/api/movies/:id/photo', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'save watch-time photos');
  const movieId = c.req.param('id');
  const body = await c.req.json<{ photoUrl: string; movie?: Partial<MovieItem> }>();
  if (!body.photoUrl) {
    return c.json({ error: 'photoUrl is required' }, 400);
  }

  const storedPhotoUrl = await maybeStorePhotoInR2(
    c.env.PHOTOS,
    user.id,
    body.photoUrl,
  );

  const latestMemory = await c.env.DB.prepare(
    'SELECT id FROM watch_memories WHERE user_id = ? AND media_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(user.id, movieId)
    .first<{ id: string }>();

  if (latestMemory) {
    await c.env.DB.prepare(
      'UPDATE watch_memories SET photo_url = ? WHERE id = ? AND user_id = ?',
    )
      .bind(storedPhotoUrl, latestMemory.id, user.id)
      .run();
  } else {
    const movie = await c.env.DB.prepare(
      'SELECT title, media_type, user_rating FROM movies WHERE user_id = ? AND id = ?',
    )
      .bind(user.id, movieId)
      .first<{ title: string; media_type: string; user_rating: number | null }>();

    const title = movie?.title || body.movie?.title || 'Screening';
    const nowDate = new Date();
    const shortDate = nowDate.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
    });
    const monthKey = nowDate.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });

    await c.env.DB.prepare(
      `INSERT INTO watch_memories (
        id, user_id, media_id, title, subtitle, media_type, watched_at_label,
        short_date, month_key, location, short_location, rating, photo_url, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        `mem-${crypto.randomUUID()}`,
        user.id,
        movieId,
        title,
        null,
        movie?.media_type || body.movie?.mediaType || 'movie',
        `${shortDate}, ${nowDate.getFullYear()}`,
        shortDate,
        monthKey,
        'Watch Photo',
        'Watch Photo',
        movie?.user_rating ?? body.movie?.userRating ?? 5.0,
        storedPhotoUrl,
        'Captured watch-time photo.',
        Date.now(),
      )
      .run();
  }

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ photoUrl: storedPhotoUrl, state });
});

// Track a real catalog series (from Jikan / TVMaze) in D1
app.post('/api/series/track', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'track TV shows and anime');
  const body = await c.req.json<{ series: SeriesItem }>();
  if (!body.series?.id || !body.series?.title) {
    return c.json({ error: 'Series payload is required' }, 400);
  }

  await upsertSeriesAndEpisodes(c.env.DB, user.id, body.series);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

app.patch('/api/series/:seriesId/episodes/:episodeId/toggle', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'track watched episodes');
  const seriesId = c.req.param('seriesId');
  const episodeId = c.req.param('episodeId');

  let body: { series?: SeriesItem } = {};
  try {
    body = await c.req.json<{ series?: SeriesItem }>();
  } catch {
    // Empty body is fine when series is already tracked
  }

  let ep = await c.env.DB.prepare(
    'SELECT watched FROM episodes WHERE user_id = ? AND series_id = ? AND id = ?',
  )
    .bind(user.id, seriesId, episodeId)
    .first<{ watched: number }>();

  // Auto-track the live catalog series on first episode check-off!
  if (!ep && body.series) {
    await upsertSeriesAndEpisodes(c.env.DB, user.id, body.series);
    ep = await c.env.DB.prepare(
      'SELECT watched FROM episodes WHERE user_id = ? AND series_id = ? AND id = ?',
    )
      .bind(user.id, seriesId, episodeId)
      .first<{ watched: number }>();
  }

  if (!ep) {
    return c.json({ error: 'Episode not found' }, 404);
  }

  const nextWatched = ep.watched === 1 ? 0 : 1;
  const delta = nextWatched === 1 ? 1 : -1;

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE episodes SET watched = ? WHERE user_id = ? AND series_id = ? AND id = ?',
    ).bind(nextWatched, user.id, seriesId, episodeId),
    c.env.DB.prepare(
      `UPDATE series
       SET watched_episodes = MIN(total_episodes, MAX(0, watched_episodes + ?)),
           updated_at = ?
       WHERE user_id = ? AND id = ?`,
    ).bind(delta, Date.now(), user.id, seriesId),
  ]);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.patch('/api/series/:seriesId/status', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'update series status');
  const seriesId = c.req.param('seriesId');

  const show = await c.env.DB.prepare(
    'SELECT status, total_episodes, watched_episodes FROM series WHERE user_id = ? AND id = ?',
  )
    .bind(user.id, seriesId)
    .first<{ status: string; total_episodes: number; watched_episodes: number }>();

  if (!show) {
    return c.json({ error: 'Series not found' }, 404);
  }

  const nextStatus = show.status === 'watching' ? 'watched' : 'watching';
  const nextWatched =
    nextStatus === 'watched'
      ? show.total_episodes
      : Math.max(0, show.watched_episodes - 1);

  await c.env.DB.prepare(
    'UPDATE series SET status = ?, watched_episodes = ?, updated_at = ? WHERE user_id = ? AND id = ?',
  )
    .bind(nextStatus, nextWatched, Date.now(), user.id, seriesId)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.delete('/api/movies/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage your watched list');
  const movieId = c.req.param('id');

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM movies WHERE user_id = ? AND id = ?').bind(
      user.id,
      movieId,
    ),
    c.env.DB.prepare(
      'DELETE FROM watch_memories WHERE user_id = ? AND media_id = ?',
    ).bind(user.id, movieId),
  ]);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.delete('/api/memories/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage your photo diary');
  const memoryId = c.req.param('id');

  await c.env.DB.prepare(
    'DELETE FROM watch_memories WHERE user_id = ? AND id = ?',
  )
    .bind(user.id, memoryId)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.delete('/api/series/:seriesId', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage tracked series');
  const seriesId = c.req.param('seriesId');

  await c.env.DB.batch([
    c.env.DB.prepare(
      'DELETE FROM episodes WHERE user_id = ? AND series_id = ?',
    ).bind(user.id, seriesId),
    c.env.DB.prepare('DELETE FROM series WHERE user_id = ? AND id = ?').bind(
      user.id,
      seriesId,
    ),
  ]);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.post('/api/watchlist', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'save titles to your watchlist');
  const body = await c.req.json<{
    mediaId?: string;
    seriesId?: string;
    title: string;
    mediaType: MediaType;
    runtimeOrEps: string;
    genre: string;
    posterUrl?: string;
  }>();

  const title = (body.title ?? '').trim();
  if (!title) return c.json({ error: 'Title is required' }, 400);

  const mediaType = body.mediaType || 'movie';
  const id = `wl-${crypto.randomUUID()}`;

  await c.env.DB.prepare(
    `INSERT INTO watchlist (
      id, user_id, media_id, series_id, title, media_type, badge_label,
      meta_primary, meta_secondary, action_type, poster_url, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      body.mediaId ?? null,
      body.seriesId ?? null,
      title,
      mediaType,
      mediaType === 'anime'
        ? 'Anime • Plot Guide'
        : mediaType === 'series'
          ? 'TV Show • Saved'
          : 'Movie • Saved',
      body.runtimeOrEps?.trim() || (mediaType === 'movie' ? 'Movie' : 'Series'),
      body.genre?.trim() || 'Saved',
      mediaType === 'movie' ? 'log' : 'start',
      body.posterUrl || '',
      Date.now(),
    )
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

app.delete('/api/watchlist/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage your watchlist');
  const id = c.req.param('id');

  await c.env.DB.prepare('DELETE FROM watchlist WHERE user_id = ? AND id = ?')
    .bind(user.id, id)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

export default app;
