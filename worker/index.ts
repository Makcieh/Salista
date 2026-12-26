import { version } from '../package.json';
import { watchTime } from './watchTime';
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
  classifySeriesEpisodesWithAi,
  enrichMovieMetadataWithAi,
} from './aiClassifier';
import {
  GuideUnavailable,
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
import { cleanupPhotos, PhotoInputError, maybeStorePhotoInR2, storeRawFileInR2 } from './photos';
import type { Env, SessionUserRow } from './types';

const SESSION_COOKIE = 'salista_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const GUEST_EMAIL = 'guest@salista.app';

const app = new Hono<{ Bindings: Env }>();

app.onError((err, c) => {
  if (err instanceof GuideUnavailable) {
    return c.json({ error: 'The episode provider is temporarily unavailable. Try again later.' }, 503);
  }
  if (err instanceof PhotoInputError) return c.json({ error: err.message }, 400);
  console.error(err);
  return c.json({ error: 'Unable to complete this request. Please try again.' }, 500);
});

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
          `SELECT * FROM watch_memories WHERE user_id = ? ORDER BY COALESCE(watched_local, strftime('%Y-%m-%dT%H:%M',created_at/1000,'unixepoch')) DESC, created_at DESC`,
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
    createdAt: Number(r.created_at),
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
    watchedThrough: Number(r.watched_through),
    completionMemoryId: r.completion_memory_id ? String(r.completion_memory_id) : undefined,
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
    completionPoster: r.completion_poster == null ? undefined : String(r.completion_poster),
    title: String(r.title),
    subtitle: r.subtitle ? String(r.subtitle) : undefined,
    mediaType: (r.media_type as MediaType) || 'movie',
    watchedLocal: r.watched_local ? String(r.watched_local) : undefined,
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

// Execute in the same D1 transaction as progress. Only the first completion
// of this watch-through can claim the new ID, even for concurrent requests.
function completionStatements(db: D1Database, userId: string, seriesId: string, local?: string) {
  const id = 'finish-' + crypto.randomUUID();
  const when = watchTime(local) ?? watchTime()!;
  return [
    db.prepare(
      `UPDATE series SET completion_memory_id = ?
       WHERE user_id = ? AND id = ? AND status = 'watched' AND completion_memory_id IS NULL
         AND media_type IN ('series', 'anime')`,
    ).bind(id, userId, seriesId),
    db.prepare(
      `INSERT INTO watch_memories (
        id, user_id, media_id, title, media_type, watched_at_label, short_date, month_key,
        location, short_location, rating, photo_url, note, created_at, watched_local, completion_poster
      ) SELECT completion_memory_id, user_id, id, title, media_type, ?, ?, ?,
          '', '', 0, '', '', ?, ?, poster_url
        FROM series WHERE user_id = ? AND id = ? AND completion_memory_id = ?`,
    ).bind(when.label, when.shortDate, when.month, Date.now(), when.local, userId, seriesId, id),
  ];
}

// Bulk completion sets the default for unloaded pages. For episodes we have
// stored, count actual checks instead, including any subsequently unchecked.
function progressStatements(db: D1Database, userId: string, seriesId: string) {
  return [
    db.prepare(
      `UPDATE series SET watched_episodes = MIN(total_episodes, MAX(0, watched_through + (
         SELECT COALESCE(SUM(watched - (episode_number <= series.watched_through)), 0)
         FROM episodes WHERE user_id = series.user_id AND series_id = series.id
       ))), updated_at = ? WHERE user_id = ? AND id = ?`,
    ).bind(Date.now(), userId, seriesId),
    db.prepare(
      `UPDATE series SET status = CASE WHEN watched_episodes = total_episodes AND total_episodes > 0
        THEN 'watched' ELSE 'watching' END WHERE user_id = ? AND id = ?`,
    ).bind(userId, seriesId),
  ];
}

function seriesStatements(
  db: D1Database,
  userId: string,
  series: SeriesItem,
): D1PreparedStatement[] {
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
          total_episodes = MAX(series.total_episodes, excluded.total_episodes),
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
        'watching',
        series.totalEpisodes,
        0,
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
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            (SELECT watched_through >= ? FROM series WHERE user_id = ? AND id = ?))`,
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
          ep.episodeNumber,
          userId,
          series.id,
        ),
    );
  }

  return statements;
}

/* ============================
   HEALTH & LIVE CATALOG APIS
   ============================ */

app.get('/api/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({
    ok: row?.ok === 1,
    version,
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

  const cacheOnly = !forceAi && (guide.source === 'kitsu-afl' || guide.source === 'anilist-afl');
  const analysis = await classifySeriesEpisodesWithAi(c.env, guide.series, forceAi, cacheOnly);
  return c.json({ ...guide, ...analysis });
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
  if (!aiRes.aiVerifiedCount) {
    return c.json(
      { error: 'AI classifier is currently unavailable. Please try again.' },
      503,
    );
  }

  const updates = aiRes.series.episodes.map(ep =>
    c.env.DB.prepare(
      `UPDATE episodes SET classification = ?, skip_recommended = ?, notes = ?
       WHERE user_id = ? AND series_id = ? AND id = ?`,
    ).bind(ep.classification, ep.skipRecommended ? 1 : 0, ep.notes, registered.id, id, ep.id),
  );
  if (updates.length) await c.env.DB.batch(updates);
  return c.json({ ...guide, ...aiRes });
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

app.post('/api/auth/forgot-password', (c) =>
  c.json({ error: 'Password reset is currently unavailable.' }, 503),
);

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

  if (nextAvatar !== user.avatar_url) {
    await cleanupPhotos(c.env.DB, c.env.PHOTOS, user.id, [user.avatar_url]);
  }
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
  const user = await requireRegisteredUser(c);
  if (!user || user.id !== userId) return c.notFound();
  const filename = c.req.param('filename');
  const key = `photos/${userId}/${filename}`;

  const object = await c.env.PHOTOS.get(key);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'private, no-store');
  return new Response(object.body, { headers });
});

/* ============================
   MOVIES, WATCH MEMORIES, SERIES, WATCHLIST
   ============================ */

function validRating(value: unknown): value is number {
  return typeof value === 'number' && value >= 1 && value <= 5 && Number.isInteger(value * 10);
}

const ratingError = 'Enter a rating from 1.0 to 5.0 in steps of 0.1.';

app.post('/api/screenings', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'log movies and watch photos');
  const body = await c.req.json<{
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
    watchedLocal?: string;
    watchedAtLabel?: string;
    location: string;
    note: string;
  }>();

  const title = (body.title ?? '').trim();
  if (!title) {
    return c.json({ error: 'Title is required.' }, 400);
  }

  if (!validRating(body.rating)) return c.json({ error: ratingError }, 400);
  const requestId = body.requestId || crypto.randomUUID();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(requestId)) {
    return c.json({ error: 'Invalid screening reference.' }, 400);
  }
  const memoryId = `mem-${user.id}-${requestId}`;
  if (body.requestId) {
    const saved = await c.env.DB.prepare(
      'SELECT media_id FROM watch_memories WHERE user_id = ? AND id = ?',
    ).bind(user.id, memoryId).first<{ media_id: string }>();
    if (saved) {
      const state = await loadUserState(c.env.DB, user, true);
      return c.json({ mediaId: saved.media_id, state }, 201);
    }
  }

  const when = watchTime(body.watchedLocal, body.watchedAtLabel);
  if (!when) return c.json({ error: 'Enter a valid watch date and time.' }, 400);
  const location = user.save_watch_location ? body.location?.trim() || '' : '';
  const storedPhotoUrl = body.photoUrl
    ? await maybeStorePhotoInR2(c.env.PHOTOS, user.id, body.photoUrl)
    : '';

  const nowDate = new Date();
  const shortDate = when.shortDate;
  const shortLocation = location.split('•')[0].trim();
  const now = Date.now();

  const mediaId = body.mediaId?.trim() || `manual-${requestId}`;
  const poster = body.posterUrl || '';
  const backdrop = body.backdropUrl || poster;
  const upsertMovie = c.env.DB.prepare(
    `INSERT INTO movies (
      id, user_id, title, media_type, release_date, release_year, runtime,
      genres_json, certification, overall_rating, votes_label, user_rating,
      status, watched_date_short, poster_url, backdrop_url, synopsis, cast_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PG-13', ?, 'Logged in Salista', ?, 'watched', ?, ?, ?, ?, '[]', ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      user_rating = excluded.user_rating, status = 'watched',
      watched_date_short = excluded.watched_date_short,
      runtime = excluded.runtime, genres_json = excluded.genres_json,
      release_date = COALESCE(NULLIF(?, ''), movies.release_date),
      release_year = COALESCE(NULLIF(?, ''), movies.release_year),
      overall_rating = COALESCE(?, movies.overall_rating),
      synopsis = COALESCE(NULLIF(?, ''), movies.synopsis),
      poster_url = COALESCE(NULLIF(excluded.poster_url, ''), movies.poster_url),
      backdrop_url = COALESCE(NULLIF(excluded.backdrop_url, ''), movies.backdrop_url)`,
  ).bind(
    mediaId, user.id, title, body.mediaType || 'movie',
    body.releaseYear || String(nowDate.getFullYear()), body.releaseYear || String(nowDate.getFullYear()),
    body.runtime || '2h 00m', JSON.stringify(body.genres?.length ? body.genres : ['Film']),
    body.overallRating ?? body.rating * 2, body.rating, shortDate, poster, backdrop,
    body.synopsis || body.note?.trim() || 'Saved to your Salista cinema diary.', now,
    body.releaseYear || '', body.releaseYear || '', body.overallRating ?? null, body.synopsis || '',
  );

  const insertMemory = c.env.DB.prepare(
    `INSERT INTO watch_memories (
      id, user_id, media_id, title, subtitle, media_type, watched_at_label,
      short_date, month_key, location, short_location, rating, photo_url, note, created_at, watched_local
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      memoryId,
      user.id,
      mediaId,
      title,
      null,
      body.mediaType || 'movie',
      when.label,
      shortDate,
      when.month,
      location,
      shortLocation,
      body.rating,
      storedPhotoUrl,
      body.note?.trim() || '',
      now,
      when.local,
    );
  const removeQueued = c.env.DB.prepare(
    `DELETE FROM watchlist WHERE user_id = ? AND (
       (media_id = ? AND series_id IS NULL) OR
       (id = ? AND media_id IS NULL AND series_id IS NULL)
     )`,
  ).bind(user.id, mediaId, body.watchlistId || null);

  try {
    await c.env.DB.batch([upsertMovie, insertMemory, removeQueued]);
  } catch (error) {
    await cleanupPhotos(c.env.DB, c.env.PHOTOS, user.id, [storedPhotoUrl]);
    throw error;
  }
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ mediaId, state }, 201);
});

app.patch('/api/movies/:id/rating', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'rate movies');
  const movieId = c.req.param('id');
  const body = await c.req.json<{ rating: number; movie?: Partial<MovieItem> }>();
  const rating = body.rating;
  if (!validRating(rating)) return c.json({ error: ratingError }, 400);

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
        `UPDATE watch_memories SET rating = ? WHERE id = (
          SELECT id FROM watch_memories
          WHERE user_id = ? AND media_id = ? AND completion_poster IS NULL
          ORDER BY COALESCE(watched_local, strftime('%Y-%m-%dT%H:%M',created_at/1000,'unixepoch')) DESC,
            created_at DESC LIMIT 1)`,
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
  const body = await c.req.json<{ photoUrl: string; watchedLocal?: string; movie?: Partial<MovieItem> }>();
  if (!body.photoUrl) {
    return c.json({ error: 'photoUrl is required' }, 400);
  }

  const when = watchTime(body.watchedLocal);
  if (!when) return c.json({ error: 'Enter a valid watch date and time.' }, 400);
  const storedPhotoUrl = await maybeStorePhotoInR2(
    c.env.PHOTOS,
    user.id,
    body.photoUrl,
  );

  const latestMemory = await c.env.DB.prepare(
    `SELECT id, photo_url FROM watch_memories WHERE user_id = ? AND media_id = ? AND completion_poster IS NULL ORDER BY COALESCE(watched_local, strftime('%Y-%m-%dT%H:%M',created_at/1000,'unixepoch')) DESC, created_at DESC LIMIT 1`,
  )
    .bind(user.id, movieId)
    .first<{ id: string; photo_url: string }>();

  if (latestMemory) {
    await c.env.DB.prepare(
      'UPDATE watch_memories SET photo_url = ? WHERE id = ? AND user_id = ?',
    )
      .bind(storedPhotoUrl, latestMemory.id, user.id)
      .run();
    await cleanupPhotos(c.env.DB, c.env.PHOTOS, user.id, [latestMemory.photo_url]);
  } else {
    const movie = await c.env.DB.prepare(
      'SELECT title, media_type, user_rating FROM movies WHERE user_id = ? AND id = ?',
    )
      .bind(user.id, movieId)
      .first<{ title: string; media_type: string; user_rating: number | null }>();

    const title = movie?.title || body.movie?.title || 'Screening';
    await c.env.DB.prepare(
      `INSERT INTO watch_memories (
        id, user_id, media_id, title, subtitle, media_type, watched_at_label,
        short_date, month_key, location, short_location, rating, photo_url, note, created_at, watched_local
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        `mem-${crypto.randomUUID()}`,
        user.id,
        movieId,
        title,
        null,
        movie?.media_type || body.movie?.mediaType || 'movie',
        when.label,
        when.shortDate,
        when.month,
        '',
        '',
        movie?.user_rating ?? (validRating(body.movie?.userRating) ? body.movie.userRating : 5.0),
        storedPhotoUrl,
        '',
        Date.now(),
        when.local,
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
  if (!body.series?.id || !body.series?.title || !Array.isArray(body.series.episodes)
      || !Number.isInteger(body.series.totalEpisodes) || body.series.totalEpisodes < 1) {
    return c.json({ error: 'Series payload is required' }, 400);
  }

  await c.env.DB.batch([
    ...seriesStatements(c.env.DB, user.id, body.series),
    ...progressStatements(c.env.DB, user.id, body.series.id),
  ]);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

app.patch('/api/series/:seriesId/episodes/:episodeId/toggle', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'track watched episodes');
  const seriesId = c.req.param('seriesId');
  const episodeId = c.req.param('episodeId');

  let body: { series?: SeriesItem; watchedLocal?: string } = {};
  try {
    body = (await c.req.json<typeof body>()) ?? {};
  } catch {
    // Empty body is fine when series is already tracked
  }

  const exists = await c.env.DB.prepare(
    'SELECT 1 FROM episodes WHERE user_id = ? AND series_id = ? AND id = ?',
  ).bind(user.id, seriesId, episodeId).first();

  const statements: D1PreparedStatement[] = [];
  if (!exists) {
    const series = body.series;
    if (!series || series.id !== seriesId || !Array.isArray(series.episodes)
        || !series.episodes.some(ep => ep.id === episodeId)
        || !Number.isInteger(series.totalEpisodes) || series.totalEpisodes < 1) {
      return c.json({ error: 'Episode not found' }, 404);
    }
    statements.push(...seriesStatements(c.env.DB, user.id, series));
  }

  await c.env.DB.batch([
    ...statements,
    c.env.DB.prepare(
      'UPDATE episodes SET watched = 1 - watched WHERE user_id = ? AND series_id = ? AND id = ?',
    ).bind(user.id, seriesId, episodeId),
    ...progressStatements(c.env.DB, user.id, seriesId),
    // Undo an accidental final check without losing photos, notes or ratings.
    c.env.DB.prepare(
      `DELETE FROM watch_memories WHERE user_id = ? AND completion_poster IS NOT NULL
        AND photo_url = '' AND note = '' AND rating = 0
        AND id = (SELECT completion_memory_id FROM series
          WHERE user_id = ? AND id = ? AND status = 'watching')`,
    ).bind(user.id, user.id, seriesId),
    c.env.DB.prepare(
      `UPDATE series SET completion_memory_id = NULL
       WHERE user_id = ? AND id = ? AND status = 'watching' AND completion_memory_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM watch_memories m WHERE m.id = series.completion_memory_id)`,
    ).bind(user.id, seriesId),
    ...completionStatements(c.env.DB, user.id, seriesId, body.watchedLocal),
  ]);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.patch('/api/series/:seriesId/status', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'update series status');
  const seriesId = c.req.param('seriesId');

  const body = await c.req.json<{ watchedLocal?: string }>().catch(() => null);
  const [change] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE series SET
        completion_memory_id = CASE WHEN status = 'watched' THEN NULL ELSE completion_memory_id END,
        watched_through = CASE WHEN status = 'watching' THEN total_episodes ELSE 0 END,
        watched_episodes = CASE WHEN status = 'watching' THEN total_episodes ELSE 0 END,
        status = CASE WHEN status = 'watching' THEN 'watched' ELSE 'watching' END,
        updated_at = ? WHERE user_id = ? AND id = ?`,
    ).bind(Date.now(), user.id, seriesId),
    c.env.DB.prepare(
      `UPDATE episodes SET watched = (SELECT status = 'watched' FROM series
        WHERE user_id = ? AND id = ?) WHERE user_id = ? AND series_id = ?`,
    ).bind(user.id, seriesId, user.id, seriesId),
    ...completionStatements(c.env.DB, user.id, seriesId, body?.watchedLocal),
  ]);
  if (!change.meta.changes) return c.json({ error: 'Series not found' }, 404);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.delete('/api/movies/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage your watched list');
  const movieId = c.req.param('id');
  const photos = c.env.PHOTOS ? await c.env.DB.prepare(
    `SELECT photo_url AS url FROM watch_memories WHERE user_id = ? AND media_id = ? AND completion_poster IS NULL
     UNION SELECT poster_url FROM movies WHERE user_id = ? AND id = ?
     UNION SELECT backdrop_url FROM movies WHERE user_id = ? AND id = ?`,
  ).bind(user.id, movieId, user.id, movieId, user.id, movieId).all<{ url: string }>() : null;

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM movies WHERE user_id = ? AND id = ?').bind(
      user.id,
      movieId,
    ),
    c.env.DB.prepare(
      'DELETE FROM watch_memories WHERE user_id = ? AND media_id = ? AND completion_poster IS NULL',
    ).bind(user.id, movieId),
  ]);
  if (photos) {
    await cleanupPhotos(c.env.DB, c.env.PHOTOS, user.id, photos.results.map(row => row.url));
  }

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

app.patch('/api/memories/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'edit watch memories');
  const id = c.req.param('id');
  const body = await c.req.json<{ note: string; rating: number; photoUrl?: string }>();
  if (typeof body.note !== 'string' || body.note.length > 4000 ||
      (body.rating !== 0 && !validRating(body.rating)) ||
      (body.photoUrl !== undefined && (typeof body.photoUrl !== 'string' ||
        (body.photoUrl !== '' && !body.photoUrl.startsWith('data:'))))) {
    return c.json({ error: 'Check your note, rating and photo.' }, 400);
  }

  const db = c.env.DB;
  const memory = await db.prepare(
    'SELECT media_id, photo_url, completion_poster FROM watch_memories WHERE user_id = ? AND id = ?',
  ).bind(user.id, id).first<{media_id: string; photo_url: string; completion_poster: string | null}>();
  if (!memory) return c.json({ error: 'Memory not found.' }, 404);

  const photo = body.photoUrl === undefined ? null :
    await maybeStorePhotoInR2(c.env.PHOTOS, user.id, body.photoUrl);
  const statements = [
    db.prepare(
      `UPDATE watch_memories SET note = ?, rating = ?, photo_url = COALESCE(?, photo_url)
        WHERE user_id = ? AND id = ?`,
    ).bind(body.note.trim(), body.rating, photo, user.id, id),
  ];
  if (memory.completion_poster == null) {
    // Earlier viewings have independent ratings. Only the most recent
    // screening supplies the movie's current personal rating.
    statements.push(db.prepare(
      `UPDATE movies SET user_rating = NULLIF(?, 0) WHERE user_id = ? AND id = ?
       AND ? = (SELECT id FROM watch_memories WHERE user_id = ? AND media_id = ?
        AND completion_poster IS NULL ORDER BY COALESCE(watched_local,
          strftime('%Y-%m-%dT%H:%M', created_at/1000, 'unixepoch')) DESC, created_at DESC LIMIT 1)`,
    ).bind(body.rating, user.id, memory.media_id, id, user.id, memory.media_id));
  }
  try {
    const [change] = await db.batch(statements);
    if (!change.meta.changes) {
      if (photo) await cleanupPhotos(db, c.env.PHOTOS, user.id, [photo]);
      return c.json({ error: 'Memory not found.' }, 404);
    }
  } catch (error) {
    if (photo) await cleanupPhotos(db, c.env.PHOTOS, user.id, [photo]);
    throw error;
  }
  if (photo !== null) await cleanupPhotos(db, c.env.PHOTOS, user.id, [memory.photo_url]);
  return c.json({ state: await loadUserState(db, user, true) });
});

app.delete('/api/memories/:id', async (c) => {
  const user = await requireRegisteredUser(c);
  if (!user) return guestForbiddenResponse(c, 'manage your photo diary');
  const memoryId = c.req.param('id');

  const removed = await c.env.DB.prepare(
    'DELETE FROM watch_memories WHERE user_id = ? AND id = ? RETURNING photo_url, completion_poster',
  ).bind(user.id, memoryId).first<{ photo_url: string; completion_poster: string | null }>();
  if (removed) await cleanupPhotos(c.env.DB, c.env.PHOTOS, user.id, [removed.photo_url, removed.completion_poster || '']);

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
  if (body.mediaId && body.seriesId) {
    return c.json({ error: 'Choose one movie or series.' }, 400);
  }
  const id = `wl-${crypto.randomUUID()}`;

  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO watchlist (
      id, user_id, media_id, series_id, title, media_type, badge_label,
      meta_primary, meta_secondary, action_type, poster_url, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user.id,
      body.mediaId?.trim() || null,
      body.seriesId?.trim() || null,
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
