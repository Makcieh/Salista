import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { createTestWorker, migrate } from './worker-fixture.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Run every assertion in both modes. Use a phase number or "all" for strict acceptance.
const target = process.argv[2];
if (target && !/^(?:[0-5]|all)$/.test(target)) {
  throw new Error('Choose a phase from 0 to 5, or all');
}
function check(phase, title, run) {
  if (!target || target === String(phase) || target === 'all') {
    test('Phase ' + phase + ' - ' + title, run);
  }
}

let worker;
let script;
before(async () => {
  ({ worker, script } = await createTestWorker());
});
after(async () => worker?.dispose());

async function api(path, { method = 'GET', cookie = '', body, status = 200 } = {}) {
  const result = await worker.dispatchFetch('https://salista.test/api/' + path, {
    method, headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.ok([status].flat().includes(result.status), method + ' ' + path + ' returned ' + result.status);
  return { ...await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0] };
}

const credentials = name => ({ name, email: name + '@example.test', password: 'LocalFixture123!' });
async function register(name) {
  const { cookie } = await api('auth/signup', {
    method: 'POST', body: credentials(name), status: 201,
  });
  assert.ok(cookie);
  return cookie;
}

check(0, 'migrated D1 responds to health and bootstrap', async () => {
  const health = await api('health');
  assert.equal(health.ok, true);
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  assert.equal(health.version, version);
  assert.ok((await readFile('android/app/build.gradle','utf8')).includes('versionName "' + version + '"'));
  assert.equal((await api('bootstrap')).state.user.isAuthenticated, false);
});

check(0, 'upgrading a populated database preserves manual items and the newest catalog match', async () => {
  const db = await worker.getD1Database('UPGRADE');
  await migrate(db, 'original');
  await db.prepare("INSERT INTO users(id,name,email,password_hash,avatar_url,created_at) VALUES('u','Test','u@example.test','','',1)").run();
  for (const [id, media, series] of [['a','film',null],['b','film',null],['c',null,null],['d',null,null],['e',null,'show'],['f',null,'show']]) {
    await db.prepare(`INSERT INTO watchlist
      (id,user_id,media_id,series_id,title,media_type,badge_label,meta_primary,meta_secondary,poster_url,created_at)
      VALUES(?,'u',?,?,'Test','movie','','','','',?)`).bind(id, media, series, id.charCodeAt(0)).run();
  }
  await db.prepare(`INSERT INTO watch_memories
    (id,user_id,media_id,title,media_type,watched_at_label,short_date,month_key,location,short_location,rating,photo_url,note,created_at)
    VALUES('memory','u','film','Test','movie','Dec 24','Dec 24','Dec 2024','Home','Home',5,'','Legacy',1)`).run();
  await db.prepare(`INSERT INTO series
    (id,user_id,title,format_label,season_label,season_full_label,status,total_episodes,watched_episodes,poster_url,backdrop_url,counts_json,updated_at)
    VALUES('s','u','Test','TV','S1','Season 1','watched',3,3,'','','{}',1)`).run();
  await db.prepare(`INSERT INTO episodes
    (id,series_id,user_id,code,episode_number,title,classification,runtime,notes,watched)
    VALUES('ep','s','u','E1',1,'Pilot','canon','25m','',0)`).run();
  await migrate(db, 'upgrade');
  const memory = await db.prepare("SELECT watched_at_label, watched_local, location FROM watch_memories WHERE id='memory'").first();
  assert.deepEqual(memory, { watched_at_label: 'Dec 24', watched_local: null, location: 'Home' });
  const earlier = await db.prepare("SELECT media_id, month_key, rating FROM watch_memories WHERE completion_poster IS NOT NULL").all();
  assert.deepEqual(earlier.results, [{media_id: 's', month_key: 'Earlier', rating: 0}]);
  const progress = await db.prepare(`SELECT watched_through, watched FROM series s JOIN episodes e
    ON e.series_id = s.id AND e.user_id = s.user_id WHERE s.id = 's'`).first();
  assert.deepEqual(progress, { watched_through: 3, watched: 1 });
  const result = await db.prepare('SELECT id FROM watchlist WHERE user_id = ? ORDER BY id').bind('u').all();
  assert.deepEqual(result.results.map(row => row.id), ['b','c','d','f']);
  assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results, []);
});

check(1, 'guest cannot save and a signed-out session stays signed out', async () => {
  const guest = await api('auth/demo', { method: 'POST' });
  assert.ok(guest.cookie);
  await api('watchlist', { cookie: guest.cookie, method: 'POST', body: entry, status: 403 });
  const cookie = await register('session');
  assert.equal((await api('bootstrap', { cookie })).state.user.isAuthenticated, true);
  await api('auth/signout', { cookie, method: 'POST' });
  assert.equal((await api('bootstrap', { cookie })).state.user.isAuthenticated, false);
  const login = await api('auth/signin', { method: 'POST', body: credentials('session') });
  assert.equal(login.state.user.email, credentials('session').email);
});

check(1, 'offline sign-in and sign-up report failure', async t => {
  const vite = await createServer({
    configFile: false, envFile: false, server: { middlewareMode: true, hmr: false, watch: null },
    esbuild: { jsx: 'automatic' }, optimizeDeps: { noDiscovery: true },
  });
  try {
    const { SalistaProvider, useSalista } = await vite.ssrLoadModule('/src/store/SalistaContext.tsx');
    let actions;
    function Probe() {
      actions = useSalista();
      return null;
    }
    renderToStaticMarkup(createElement(SalistaProvider, null, createElement(Probe)));
    t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Offline'); });
    const { name, email, password } = credentials('offline');
    const login = await actions.signIn(email, password);
    const signup = await actions.signUp(name, email, password);
    assert.ok(login.error && signup.error);
    assert.deepEqual([login.ok, signup.ok], [false, false]);
  } finally {
    await vite.close();
  }
});

check(1, 'reset does not claim delivery without a mail service', async () => {
  const res = await api('auth/forgot-password', {
    method: 'POST', body: { email: 'reset@example.test' }, status: 503,
  });
  assert.match(res.error, /unavailable/);
});

const entry = { mediaId: 'film-1', title: 'Example', mediaType: 'movie', runtimeOrEps: '95m', genre: 'Drama' };
const screening = {
  ...entry, releaseYear: '2000', runtime: '95m', genres: ['Drama'], rating: 4,
  photoUrl: '', watchedAtLabel: 'Jan 02, 2001 • 6:00 PM', location: 'Home', note: '',
};
const log = (cookie, patch) => api('screenings', {
  method: 'POST', cookie, body: { ...screening, ...patch }, status: 201,
});

check(2, 'logging removes the matching watchlist entry and deletion removes its memory', async () => {
  const cookie = await register('library');
  await api('watchlist', { cookie, method: 'POST', body: entry, status: 201 });
  await log(cookie);
  const { state } = await api('bootstrap', { cookie });
  assert.deepEqual([state.watchlist.length, state.movies.length, state.memories.length], [0, 1, 1]);
  const removed = await api('movies/film-1', { cookie, method: 'DELETE' });
  assert.deepEqual([removed.state.movies, removed.state.memories], [[], []]);
});

check(2, 'saving a catalog item twice leaves one watchlist entry', async () => {
  const cookie = await register('watchlist');
  for (let i = 0; i < 2; i++) {
    await api('watchlist', { cookie, method: 'POST', body: entry, status: [200, 201] });
  }
  const { state } = await api('bootstrap', { cookie });
  assert.equal(state.watchlist.length, 1);
});

check(2, 'different catalog IDs with the same title stay separate', async () => {
  const cookie = await register('remakes');
  await log(cookie);
  await log(cookie, { mediaId: 'film-2', releaseYear: '2020' });
  const { state } = await api('bootstrap', { cookie });
  assert.deepEqual(state.movies.map(movie => movie.id).sort(), ['film-1', 'film-2']);
});

check(2, 'request retries, rewatches and manual entries keep distinct identities', async () => {
  const cookie = await register('retries');
  const first = await log(cookie, { requestId: 'first' });
  const retry = await log(cookie, { requestId: 'first' });
  assert.equal(retry.mediaId, first.mediaId);
  assert.equal(retry.state.memories.length, 1);
  const repeat = await log(cookie, { requestId: 'second' });
  assert.equal(repeat.state.memories.length, 2);
  assert.equal(repeat.state.movies.length, 1);
  const manual = await log(cookie, { mediaId: undefined });
  assert.notEqual(manual.mediaId, first.mediaId);
  assert.equal(manual.state.movies.length, 2);
});

check(2, 'personal ratings use tenths and reject invalid entries without changing the score', async () => {
  const cookie = await register('rating-tenths');
  const saved = await log(cookie, {rating:4.3});
  const memoryId = saved.state.memories[0].id;
  assert.equal(saved.state.movies[0].userRating,4.3);
  assert.equal(saved.state.memories[0].rating,4.3);
  const rate = (rating, status = 200) => api('movies/film-1/rating',
    {cookie,method:'PATCH',body:{rating},status});
  const edit = (rating, status = 200) => api('memories/' + memoryId,
    {cookie,method:'PATCH',body:{rating,note:'Updated'},status});
  assert.equal((await rate(1)).state.memories[0].rating,1);
  assert.equal((await rate(4.7)).state.memories[0].rating,4.7);
  for (const value of [0.9, 3.55, 5.1, null, '4.7']) {
    await api('screenings',{cookie,method:'POST',body:{...screening,rating:value},status:400});
    await rate(value,400);
    await edit(value,400);
  }
  assert.equal((await api('bootstrap',{cookie})).state.movies[0].userRating,4.7);
  assert.equal((await edit(0)).state.movies[0].userRating,undefined);
  assert.equal((await edit(3.6)).state.movies[0].userRating,3.6);
  const restored = (await api('bootstrap',{cookie})).state;
  assert.deepEqual(restored.memories.map(m=>m.rating),[3.6]);
});

check(2, 'movie ratings and memory edits keep earlier viewings independent', async () => {
  const cookie = await register('movie-rewatch');
  await log(cookie, {watchedLocal:'2026-01-03T21:00', rating:2, note:'First night'});
  await log(cookie, {watchedLocal:'2026-02-04T20:30', rating:4});
  const result = await api('movies/film-1/rating', {cookie,method:'PATCH',body:{rating:5}});
  const [latest, first] = result.state.memories;
  assert.equal(latest.rating, 5);
  assert.equal(first.rating, 2);
  await api('memories/' + first.id, {cookie,method:'PATCH',body:{note:'First night',rating:3}});
  const reviewed = (await api('bootstrap',{cookie})).state;
  assert.equal(reviewed.movies[0].userRating, 5);
  assert.deepEqual(reviewed.memories.map(m => m.rating), [5,3]);
  const edited = await api('memories/' + latest.id, {cookie,method:'PATCH',body:{note:'Rewatch',rating:4}});
  assert.equal(edited.state.movies[0].userRating, 4);
  assert.equal(edited.state.memories[1].note,'First night');
});

check(2, 'watchlists are independent across users, types and same-title releases', async () => {
  const a = await register('queue-a');
  const b = await register('queue-b');
  for (const cookie of [a,b]) {
    for (const body of [entry, { ...entry, mediaId: 'film-2' },
        ...Array(2).fill({ ...entry, mediaType: 'series', mediaId: undefined, seriesId: 'show' })]) {
      await api('watchlist', { method: 'POST', cookie, body, status: 201 });
    }
  }
  const result = await log(a);
  assert.equal(result.state.watchlist.length, 2);
  assert.equal((await api('bootstrap', {cookie: b})).state.watchlist.length, 3);
});

check(2, 'an interrupted memory insert rolls back the movie and queue changes', async () => {
  const cookie = await register('interrupted');
  await api('watchlist', {cookie, body: entry, method: 'POST', status: 201});
  const db = await worker.getD1Database('DB');
  await db.prepare(`CREATE TRIGGER interrupt_memory BEFORE INSERT ON watch_memories
    BEGIN SELECT RAISE(ABORT, 'fixture interruption'); END`).run();
  try {
    const result = await worker.dispatchFetch('https://salista.test/api/screenings', {
      method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(screening),
    });
    assert.equal(result.status, 500);
    const { state } = await api('bootstrap', {cookie});
    assert.deepEqual([state.movies.length, state.memories.length, state.watchlist.length], [0,0,1]);
  } finally {
    await db.prepare('DROP TRIGGER interrupt_memory').run();
  }
});

check(3, 'a supplied photo, location and note survive a reload with location enabled', async () => {
  const cookie = await register('diary');
  const photoUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  await log(cookie, { photoUrl, note: 'Opening night' });
  const { state } = await api('bootstrap', { cookie });
  const memory = state.memories[0];
  assert.deepEqual([memory.photoUrl, memory.location, memory.note], [photoUrl, 'Home', 'Opening night']);
});

check(3, 'location opt-out leaves both location fields empty', async () => {
  const cookie = await register('location');
  const profile = await api('profile', { cookie, method: 'PATCH', body: { saveWatchLocation: false } });
  assert.equal(profile.state.user.saveWatchLocation, false);
  const { state } = await log(cookie);
  const memory = state.memories[0];
  assert.deepEqual([memory.location, memory.shortLocation], ['', '']);
});

check(3, 'a poster alone does not count as a personal photo', async () => {
  const cookie = await register('poster');
  const { state } = await log(cookie, { posterUrl: 'https://example.test/poster.jpg' });
  assert.equal(state.memories[0].photoUrl, '');
});

check(3, 'a backdated memory appears in the watched month', async () => {
  const cookie = await register('timeline');
  const { state } = await log(cookie);
  assert.equal(state.memories[0].monthKey, 'Jan 2001');
});

check(3, 'local midnight, month ordering and invalid dates', async () => {
  const cookie = await register('midnight');
  await log(cookie, {watchedLocal: '2024-03-01T00:01'});
  await log(cookie, {watchedLocal: '2024-02-29T23:59'});
  await api('screenings', {cookie, method: 'POST', body: {...screening, watchedLocal: '2023-02-29T23:59'}, status: 400});
  const { state } = await api('bootstrap', {cookie});
  assert.deepEqual(state.memories.map(m => m.monthKey), ['Mar 2024', 'Feb 2024']);
  assert.equal(state.memories[0].watchedLocal, '2024-03-01T00:01');
  assert.match(state.memories[0].watchedAtLabel, /Mar 01, 2024/);
});

check(3, 'oversized inline images fail without a partial entry', async () => {
  const cookie = await register('oversize');
  const body = { ...screening, photoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(1500000) };
  const response = await api('screenings', { cookie, method: 'POST', body, status: 400 });
  assert.match(response.error, /too large/);
  assert.equal((await api('bootstrap', {cookie})).state.movies.length, 0);
});

check(3, 'optional R2 images are private and removed on replacement and deletion', async () => {
  const storage = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: '2025-05-01', cf: false,
    d1Databases: ['DB'], r2Buckets: ['PHOTOS'],
  }));
  try {
    await migrate(await storage.getD1Database('DB'));
    const request = (path, cookie = '', method = 'GET', body) =>
      storage.dispatchFetch('https://salista.test' + path, {
        method, headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
    const owner = await request('/api/auth/signup', '', 'POST', credentials('r2'));
    const cookie = owner.headers.get('set-cookie').split(';')[0];
    const photoUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const logged = await request('/api/screenings', cookie, 'POST', { ...screening, photoUrl });
    const memory = (await logged.json()).state.memories[0];
    const original = await request(memory.photoUrl, cookie);
    assert.equal(original.status, 200);
    assert.match(original.headers.get('cache-control'), /private/);
    assert.equal((await request(memory.photoUrl)).status, 404);
    const replaced = await request('/api/movies/film-1/photo', cookie, 'PATCH', {photoUrl});
    const replacement = (await replaced.json()).photoUrl;
    assert.equal((await request(memory.photoUrl, cookie)).status, 404);
    assert.equal((await request(replacement, cookie)).status, 200);
    await request('/api/memories/' + memory.id, cookie, 'DELETE');
    assert.equal((await request(replacement, cookie)).status, 404);
  } finally {
    await storage.dispose();
  }
});

check(4, 'an unavailable TV guide returns a readable error', async () => {
  const response = await api('catalog/series/tvmaze-2', { status: 503 });
  assert.match(response.error, /temporarily unavailable/);
  await api('catalog/series/tvmaze-3', {status: 404});
});

check(4, 'mock TV guide supports episode checks and preserves them on refresh', async () => {
  const cookie = await register('tracking');
  const { series } = await api('catalog/series/tvmaze-1');
  assert.equal(series.episodes[1].classification, 'recap');
  await api('series/tvmaze-1/episodes/tvmaze-1-ep-10/toggle', { method: 'PATCH', cookie, body: { series } });
  const { state } = await api('bootstrap', { cookie });
  assert.equal(state.series[0].episodes[0].watched, true);
  assert.equal(state.series[0].watchedEpisodes, 1);
});

check(4, 'marking a complete two-episode series watched agrees with its checkboxes', async () => {
  const cookie = await register('completion');
  const { series } = await api('catalog/series/tvmaze-1');
  await api('series/track', { method: 'POST', cookie, body: { series }, status: 201 });
  await api('series/tvmaze-1/status', { method: 'PATCH', cookie });
  const { state } = await api('bootstrap', { cookie });
  const tracked = state.series[0];
  assert.equal(tracked.status, 'watched');
  assert.equal(tracked.watchedEpisodes, 2);
  assert.equal(tracked.episodes.filter(ep => ep.watched).length, 2);
});

check(4, 'completion covers unloaded seasons, unchecking keeps other checks, rewatch starts at zero', async () => {
  const cookie = await register('seasons');
  const first = (await api('catalog/series/tvmaze-4')).series;
  const second = (await api('catalog/series/tvmaze-4?season=2')).series;
  assert.equal(second.episodes[0].episodeNumber, 3);
  await api('series/track', {cookie, method: 'POST', body: {series: first}, status: 201});
  const status = () => api('series/tvmaze-4/status', {method: 'PATCH', cookie});
  const toggle = () => api('series/tvmaze-4/episodes/tvmaze-4-ep-12/toggle',
    { method: 'PATCH', cookie, body: {series: second} });
  assert.equal((await status()).state.series[0].watchedThrough, 3);
  const reopened = (await toggle()).state.series[0];
  assert.equal(reopened.status, 'watching');
  assert.equal(reopened.watchedEpisodes, 2);
  assert.deepEqual(reopened.episodes.map(ep => ep.watched), [true, true, false]);
  assert.equal((await toggle()).state.series[0].status, 'watched');
  await status();
  const reset = (await api('bootstrap', {cookie})).state.series[0];
  assert.equal(reset.watchedEpisodes, 0);
  assert.equal(reset.watchedThrough, 0);
  assert.equal(reset.status, 'watching');
  assert.ok(reset.episodes.every(ep => !ep.watched));
});

check(4, 'missing AI and partial cache never claim full coverage', async () => {
  const cookie = await register('guide');
  await api('catalog/series/tvmaze-4/ai-classify', {cookie, method: 'POST', body: {}, status: 503});
  const db = await worker.getD1Database('DB');
  await db.prepare(`INSERT INTO ai_episode_cache VALUES ('tvmaze-4',1,'mixed','Test','fixture',1)`).run();
  const guide = await api('catalog/series/tvmaze-4');
  assert.equal(guide.aiVerifiedCount, 1);
  assert.equal(guide.aiVerified, false);
  assert.equal(guide.series.episodes[0].classification, 'mixed');
  const other = await api('catalog/series/tvmaze-4?season=2');
  assert.equal(other.aiVerifiedCount, 0);
  assert.equal(other.aiVerified, false);
});

check(5, 'Worker accepts a credentialed Capacitor preflight for profile updates', async () => {
  const origin = 'https://localhost';
  const response = await worker.dispatchFetch('https://salista.test/api/profile', {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  assert.ok(response.ok);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('access-control-allow-methods'), /PATCH/);
});

check(5, 'relative private photos resolve against the native API without changing catalog artwork', async () => {
  const vite = await createServer({
    configFile: false, envFile: false, server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: {noDiscovery: true},
  });
  try {
    const { mediaUrl } = await vite.ssrLoadModule('/src/lib/api.ts');
    const base = 'https://test.example';
    const photo = '/api/photos/user/test.jpg';
    assert.equal(mediaUrl(photo, base), base + photo);
    assert.equal(mediaUrl(photo, ''), photo);
    assert.equal(mediaUrl('/icon.png', base), '/icon.png');
    assert.equal(mediaUrl('https://catalog.example/cover.jpg', base), 'https://catalog.example/cover.jpg');
  } finally {
    await vite.close();
  }
});

check(4, 'a completed series creates one local-time memory per watch-through, including unloaded episodes', async () => {
  const cookie = await register('completion-diary');
  const {series} = await api('catalog/series/tvmaze-4');
  const local = '2026-02-01T00:15';
  const mark = () => api('series/tvmaze-4/status', {cookie, method:'PATCH', body:{watchedLocal:local}});
  await api('series/track', {cookie, method:'POST', body:{series}, status:201});
  const finished = (await mark()).state;
  assert.equal(finished.movies.length, 0);
  assert.equal(finished.memories.length, 1);
  const [memory] = finished.memories;
  assert.equal(memory.mediaType, 'series');
  assert.equal(memory.watchedLocal, local);
  assert.equal(memory.monthKey, 'Feb 2026');
  assert.equal(memory.rating, 0);
  assert.equal(memory.photoUrl, '');
  assert.equal(memory.id, finished.series[0].completionMemoryId);
  const changes = {rating:4, note:'A great finale', photoUrl:'data:image/png;base64,AQID'};
  const path = 'memories/' + memory.id;
  await api(path, {cookie:await register('different-keeper'), method:'PATCH', body:changes, status:404});
  await api(path, {cookie, method:'PATCH', body:{...changes, rating:9}, status:400});
  await api(path, {cookie, method:'PATCH', body:changes});
  const rewatch = (await mark()).state;
  assert.equal(rewatch.memories[0].photoUrl, changes.photoUrl);
  assert.equal(rewatch.memories[0].note, changes.note);
  assert.equal(rewatch.series[0].completionMemoryId, undefined);
  const again = (await mark()).state;
  assert.equal(again.memories.length, 2);
  assert.notEqual(again.series[0].completionMemoryId, memory.id);
  await api('series/tvmaze-4', {cookie, method:'DELETE'});
  assert.equal((await api('bootstrap',{cookie})).state.memories.length, 2);
});

check(4, 'checking the last anime episode saves a memory, undo only discards a blank entry', async () => {
  const cookie = await register('anime-finish');
  const {series} = await api('catalog/series/tvmaze-1');
  Object.assign(series,{id:'kitsu-9',title:'Sunrise',mediaType:'anime',posterUrl:'https://example.test/cover.jpg'});
  const toggle = i => api('series/kitsu-9/episodes/' + series.episodes[i].id + '/toggle',
    {cookie, method:'PATCH', body:{series,watchedLocal:'2026-01-02T22:11'}});
  assert.deepEqual((await toggle(0)).state.memories, []);
  const {state} = await toggle(1);
  assert.equal(state.memories[0].mediaType,'anime');
  assert.equal(state.memories[0].completionPoster,series.posterUrl);
  assert.deepEqual((await toggle(1)).state.memories, []);
  const [memory] = (await toggle(1)).state.memories;
  await api('memories/' + memory.id, {cookie,method:'PATCH',body:{note:'Encore!',rating:5}});
  assert.equal((await toggle(1)).state.memories[0].note,'Encore!');
  const restored = (await toggle(1)).state;
  assert.deepEqual(restored.memories.map(m=>m.id),[memory.id]);
  await api('memories/' + memory.id, {cookie,method:'DELETE'});
  const after = (await api('bootstrap',{cookie})).state;
  assert.equal(after.series[0].status,'watched');
  assert.deepEqual(after.memories,[]);
});
