import { test, expect } from '@playwright/test';

function diary(name = 'Ari') {
  return {
    user: {
      name, email: name.toLowerCase() + '@example.test', handle: name.toLowerCase(),
      isAuthenticated: true, isGuest: false, saveWatchLocation: true, watcherType: 'plot',
      bio: '', avatarUrl: '', memberSince: '2026',
    },
    movies: [], memories: [], watchlist: [], series: [],
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/bootstrap') return route.fulfill({ json: { state: diary() } });
    if (url.pathname.startsWith('/api/catalog/')) return route.fulfill({ json: { results: [] } });
    return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
  });
});

test('offline and HTML responses keep the form open, late bootstrap cannot switch accounts', async ({page}) => {
  const bootstrap = Promise.withResolvers();
  await page.addInitScript(state => localStorage.setItem('salista_app_state_v2', JSON.stringify(state)), diary('Previous'));
  await page.route('**/api/bootstrap', async route => {
    await bootstrap.promise;
    await route.fulfill({ json: { state: diary('Previous') } });
  });
  let attempts = 0;
  await page.route('**/api/auth/signin', route => {
    attempts++;
    if (attempts === 1) return route.abort();
    if (attempts === 2) return route.fulfill({ contentType: 'text/html', body: '<html/>' });
    return route.fulfill({ json: { state: diary() } });
  });
  await page.goto('/signin');
  const submit = page.locator('button[type=submit]');
  await page.locator('#signin-email').fill('ari@example.test');
  await page.locator('#signin-password').fill('example');
  for (let i = 0; i < 2; i++) {
    await submit.click();
    await expect(page.getByText(/Unable to connect/)).toBeVisible();
    await expect(page.locator('#signin-email')).toHaveValue('ari@example.test');
    await expect(submit).toBeEnabled();
  }
  await submit.click();
  await expect(page).toHaveURL(/\/home$/);
  const loaded = page.waitForResponse('**/api/bootstrap');
  bootstrap.resolve();
  await (await loaded).finished();
  await expect(page.getByText('Ari', {exact: true})).toBeVisible();
  await expect(page.getByText('Previous')).toHaveCount(0);
});

test('password recovery gives an honest unavailable state', async ({page}) => {
  await page.goto('/forgot-password');
  await expect(page.getByText(/currently unavailable/)).toBeVisible();
  await expect(page.getByRole('button', {name: /send reset/i})).toHaveCount(0);
});

test('a failed screening preserves the draft and only navigates after confirmation', async ({page}) => {
  const sends = [];
  await page.route('**/api/screenings', route => {
    sends.push(route.request().postDataJSON());
    if (sends.length === 1) return route.fulfill({status: 503, json: { error: 'Retry save' }});
    const state = diary();
    state.movies = [{...sends[1], id: 'confirmed', cast: [], overallRating: 8, status: 'watched'}];
    return route.fulfill({json: {mediaId: 'confirmed', state}});
  });
  await page.goto('/add-movie');
  await page.locator('#movie-title').fill('Independent movie');
  await page.locator('#memory-note').fill('My draft');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toContainText('Retry save');
  await expect(page.locator('#memory-note')).toHaveValue('My draft');
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/movie\/confirmed$/);
  expect(sends[0].requestId).toBeTruthy();
  expect(sends[1].requestId).toEqual(sends[0].requestId);
  expect(sends[1].mediaId).toBeUndefined();
});

test('pending profile saves run in order and stale replies cannot restore a signed-out diary', async ({page}) => {
  const sends = [];
  const pending = Promise.withResolvers();
  const last = Promise.withResolvers();
  await page.route('**/api/auth/signout', route => route.fulfill({json: {ok: true}}));
  await page.route('**/api/profile', async route => {
    sends.push(route.request().postDataJSON());
    const state = diary();
    if (sends.length === 1) await pending.promise;
    else await last.promise;
    Object.assign(state.user, ...sends);
    await route.fulfill({json: {state}});
  });
  await page.goto('/profile');
  await expect(page.getByText('Ari', {exact: true})).toBeVisible();
  await page.getByRole('switch').first().click();
  await page.getByRole('switch').last().click();
  await expect.poll(() => sends.length).toBe(1);
  pending.resolve();
  await expect.poll(() => sends.length).toBe(2);
  await page.getByRole('button', {name: 'Sign out'}).click();
  await expect(page).toHaveURL(/\/$/);
  const reply = page.waitForResponse('**/api/profile');
  last.resolve();
  await (await reply).finished();
  await page.goBack();
  await expect(page.getByText('Ari', {exact: true})).toHaveCount(0);
  await expect(page.getByText(/Guest preview/)).toBeVisible();
});

test('local date and photo upload respect the location preference', async ({page}) => {
  const state = diary();
  state.user.saveWatchLocation = false;
  await page.route('**/api/bootstrap', route => route.fulfill({json: {state}}));
  await page.goto('/add-movie');
  await page.locator('#movie-title').fill('Opening night');
  await expect(page.locator('#watch-location')).toHaveCount(0);
  await page.locator('#when-watched').fill('2024-03-01T00:01');
  await page.locator('input[type=file]').setInputFiles('public/favicon.png');
  await expect(page.getByAltText('Your watch-time photo')).toBeVisible();
  const sent = page.waitForRequest('**/api/screenings');
  await page.locator('button[type=submit]').click();
  const body = (await sent).postDataJSON();
  expect(body.location).toBe('');
  expect(body.watchedLocal).toBe('2024-03-01T00:01');
  expect(body.photoUrl).toMatch(/^data:image\/jpeg;base64,/);
});

test('mobile signup, diary, tracker, reload and sign-out with the real local Worker', async ({page}) => {
  test.setTimeout(60000);
  const { createTestWorker } = await import('./worker-fixture.mjs');
  const { worker } = await createTestWorker();
  try {
    await page.route('**/api/**', async route => {
      const request = route.request();
      const response = await worker.dispatchFetch(request.url(), {
        method: request.method(),
        headers: { cookie: await request.headerValue('cookie') || '', 'Content-Type': 'application/json' },
        body: request.postData() ?? undefined,
      });
      const headers = Object.fromEntries(response.headers);
      delete headers['content-encoding'];
      delete headers['content-length'];
      await route.fulfill({ status: response.status, headers, body: await response.text() });
    });
    await page.goto('/signup');
    await page.locator('#signup-name').fill('Test Viewer');
    await page.locator('#signup-email').fill('viewer@example.test');
    await page.locator('#signup-password').fill('ExampleOnly123!');
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByRole('button',{name:'Next'}).click();
    await page.getByRole('button',{name:'Next'}).click();
    await page.getByRole('button',{name:'Open dashboard'}).click();
    await expect(page.getByRole('heading',{name:'Your dashboard'})).toBeVisible();
    await page.getByRole('button', {name: 'Add Movie'}).first().click();
    await page.locator('#movie-title').fill('A December Night');
    const rating = page.getByRole('spinbutton', {name:'Rating out of 5'});
    await rating.fill('4.3');
    await rating.press('Tab');
    await expect(rating).toHaveValue('4.3');
    await page.locator('#when-watched').fill('2025-12-01T00:01');
    await page.locator('input[type=file]').setInputFiles('public/favicon.png');
    await expect(page.getByAltText('Your watch-time photo')).toBeVisible();
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(/\/movie\/manual-/);
    await page.reload();
    await expect(page.getByAltText('Watch photo for A December Night')).toBeVisible();
    await expect(rating).toHaveValue('4.3');
    await rating.fill('4.7');
    await rating.press('Enter');
    await expect(page.getByText('4.7', {exact:true})).toBeVisible();
    await page.reload();
    await expect(rating).toHaveValue('4.7');
    await page.goto('/tracker');
    await page.getByRole('button', {name:'Movies', exact:true}).click();
    await expect(page.getByRole('button', {name:'Watched (1)', exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByText('A December Night', {exact:true})).toBeVisible();
    await expect(page.getByText('4.7/5')).toBeVisible();
    await page.getByRole('link', {name:'View memory'}).click();
    await expect(page.getByAltText('Watch photo for A December Night')).toBeVisible();
    await page.goto('/profile');
    await expect(page.getByRole('link', {name: '1 Photos'})).toBeVisible();
    await page.getByRole('link', {name: '1 Photos'}).click();
    await page.getByRole('button', {name: 'Dec 2025'}).click();
    await expect(page.getByText('A December Night', {exact: true})).toBeVisible();
    await page.goto('/episode-guide/tvmaze-4');
    await page.getByRole('button', {name: 'Track Series'}).click();
    await expect(page.getByRole('button', {name: 'Tracking'})).toBeVisible();
    await page.goto('/tracker');
    await page.getByRole('button', {name: 'Mark Watched'}).click();
    await page.getByRole('button', {name: 'Watched (2)', exact: true}).click();
    await page.getByRole('button', {name: 'TV Shows'}).click();
    await expect(page.getByText('A December Night', {exact:true})).toHaveCount(0);
    await page.getByRole('link', {name:'View memory'}).click();
    await expect(page.getByRole('heading', {name:'Sample TV'})).toBeVisible();
    await page.getByRole('button', {name:'Edit memory'}).click();
    await page.getByRole('textbox', {name:'Memory note'}).fill('Watched the finale at home.');
    await page.getByRole('button', {name:'Rate 4 out of 5 stars'}).click();
    await page.getByRole('button', {name:'Increase rating by 0.1'}).click();
    await expect(rating).toHaveValue('4.1');
    await page.locator('input[type=file]').setInputFiles('public/favicon.png');
    await expect(page.getByAltText('Watch photo for Sample TV')).toBeVisible();
    await page.getByRole('button', {name:'Save memory'}).click();
    await expect(page.getByText('Watched the finale at home.')).toBeVisible();
    await page.goto('/library');
    await page.reload();
    await expect(page.getByText('Watched the finale at home.')).toBeVisible();
    await expect(page.getByText('4.1', {exact:true})).toBeVisible();
    await page.getByRole('button', {name:'Movies',exact:true}).click();
    await expect(page.getByText('Sample TV',{exact:true})).toHaveCount(0);
    await expect(page.getByText('A December Night',{exact:true})).toBeVisible();
    await page.getByRole('navigation').getByRole('link', {name:'Tracker'}).click();
    await page.getByRole('button', {name:'Watched (2)',exact:true}).click();
    await expect(page.getByText('3 / 3 Eps')).toBeVisible();
    await page.getByRole('link', {name: /Open Plot Guide/}).click();
    await page.getByRole('button', {name: /Season 2/}).click();
    await expect(page.getByText('1 / 1 watched')).toBeVisible();
    await page.getByRole('button', {name: /Return/}).click();
    await expect(page.getByText('0 / 1 watched')).toBeVisible();
    await page.goto('/home');
    await expect(page.getByText('2/3 Eps')).toBeVisible();
    await expect(page.getByRole('progressbar', {name: 'Episodes watched'})).toHaveAttribute('value', '2');
    for (const section of ['Recently watched', 'Watch memories']) {
      const shelf = page.getByRole('region', {name: section});
      await expect(shelf.getByRole('link', {name: /A December Night/})).toBeVisible();
    }
    await page.getByRole('link', {name: 'Episode guide'}).click();
    await expect(page.getByRole('heading', {name: 'Season 2 Guide'})).toBeVisible();
    await expect(page.getByText('0 / 1 watched')).toBeVisible();
    await page.getByRole('button', {name: /Season 1/}).click();
    await expect(page.getByRole('heading', {name: 'Season 1 Guide'})).toBeVisible();
    await page.goto('/profile');
    await expect(page.getByText('Test Viewer', {exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Sign out'}).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/timeline');
    await expect(page.getByText('Your photo timeline is empty')).toBeVisible();
    await expect(page.getByText('A December Night')).toHaveCount(0);
  } finally {
    await page.unrouteAll({behavior: 'wait'});
    await worker.dispose();
  }
});

test('an offline sign-out hides the previous account across reload and offers retry', async ({ page }) => {
  await page.goto('/profile');
  await expect(page.getByText('Ari', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Sign out'}).click();
  await expect(page.getByRole('alert')).toContainText('Sign-out was not confirmed');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Sign-out was not confirmed');
  await expect(page.getByText('Ari', {exact: true})).toHaveCount(0);
  await page.route('**/api/auth/signout', route => route.fulfill({json: {ok: true}}));
  await page.getByRole('button', {name: 'Retry sign-out'}).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(/Guest preview/)).toBeVisible();
});

const catalog = ['anime', 'movie', 'series', 'movie'].map((mediaType, i) => ({
  id: 'show-' + i, title: ['North', 'Sunrise', 'Arrival', 'The Long Road'][i],
  mediaType, year: '2025', runtimeOrEps: '24m', rating: 8.1,
  genres: ['Drama'], posterUrl: '/favicon.png', backdropUrl: '/missing-artwork.png',
}));

async function withCatalog(page, guest = false) {
  if (guest) {
    const state = diary('Guest');
    state.user.isGuest = true;
    state.user.isAuthenticated = false;
    await page.route('**/api/bootstrap', route => route.fulfill({json: {state}}));
  }
  await page.route('**/api/catalog/trending', route => route.fulfill({json: {results: catalog}}));
}

test('UI 1–2 · labeled navigation and quick add fit phone, tablet and desktop screens', async ({page}) => {
  await withCatalog(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/home');
  await expect(page.getByRole('heading', {name: 'Your dashboard'})).toBeVisible();
  await expect(page.getByRole('region', {name: 'Featured titles'})).toHaveCount(0);
  await expect(page.getByText('Ari', {exact: true})).toBeVisible();
  for (const width of [320, 360, 390, 430, 768, 900, 1366]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    const nav = page.getByRole('navigation', {name: 'Primary navigation'});
    for (const name of ['Home', 'Discover', 'Tracker', 'Library']) {
      await expect(nav.getByRole('link', {name})).toBeInViewport({ratio: 0.95});
    }
    await expect(nav.getByRole('link', {name: 'Home'})).toHaveAttribute('aria-current', 'page');
    const trigger = page.getByRole('button', {name: 'Quick add'});
    await expect(trigger).toBeInViewport({ratio: 0.95});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await trigger.click();
    const menu = page.getByRole('dialog', {name: 'Quick add'});
    await expect(menu).toBeInViewport({ratio: 0.95});
    await expect(menu.getByRole('button')).toHaveCount(5);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});

test('UI 2 · quick add opens each flow and keeps the series picker focused on shows', async ({page}) => {
  await withCatalog(page);
  const select = async name => {
    await page.goto('/home');
    await expect(page.getByText('Ari', {exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Quick add'}).click();
    await page.getByRole('dialog').getByRole('button', {name}).click();
  };
  await select('Log a movie');
  await expect(page.locator('#movie-title')).toBeVisible();
  await select('Track a series or anime');
  await expect(page.getByRole('searchbox', {name: 'Search series and anime'})).toBeFocused();
  await expect(page.getByText('North', {exact: true})).toBeVisible();
  await expect(page.getByText('Arrival', {exact: true})).toBeVisible();
  await expect(page.getByText('Sunrise', {exact: true})).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', {name: 'Discover'}).click();
  await expect(page.getByText('Sunrise', {exact: true})).toBeVisible();
  await select('Add to watchlist');
  await expect(page.getByRole('dialog', {name: 'Add to watchlist'})).toBeVisible();
  await expect(page.getByRole('textbox', {name: 'Title to add'})).toBeFocused();
  await select('Capture a watch memory');
  const photo = page.getByRole('button', {name: /capture or choose your watch photo/});
  await expect(photo).toBeFocused();
  await expect(photo).toBeInViewport();
});

test('UI 2–4 · guests can explore and switch features, with an account prompt for writes', async ({page}) => {
  await withCatalog(page, true);
  await page.goto('/');
  await page.setViewportSize({width:320,height:568});
  await expect(page.getByRole('button', {name: 'Explore as guest'})).toBeInViewport({ratio:0.95});
  await page.getByRole('button', {name: 'Explore as guest'}).click();
  await expect(page.getByRole('region', {name:'Your totals'})).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link',{name:'Discover'}).click();
  const feature = page.getByRole('region', {name: 'Featured titles'});
  await expect(feature.getByRole('link', {name:'Episode guide'})).toHaveAttribute('href', '/episode-guide/show-0');
  await expect(feature.locator('img')).toHaveAttribute('src', '/favicon.png');
  await expect(page.getByRole('region', {name: 'Your diary'})).toHaveCount(0);
  await feature.getByRole('button', {name: 'Show Sunrise'}).click();
  await expect(feature.getByRole('link', {name:'View movie'})).toHaveAttribute('href', '/movie/show-1');
  await feature.getByRole('button', {name:'Add to watchlist'}).click();
  const gate = page.getByRole('dialog', {name: 'Sign up required'});
  await expect(gate).toContainText('save titles to your watchlist');
  await page.keyboard.press('Escape');
  await expect(gate).toBeHidden();
  await page.getByRole('button', {name:'Quick add'}).click();
  await page.getByRole('button', {name:'Log a movie'}).click();
  await expect(gate).toContainText('log movies');
  await gate.getByRole('button',{name:'Keep browsing'}).click();
  await page.getByRole('navigation').getByRole('link',{name:'Home'}).click();
  await expect(page).toHaveURL(/\/home$/);
  const rail = page.getByRole('region', {name:'Trending now'});
  await rail.getByRole('button', {name:'Movies'}).click();
  await expect(rail.getByRole('link', {name:/Sunrise/})).toBeVisible();
  await expect(rail.getByRole('link', {name:/North/})).toHaveCount(0);
  await rail.getByRole('link', {name:'See all'}).click();
  await expect(page.getByRole('button', {name:'Movies'})).toHaveAttribute('aria-pressed', 'true');
});

test('UI 3 · home recovers from pending, unavailable and empty catalogs', async ({page}) => {
  const pending = Promise.withResolvers();
  let attempt = 0;
  await page.route('**/api/catalog/trending', async route => {
    await pending.promise;
    attempt++;
    if (attempt === 1) return route.fulfill({status:503, json:{error:'Unavailable'}});
    return route.fulfill({json:{results:attempt === 2 ? [] : catalog}});
  });
  await page.goto('/home');
  await expect(page.getByRole('status', {name: 'Loading trending titles'})).toBeVisible();
  pending.resolve();
  await expect(page.getByText('Couldn’t load trending titles')).toBeVisible();
  await page.getByRole('button', {name:'Retry'}).click();
  await expect(page.getByText('No trending titles yet')).toBeVisible();
  await page.getByRole('button', {name:'Retry'}).click();
  await expect(page.getByRole('link', {name:/North/})).toBeVisible();
});

test('UI 4 · featured watchlist control confirms the current title before updating', async ({page}) => {
  await withCatalog(page);
  const state = diary();
  await page.route('**/api/watchlist**', async route => {
    const request = route.request();
    if (request.method() === 'POST') {
      state.watchlist = [{id:'saved-1', ...request.postDataJSON()}];
    } else if (request.method() === 'DELETE' && request.url().endsWith('/saved-1')) {
      state.watchlist = [];
    }
    return route.fulfill({json:{state}});
  });
  await page.goto('/search');
  await expect(page.getByRole('heading', {name:'North'})).toBeVisible();
  await expect(page.getByRole('heading', {name:'Discover'})).toBeVisible();
  const add = page.getByRole('button', {name:'Add to watchlist'});
  await add.click();
  const remove = page.getByRole('button', {name:'Remove from watchlist'});
  await expect(remove).toBeVisible();
  expect(state.watchlist[0].seriesId).toBe('show-0');
  await page.getByRole('button', {name:'Show Sunrise'}).click();
  await expect(add).toBeVisible();
  await page.getByRole('button', {name:'Show North'}).click();
  await remove.click();
  await expect(add).toBeVisible();
  expect(state.watchlist).toHaveLength(0);
});

test('Tracker groups movie rewatches while Library keeps separate memories and completed anime', async ({page}) => {
  const state = diary();
  const movie = { id:'manual-north', title:'North', mediaType:'movie', status:'watched',
    releaseYear:'2026',posterUrl:'/favicon.png',userRating:5 };
  const anime = { id:'kitsu-8',title:'Blue Moon',mediaType:'anime',status:'watched',completionMemoryId:'anime',
    overallRating:8.4,seasonLabel:'1 season',totalEpisodes:12,watchedEpisodes:12,
    episodes:[],updatedAt:100,posterUrl:'/favicon.png' };
  state.movies = [movie];
  state.series = [anime];
  state.memories = [2,1].map(n => ({
    id:'mem'+n, mediaId:movie.id, mediaType:'movie', title:movie.title, rating:3+n, photoUrl:'',
    monthKey:'Dec 2026',shortDate:'Dec '+n,note:'Night '+n,createdAt:100+n,
  }));
  state.memories.push({ id:'anime', mediaId:anime.id, title:anime.title, mediaType:'anime',
    monthKey:'Dec 2026',shortDate:'Dec 1',note:'',rating:0,photoUrl:'',completionPoster:anime.posterUrl });
  await page.route('**/api/bootstrap', r => r.fulfill({json:{state}}));
  await page.setViewportSize({width:320,height:620});
  await page.goto('/tracker');
  await expect(page.getByRole('button',{name:'Watched (2)',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Movies',exact:true}).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('link',{name:'View memory'})).toHaveAttribute('href','/memory/mem2');
  await page.getByRole('link',{name:'All 2 viewings'}).click();
  await expect(page.getByText('Night 1')).toBeVisible();
  await expect(page.getByText('Night 2')).toBeVisible();
  await expect(page.getByText('Blue Moon')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link',{name:'Library'}).click();
  await page.getByRole('button',{name:'Anime',exact:true}).click();
  await page.getByRole('link',{name:/Blue Moon/}).click();
  await expect(page.getByRole('link',{name:'Episode guide'})).toHaveAttribute('href','/episode-guide/kitsu-8');
  await expect(page.getByRole('heading',{name:'Blue Moon'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('Home waits for the account and prioritizes the watchlist and latest memory without active shows', async ({page}) => {
  const ready = Promise.withResolvers();
  const state = diary();
  state.watchlist = [{id:'queue', title:'Watch me', posterUrl:'/favicon.png'}];
  state.memories = [{id:'finished',title:'Old favorite',mediaType:'anime',monthKey:'Earlier',rating:0}];
  let catalogRequests = 0;
  await page.route('**/api/catalog/trending', r => {
    catalogRequests++;
    return r.fulfill({json:{results:catalog}});
  });
  await page.route('**/api/bootstrap', async r => {
    await ready.promise;
    return r.fulfill({json:{state}});
  });
  await page.goto('/home');
  await expect(page.getByRole('status',{name:'Loading Home'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Create account'})).toHaveCount(0);
  ready.resolve();
  await expect(page.getByRole('link',{name:/Watch me/})).toHaveAttribute('href','/watchlist');
  await expect(page.getByRole('heading',{name:'Your monthly activity'})).toBeVisible();
  await expect(page.getByRole('group',{name:'Memories by month'})).toHaveCount(0);
  state.watchlist = [];
  await page.reload();
  await expect(page.getByRole('link',{name:/View memory/})).toHaveAttribute('href','/memory/finished');
  expect(catalogRequests).toBe(0);
  state.memories = [];
  await page.reload();
  await expect(page.getByRole('link',{name:'Log a movie'})).toHaveAttribute('href','/add-movie');
  await expect(page.getByRole('link',{name:'Track a show'})).toHaveAttribute('href','/search?track=1');
  await expect(page.getByRole('region',{name:'Your totals'})).toHaveCount(0);
});

test('Dashboard uses tracked totals and local diary months, then opens a filtered Library', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-03-02T12:00:00'));
  const state = diary();
  const movie = { id:'movie-1', title:'North', mediaType:'movie', posterUrl:'/favicon.png',
    status:'watched', userRating:4.6, releaseYear:'2020' };
  state.movies = [movie];
  state.series = [{ id:'show-1', title:'Orbit',mediaType:'anime',episodes:[],watchedEpisodes:12,
    totalEpisodes:24,watchedThrough:12,status:'watching',posterUrl:'/favicon.png',backdropUrl:'' }];
  state.watchlist = [{id:'w1', title:'Spring'}];
  const entry = {title:movie.title, mediaId:movie.id, mediaType:'movie', note:'', photoUrl:'', rating:4.2};
  state.memories = [
    {...entry,id:'now',monthKey:'Mar 2026',watchedLocal:'2026-03-01T00:01',rating:4.6},
    {...entry,id:'a',monthKey:'Dec 2025',watchedLocal:'2025-12-31T23:59',photoUrl:'/favicon.png'},
    {...entry,id:'b',monthKey:'Dec 2025',watchedLocal:'2025-12-03T10:00',rating:4.5},
    {...entry,id:'c',monthKey:'Dec 2025',watchedLocal:'2025-12-01T17:10',rating:0},
    {...entry,id:'old',monthKey:'Earlier',rating:0},
  ];
  await page.route('**/api/bootstrap', r => r.fulfill({json:{state}}));
  await page.goto('/home');
  const totals = page.getByRole('region',{name:'Your totals'});
  await expect(totals.getByRole('link',{name:'1 Movie'})).toBeVisible();
  await expect(totals.getByRole('link',{name:'12 Episodes'})).toBeVisible();
  await expect(totals.getByRole('link',{name:'5 Memories'})).toBeVisible();
  await expect(totals.getByRole('link',{name:'1 Watchlist'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Episode guide'})).toHaveAttribute('href','/episode-guide/show-1?resume=13');
  const chart = page.getByRole('region',{name:'Diary activity'});
  await expect(chart.getByRole('button')).toHaveCount(6);
  await expect(chart.getByText('4.6 avg.')).toBeVisible();
  const bottom = await chart.evaluate(el => el.getBoundingClientRect().bottom);
  const navTop = await page.getByRole('navigation').evaluate(el => el.getBoundingClientRect().top);
  expect(bottom).toBeLessThanOrEqual(navTop);
  await chart.getByRole('button',{name:'Feb 2026, 0 memories'}).click();
  await expect(chart.getByRole('link')).toHaveCount(0);
  await expect(chart.getByText(/avg\./)).toHaveCount(0);
  await chart.getByRole('button',{name:'Dec 2025, 3 memories'}).click();
  await expect(chart.getByText('4.4 avg.')).toBeVisible();
  await expect(chart.getByText('1 photo')).toBeVisible();
  for (const width of [320,390,768,900,1366]) {
    await page.setViewportSize({width,height:780});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await chart.getByRole('link',{name:'View Dec 2025 memories'}).click();
  await expect(page.getByRole('region',{name:'Dec 2025'}).getByRole('link')).toHaveCount(3);
  await expect(page.getByText('3 of 5 memories')).toBeVisible();
  await expect(page.getByRole('region',{name:'Mar 2026'})).toHaveCount(0);
  await page.getByRole('button',{name:'Show all months'}).click();
  await expect(page.getByRole('region',{name:'Mar 2026'})).toBeVisible();
});

test('Discover prioritizes live search and restores Spotlight after clearing the query', async ({page}) => {
  await withCatalog(page);
  let attempts = 0;
  await page.route('**/api/catalog/search**', r => {
    attempts++;
    if (attempts === 1) return r.fulfill({status:503,json:{error:'Unavailable'}});
    const term = new URL(r.request().url()).searchParams.get('q');
    return r.fulfill({json:{results:term === 'Sun' ? [catalog[1]] : []}});
  });
  await page.goto('/search');
  const banner = page.getByRole('region',{name:'Featured titles'});
  await expect(banner.getByRole('heading',{name:'North'})).toBeVisible();
  await page.getByRole('button',{name:'Movies',exact:true}).click();
  await expect(banner.getByRole('heading',{name:'Sunrise'})).toBeVisible();
  await page.getByRole('searchbox').fill('Sun');
  await expect(banner).toHaveCount(0);
  await page.getByRole('button',{name:'Retry'}).click();
  await expect(page.getByRole('link',{name:/Sunrise/})).toBeVisible();
  await page.getByRole('searchbox').fill('Unknown');
  await expect(page.getByText('No titles found')).toBeVisible();
  await page.getByRole('button',{name:'Clear search'}).click();
  await expect(banner.getByRole('heading',{name:'Sunrise'})).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeFocused();
});

test('Onboarding examples are interactive, reversible and do not write to the diary', async ({ page }) => {
  const writes = [];
  page.on('request', request => {
    if (request.url().includes('/api/') && request.method() !== 'GET') writes.push(request.url());
  });
  await withCatalog(page, true);
  await page.goto('/');
  await page.getByRole('link', {name: 'Take a tour'}).click();
  await page.getByRole('link', {name: 'Skip tour'}).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', {name: 'Take a tour'}).click();
  await page.setViewportSize({width:320, height:568});
  const bookmark = page.getByRole('button', {name:'Try the bookmark'});
  const next = page.getByRole('button',{name:'Next'});
  await bookmark.click();
  await expect(bookmark).toHaveAttribute('aria-pressed','true');
  await next.click();
  await page.getByRole('button',{name:'Increase rating by 0.1'}).click();
  await expect(page.getByRole('spinbutton')).toHaveValue('4.4');
  await page.getByRole('button',{name:'Previous step'}).click();
  await expect(bookmark).toHaveAttribute('aria-pressed','true');
  await next.click();
  await expect(page.getByRole('spinbutton')).toHaveValue('4.4');
  await next.click();
  const finale = page.getByRole('button',{name:/Episode 6/});
  await finale.click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('value','6');
  await expect(page.getByText(/Memory added/)).toBeVisible();
  await finale.click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('value','5');
  for (const width of [320,390,820,900,1366]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole('button',{name:'Create account'})).toBeInViewport();
  }
  expect(writes).toEqual([]);
  await page.getByRole('button',{name:'Create account'}).click();
  await page.route('**/api/auth/signup', r => r.fulfill({status:201,json:{state:diary()}}));
  await page.locator('#signup-name').fill('Ari');
  await page.locator('#signup-email').fill('ari@example.test');
  await page.locator('#signup-password').fill('SampleOnly123');
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading',{name:'Your dashboard'})).toBeVisible();
});

test('New viewers can skip onboarding and replay from Profile without repeating it at sign-in', async ({page}) => {
  await page.route('**/api/auth/signup', r => r.fulfill({status:201,json:{state:diary()}}));
  await page.goto('/signup');
  await page.locator('#signup-name').fill('Ari');
  await page.locator('#signup-email').fill('ari@example.test');
  await page.locator('#signup-password').fill('SampleOnly123');
  await page.locator('button[type=submit]').click();
  await page.getByRole('link',{name:'Skip tour'}).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await page.getByRole('link',{name:'View profile'}).click();
  await page.getByRole('link',{name:'Replay tour'}).click();
  // The router can still be showing Profile when the click resolves.
  const closeTour = page.getByRole('link',{name:'Close tour'});
  await expect(closeTour).toBeVisible();
  await closeTour.press('Escape');
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByRole('link',{name:'Replay tour'}).click();
  await page.getByRole('button',{name:'Next'}).click();
  await page.getByRole('button',{name:'Next'}).click();
  await page.getByRole('button',{name:'Back to profile'}).click();
  await expect(page).toHaveURL(/\/profile$/);
});

test('Welcome uses the full desktop width and stacks on phones', async ({page}) => {
  await withCatalog(page, true);
  await page.goto('/');
  const title = page.getByRole('heading', {level:1});
  await expect(page.locator('.welcome-art img')).toHaveCount(9);
  for (const [width,height] of [[1920,935],[1366,768],[768,1024],[390,844],[320,568]]) {
    await page.setViewportSize({width,height});
    const art = await page.locator('.welcome-art').boundingBox();
    const copy = await title.boundingBox();
    if (width >= 768) {
      expect(art.width).toBeGreaterThan(width / 2);
      expect(copy.x).toBeLessThan(width / 5);
    } else {
      expect(copy.y).toBeGreaterThan(art.height);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole('button',{name:'Explore as guest'})).toBeInViewport({ratio:.95});
  }
  await page.getByRole('button',{name:'Get Started'}).click();
  await expect(page).toHaveURL(/\/signup$/);
});
