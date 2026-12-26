<p align="center"><img src="public/favicon.png" width="64" alt=""></p>

# Salista

**A movie diary and episode tracker for TV and anime.** Keep the photo you took on movie night, the score you gave a rewatch and the episode you want to pick up next.

[Open Salista](https://salista.maxxfrio123.workers.dev/) · [Try the interactive tour](https://salista.maxxfrio123.workers.dev/onboarding) · [Browse Discover](https://salista.maxxfrio123.workers.dev/search)

<p align="center">
  <img src="docs/images/tour.png" width="30%" alt="Practicing a 4.3 star rating in the interactive tour">
  <img src="docs/images/home.png" width="30%" alt="Home showing episode progress and six months of diary activity">
  <img src="docs/images/discover.png" width="30%" alt="Discover with a Spotlight title and trending movies, series and anime">
</p>

*The dashboard screenshot uses sample activity. Your dashboard fills in as you watch.*

## Get started

Choose **Take a tour** to try a bookmark, a decimal rating and a season finale. The examples leave your diary unchanged. You can also **Explore as guest** to browse titles and episode guides without an account.

Choose **Get Started** to create an account and save your activity. You can skip the tour and return to it from **Profile → Replay tour**.

### Log your first movie

1. Open **Quick add** with the **+** button and choose **Log a movie**.
2. Pick a search result, or type a title to create a manual entry. Set the local date and time you watched it.
3. Rate it from **1.0 to 5.0** in tenths. Add a photo or a note if you like, then save.

Open **Library** to see the memory and **Tracker → Watched** to see the movie. Watching it again? Log another viewing from the same title. Tracker counts it once and Library keeps each viewing with its own rating, note and photo.

### Follow a show

Open **Discover**, choose a TV show or anime, open its **Episode guide** and select **Track Series**. Check off episodes as you go. **Continue watching** on Home opens the guide where you left off.

Finishing the last episode or choosing **Mark Watched** creates a memory. Add a note about the finale, give it a score or start a rewatch. Previous memories stay in Library.

## Find your way around

| Screen | What you can do |
| --- | --- |
| [Home](https://salista.maxxfrio123.workers.dev/home) | Check movie, episode and watchlist totals. Select a month to see memories, photos and your average rating. Tap the month and year to open those entries. |
| [Discover](https://salista.maxxfrio123.workers.dev/search) | Swipe through Spotlight, bookmark something for later or narrow your search by format. |
| [Tracker](https://salista.maxxfrio123.workers.dev/tracker) | Manage shows in progress, browse watched titles and open your watchlist. |
| [Library](https://salista.maxxfrio123.workers.dev/library) | Browse memories by month and format. Open a viewing to edit its rating, photo or note. |

## Good to know

- **Your scores** use a five-star scale. Unrated memories are excluded from averages. Catalog ratings may use a different scale.
- **Location** is optional. Turn off **Save watch-night location** in Profile to hide the location field on new entries.
- **Saving** requires a connection. If a save fails, keep the form open and retry when you reconnect.
- **Password recovery** is unavailable in v0.9.0. Keep your sign-in details somewhere safe.

## For contributors

Salista uses React, TypeScript and Vite with a Cloudflare Worker, Hono and D1. Capacitor packages the web app for Android.

Start with the Node.js version in [`.nvmrc`](.nvmrc). The test suite runs against an isolated local database with simulated catalog responses.

```sh
npm ci
npm run build
npm test
npm run test:browser
```

The browser suite uses Edge on Windows. On Linux and macOS, run `npx playwright install chromium` before the first browser test. See the [implementation and testing guide](PHASED_PLAN.md) for the local Worker, migrations, Android setup and release checks.

## Feedback

[Open an issue](https://github.com/Makcieh/Salista/issues) with the screen, device, steps and what you expected to happen. Leave account details and personal photos out of public reports.
