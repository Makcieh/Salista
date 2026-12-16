import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { ARTWORK, INITIAL_SEED_STATE } from '../src/data/seedData';
import type {
  CastMember,
  EpisodeClassification,
  MediaType,
  MovieItem,
  SalistaState,
  SeriesItem,
  WatchMemory,
  WatchlistEntry,
} from '../src/types/media';
import { createSessionToken, hashPassword, verifyPassword } from './crypto';
import { maybeStorePhotoInR2, storeRawFileInR2 } from './photos';
import { seedUserWorkspace } from './seed';
import type { Env, SessionUserRow } from './types';

const SESSION_COOKIE = 'salista_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const DEMO_EMAIL = 'maya.chen@cinema.io';
const DEMO_PASSWORD = 'cinema-2026';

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

async function ensureDemoUser(db: D1Database): Promise<SessionUserRow> {
  const existing = await db
    .prepare(
      `SELECT id, name, email, avatar_url, total_movies_offset, total_photos_offset,
              total_series_offset, total_plot_eps_offset
       FROM users WHERE email = ?`,
    )
    .bind(DEMO_EMAIL)
    .first<SessionUserRow>();

  if (existing) return existing;

  const userId = 'user-maya-demo';
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db
    .prepare(
      `INSERT OR IGNORE INTO users (
        id, name, email, password_hash, avatar_url,
        total_movies_offset, total_photos_offset, total_series_offset, total_plot_eps_offset, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      userId,
      INITIAL_SEED_STATE.user.name,
      DEMO_EMAIL,
      passwordHash,
      INITIAL_SEED_STATE.user.avatarUrl,
      INITIAL_SEED_STATE.user.totalMoviesOffset,
      INITIAL_SEED_STATE.user.totalPhotosOffset,
      INITIAL_SEED_STATE.user.totalSeriesOffset,
      INITIAL_SEED_STATE.user.totalPlotEpsOffset,
      Date.now(),
    )
    .run();

  await seedUserWorkspace(db, userId);

  const created = await db
    .prepare(
      `SELECT id, name, email, avatar_url, total_movies_offset, total_photos_offset,
              total_series_offset, total_plot_eps_offset
       FROM users WHERE id = ?`,
    )
    .bind(userId)
    .first<SessionUserRow>();

  if (!created) {
    throw new Error('Failed to initialize demo user in D1');
  }
  return created;
}

async function getAuthenticatedUser(
  c: Context<{ Bindings: Env }>,
): Promise<SessionUserRow | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.avatar_url, u.total_movies_offset,
            u.total_photos_offset, u.total_series_offset, u.total_plot_eps_offset
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
  )
    .bind(token, Date.now())
    .first<SessionUserRow>();

  return row ?? null;
}

async function requireActiveUser(
  c: Context<{ Bindings: Env }>,
): Promise<SessionUserRow> {
  const authed = await getAuthenticatedUser(c);
  if (authed) return authed;
  const demo = await ensureDemoUser(c.env.DB);
  await createSession(c, demo.id);
  return demo;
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

  return {
    user: {
      name: user.name,
      email: user.email,
      avatarUrl: user.avatar_url,
      isAuthenticated,
      totalMoviesOffset: user.total_movies_offset,
      totalPhotosOffset: user.total_photos_offset,
      totalSeriesOffset: user.total_series_offset,
      totalPlotEpsOffset: user.total_plot_eps_offset,
    },
    movies,
    series,
    memories,
    watchlist,
  };
}

// Health check
app.get('/api/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({
    ok: row?.ok === 1,
    runtime: 'cloudflare-workers',
    database: 'd1',
    storage: c.env.PHOTOS ? 'r2' : 'd1-inline',
  });
});

// Bootstrap current workspace state
app.get('/api/bootstrap', async (c) => {
  const authed = await getAuthenticatedUser(c);
  if (authed) {
    const state = await loadUserState(c.env.DB, authed, true);
    return c.json({ state, backend: 'cloudflare-d1' });
  }
  const demo = await ensureDemoUser(c.env.DB);
  const state = await loadUserState(c.env.DB, demo, false);
  return c.json({ state, backend: 'cloudflare-d1' });
});

// Auth: Quick Demo / Get Started
app.post('/api/auth/demo', async (c) => {
  const demo = await ensureDemoUser(c.env.DB);
  await createSession(c, demo.id);
  const state = await loadUserState(c.env.DB, demo, true);
  return c.json({ state });
});

// Auth: Sign Up
app.post('/api/auth/signup', async (c) => {
  const body = await c.req.json<{
    name?: string;
    email?: string;
    password?: string;
  }>();

  const name = (body.name ?? '').trim() || 'Maya Chen';
  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';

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
    // If signing up with the pre-seeded demo email, smoothly sign them in
    if (email === DEMO_EMAIL) {
      const demo = await ensureDemoUser(c.env.DB);
      await createSession(c, demo.id);
      const state = await loadUserState(c.env.DB, demo, true);
      return c.json({ state });
    }
    return c.json({ error: 'An account with this email already exists.' }, 409);
  }

  const userId = `user-${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(password);
  await c.env.DB.prepare(
    `INSERT INTO users (
      id, name, email, password_hash, avatar_url,
      total_movies_offset, total_photos_offset, total_series_offset, total_plot_eps_offset, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      userId,
      name,
      email,
      passwordHash,
      ARTWORK.avatarMaya,
      0,
      0,
      0,
      0,
      Date.now(),
    )
    .run();

  await seedUserWorkspace(c.env.DB, userId);
  await createSession(c, userId);

  const user = await c.env.DB.prepare(
    `SELECT id, name, email, avatar_url, total_movies_offset, total_photos_offset,
            total_series_offset, total_plot_eps_offset
     FROM users WHERE id = ?`,
  )
    .bind(userId)
    .first<SessionUserRow>();

  if (!user) return c.json({ error: 'Account creation failed.' }, 500);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

// Auth: Sign In
app.post('/api/auth/signin', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';

  if (email === DEMO_EMAIL) {
    const demo = await ensureDemoUser(c.env.DB);
    await createSession(c, demo.id);
    const state = await loadUserState(c.env.DB, demo, true);
    return c.json({ state });
  }

  const user = await c.env.DB.prepare(
    `SELECT id, name, email, password_hash, avatar_url, total_movies_offset,
            total_photos_offset, total_series_offset, total_plot_eps_offset
     FROM users WHERE email = ?`,
  )
    .bind(email)
    .first<SessionUserRow & { password_hash: string }>();

  if (!user) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  await createSession(c, user.id);
  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

// Auth: Sign Out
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

// Auth: Forgot Password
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

// R2 Photo Upload (multipart or base64)
app.post('/api/photos', async (c) => {
  const user = await requireActiveUser(c);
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

// R2 Photo Serving
app.get('/api/photos/:userId/:filename', async (c) => {
  if (!c.env.PHOTOS) {
    return c.notFound();
  }
  const userId = c.req.param('userId');
  const filename = c.req.param('filename');
  const key = `photos/${userId}/${filename}`;

  const object = await c.env.PHOTOS.get(key);
  if (!object) {
    return c.notFound();
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  if (!headers.has('cache-control')) {
    headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  return new Response(object.body, { headers });
});

// Add Movie Screening & Watch-Time Photo
app.post('/api/screenings', async (c) => {
  const user = await requireActiveUser(c);
  const body = await c.req.json<{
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
  }>();

  const title = (body.title ?? '').trim();
  if (!title) {
    return c.json({ error: 'Movie title is required.' }, 400);
  }

  const storedPhotoUrl = await maybeStorePhotoInR2(
    c.env.PHOTOS,
    user.id,
    body.photoUrl || ARTWORK.watchPhotoCinemaNight,
  );

  const shortDate = body.watchedAtLabel.split('•')[0]?.trim() || 'Dec 16';
  const shortLocation = body.location.split('•')[0]?.trim() || 'Local Cinema';
  const monthKey = shortDate.startsWith('Nov') ? 'Nov 2026' : 'Dec 2026';
  const now = Date.now();

  const existing = await c.env.DB.prepare(
    'SELECT id FROM movies WHERE user_id = ? AND lower(title) = lower(?)',
  )
    .bind(user.id, title)
    .first<{ id: string }>();

  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `movie-${now}`;
  const mediaId = existing ? existing.id : slug;

  if (existing) {
    await c.env.DB.prepare(
      `UPDATE movies
       SET user_rating = ?, status = 'watched', watched_date_short = ?,
           runtime = ?, genres_json = ?
       WHERE user_id = ? AND id = ?`,
    )
      .bind(
        body.rating,
        shortDate,
        body.runtime || '2h 05min',
        JSON.stringify(body.genres?.length ? body.genres : ['Sci-Fi']),
        user.id,
        mediaId,
      )
      .run();
  } else {
    const defaultCast: CastMember[] = [
      { id: 'nc1', name: 'Julian Vance', role: 'Lead', avatar: ARTWORK.cast1 },
      { id: 'nc2', name: 'Elena Rostova', role: 'Co-Star', avatar: ARTWORK.cast2 },
    ];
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
        `${shortDate}, ${body.releaseYear || '2026'}`,
        body.releaseYear || '2026',
        body.runtime || '2h 05min',
        JSON.stringify(body.genres?.length ? body.genres : ['Sci-Fi']),
        'PG-13',
        Number((body.rating * 1.8).toFixed(1)),
        '12K votes',
        body.rating,
        'watched',
        shortDate,
        storedPhotoUrl,
        storedPhotoUrl,
        body.note?.trim() ||
          'Logged directly to your Salista cinema diary with a personal watch-night photo.',
        JSON.stringify(defaultCast),
        now,
      )
      .run();
  }

  const memoryId = `mem-${crypto.randomUUID()}`;
  const fullWatchedAt = body.watchedAtLabel.includes('2026')
    ? body.watchedAtLabel
    : `${shortDate}, 2026 • ${body.watchedAtLabel.split('•')[1]?.trim() || '8:30 PM'}`;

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
      body.location?.trim() || 'Century Cinema',
      shortLocation,
      body.rating,
      storedPhotoUrl,
      body.note?.trim() || 'Memorable screening saved to Salista.',
      now,
    )
    .run();

  await c.env.DB.prepare(
    'DELETE FROM watchlist WHERE user_id = ? AND lower(title) = lower(?)',
  )
    .bind(user.id, title)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ mediaId, state }, 201);
});

// Update movie rating
app.patch('/api/movies/:id/rating', async (c) => {
  const user = await requireActiveUser(c);
  const movieId = c.req.param('id');
  const body = await c.req.json<{ rating: number }>();
  const rating = Math.max(1, Math.min(5, Number(body.rating)));

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE movies SET user_rating = ? WHERE user_id = ? AND id = ?',
    ).bind(rating, user.id, movieId),
    c.env.DB.prepare(
      'UPDATE watch_memories SET rating = ? WHERE user_id = ? AND media_id = ?',
    ).bind(rating, user.id, movieId),
  ]);

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

// Update watch photo for a movie (uploads to R2 if base64)
app.patch('/api/movies/:id/photo', async (c) => {
  const user = await requireActiveUser(c);
  const movieId = c.req.param('id');
  const body = await c.req.json<{ photoUrl: string }>();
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

    if (movie) {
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
          movie.title,
          null,
          movie.media_type,
          'Dec 16, 2026 • 8:00 PM',
          'Dec 16',
          'Dec 2026',
          'Alamo IMAX',
          'Alamo IMAX',
          movie.user_rating ?? 4.5,
          storedPhotoUrl,
          'Updated watch-time photo captured right from the screening.',
          Date.now(),
        )
        .run();
    }
  }

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ photoUrl: storedPhotoUrl, state });
});

// Toggle episode watched state
app.patch('/api/series/:seriesId/episodes/:episodeId/toggle', async (c) => {
  const user = await requireActiveUser(c);
  const seriesId = c.req.param('seriesId');
  const episodeId = c.req.param('episodeId');

  const ep = await c.env.DB.prepare(
    'SELECT watched FROM episodes WHERE user_id = ? AND series_id = ? AND id = ?',
  )
    .bind(user.id, seriesId, episodeId)
    .first<{ watched: number }>();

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

// Toggle series watching <-> watched
app.patch('/api/series/:seriesId/status', async (c) => {
  const user = await requireActiveUser(c);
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
      : Math.max(1, show.watched_episodes - 1);

  await c.env.DB.prepare(
    'UPDATE series SET status = ?, watched_episodes = ?, updated_at = ? WHERE user_id = ? AND id = ?',
  )
    .bind(nextStatus, nextWatched, Date.now(), user.id, seriesId)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

// Watchlist: Add
app.post('/api/watchlist', async (c) => {
  const user = await requireActiveUser(c);
  const body = await c.req.json<{
    title: string;
    mediaType: MediaType;
    runtimeOrEps: string;
    genre: string;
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
      null,
      null,
      title,
      mediaType,
      mediaType === 'anime'
        ? 'Anime • Plot Guide'
        : mediaType === 'series'
          ? 'TV Show • Saved'
          : 'Movie • Saved',
      body.runtimeOrEps?.trim() || (mediaType === 'movie' ? '2h 00m' : '12 Eps'),
      body.genre?.trim() || 'Sci-Fi • 8.2',
      mediaType === 'movie' ? 'log' : 'start',
      mediaType === 'anime'
        ? ARTWORK.astralBladePoster
        : mediaType === 'series'
          ? ARTWORK.neonPrecinctPoster
          : ARTWORK.glassMeridianPoster,
      Date.now(),
    )
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state }, 201);
});

// Watchlist: Delete
app.delete('/api/watchlist/:id', async (c) => {
  const user = await requireActiveUser(c);
  const id = c.req.param('id');

  await c.env.DB.prepare('DELETE FROM watchlist WHERE user_id = ? AND id = ?')
    .bind(user.id, id)
    .run();

  const state = await loadUserState(c.env.DB, user, true);
  return c.json({ state });
});

// Fallback for SPA static assets when Worker receives non-API routes
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

export default app;
