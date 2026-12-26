# Salista implementation and verification

[Salista v0.9.0](https://salista.maxxfrio123.workers.dev/) was deployed to Cloudflare Workers on 26 December 2026. The [guided tour](https://salista.maxxfrio123.workers.dev/onboarding) works without an account.

Local run on 26 December 2026. A clean install from the updated lockfile passed. The original scan at `ff10bbf` had 7 passing checks and 8 failures. The suite now enforces all selected assertions. The interface updates cover navigation, Home, Discover, Tracker and Library.

| Phase | Result | Changes and coverage |
| --- | --- | --- |
| 0 · Baseline | 2/2 | Node 24.15.0, locked dependencies, isolated migrations for empty and populated D1, CI on pushes and pull requests |
| 1 · Accounts | 3/3 | Server-confirmed authentication, guest access, sign-out, late response protection, honest reset status |
| 2 · Library | 8/8 | Decimal ratings, catalog identity, manual entries, per-user watchlists, screening retries, repeat viewings, transactional rollback |
| 3 · Diary | 7/7 | Location opt-out, local calendar, separate poster and diary photo, upload limits and simulated R2 privacy and cleanup |
| 4 · Series | 7/7 | Progress across seasons, completion and rewatch, provider errors, missing AI and partial coverage |
| 5 · Android integration | 2/2 | Credentialed preflight and API-relative photo URL handling |
| **Phase suite** | **29/29** | **No known-failure exceptions** |

**Separate build and browser checks.** The production web build passed. The seven original mobile web tests passed in headless Edge. They covered offline sign-in and sign-out, HTML responses, late bootstrap, unavailable reset, a failed save and retry, sequential updates, photo compression and location opt-out. A signup-to-sign-out test exercised the actual local Worker across reloads, including profile photo totals, month filtering, a series with two seasons and progress after unchecking an episode.

The Android packaged-assets test passed. The Gradle build reported deprecated features and flat directory repositories. Review these before a Gradle 10 upgrade. Both the debug and instrumentation APKs compiled. A release preflight without an API URL failed as intended. Device execution is still pending.

## Interface improvements

All 18 browser checks passed in headless Edge. Dashboard checks cover slow account loading, first use, watchlist and memory shortcuts, month selection across a year boundary, decimal averages and the filtered Library. Discover checks cover Spotlight navigation, bookmarks, category filters and search recovery. The local Worker flow covers automatic movie tracking, a finished TV memory, editing a note and photo, filtering by format, persistence after reload and opening a later season from Home. A separate check covers anime and multiple viewings of one movie. Tests use mock catalog responses. The local preview also received a visual check with live catalog artwork on phone and desktop layouts.

| Phase | Status | Changes and checks |
| --- | --- | --- |
| UI-1 · Shared design | Implemented | Dark surfaces, amber controls, readable headings, visible focus, reduced motion, zoom and image fallbacks. Check the layout at 320, 360, 390, 430, 768, 900 and 1366 pixels. |
| UI-2 · Navigation | Implemented | Labeled Home, Discover, Tracker and Library destinations. Quick add opens movie logging, series and anime search, watchlist entry or the photo section. Check keyboard dismissal, guest restrictions and signed-in shortcuts. |
| UI-3 · Home | Implemented | Personal totals, Continue watching, six months of diary activity and recent movies and photos. Check guest and first-use screens, account loading, watchlist and memory shortcuts and opening the next episode’s season. |
| UI-4 · Discover and logging | Discover implemented | Spotlight, bookmarks, trending posters and category filters. Search takes priority over Spotlight. Check empty results, retry and clearing a query. Title details and logging polish remain planned. |
| UI-5 · Library | Memory gallery implemented | Open a month from Home, filter by format or clear the month to browse all entries. Edit the rating, photo and note for a specific viewing. The watchlist is accessible from Tracker and Home. |
| UI-6 · Tracker | Mixed tracker implemented | Logged films join finished TV shows and anime in Watched. Track episode progress in Watching. Further episode guide design work is planned. |
| UI-7 · Profile | Planned | Clarify stats and preferences. Test privacy choices and saved settings across sessions. |
| UI-8 · Onboarding and polish | Tour implemented | Visitors can try examples before signup. New accounts can skip the tour. Confirm that replay from Profile works, practice actions stay local and sign-in returns to Home. Android device checks remain pending. |

Open `/onboarding` for the interactive tour, `/home` for the dashboard and `/search` for Discover. Use `/tracker?tab=watched` to see watched titles and `/library` for memories. Run `npm.cmd run db:migrate:local` when upgrading the local preview database. The welcome screen also offers **Explore as guest**. Guests can browse the catalog and episode guides. A signed-in account with activity adds personal sections. On screens below 900 pixels, the center plus button opens Quick add. On wider screens, Quick add appears in the header.

## Reproduce locally

From the repository root with Node 24.15.0 and npm installed, run the commands below. The examples use PowerShell. On other platforms replace `npm.cmd` with `npm`.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd run test:phase -- 3
npm.cmd run test:phase -- all
npm.cmd run test:browser
```

- [Phase tests](tests/phases.test.mjs) accept a number from 0 through 5 or `all`. The standard `npm test` command covers all six phases. The rollback case deliberately interrupts a memory insert and checks that both movie and queue remain unchanged.
- [Browser tests](tests/mobile.spec.mjs) use the production web build. The default viewport is 390 × 844, with additional viewport checks for the shared navigation and Home dashboard. Rebuild after changing the app. Windows uses installed Edge. For Linux and macOS install Chromium with `npx playwright install chromium` before the first run.
- [The local Worker fixture](tests/worker-fixture.mjs) runs the actual Worker on Miniflare with an ephemeral D1 database and simulated catalog responses. Each run starts from the SQL migrations. No shared database, API keys or real accounts are needed.
- [CI](.github/workflows/checks.yml) runs the build, phase tests and browser suite. Android packaging runs separately with the SDK and JDK.

## Behavior and decisions

**Accounts and writes.** The provider no longer treats browser storage as a session or persists new diaries there. An offline guest can browse available screens. Registered writes are sent in order and applied only after confirmation. Failed form submissions keep the draft, and replies belonging to an older session are ignored. Password reset is unavailable until a provider and expiring single-use reset flow are configured. No email is sent.

**Dashboard.** Home counts distinct watched movies, checked episodes in currently tracked shows, individual memories and watchlist entries. Episode counts reflect current progress and reset when a rewatch starts. The chart uses dated memories, including rewatches and finished shows. Select a bar to see that month’s photos and average personal rating out of five. Unrated memories count toward activity only. Tap the month and year to open matching Library entries. The chart ends this month, or at the latest dated memory if the past six months are empty. Undated entries under Earlier count toward the overall total.

**Discover.** Spotlight features up to four trending titles with artwork. Swipe or choose a dot to switch slides. Use the bookmark to update the watchlist. Typing a search hides Spotlight and clearing the query brings it back. The series shortcut in Quick add opens a focused search for TV shows and anime.

**Movies.** Selecting a suggestion links a catalog ID. Free text creates a manual entry instead of automatically choosing the first search result. Log another watch from the existing movie to reuse its ID. A retry of the same submission uses the same screening reference. Separate screenings can share one movie.

**Personal ratings.** Use a whole star, type a score from 1.0 to 5.0 or adjust by 0.1. A movie detail change saves on a star or stepper tap, or when leaving the numeric field. Screening and memory edits save with their forms. Clearing a memory rating leaves it unrated and excludes it from averages. The existing numeric columns support tenths. The browser test logs 4.3, changes it to 4.7, reloads and checks Tracker. It also verifies a TV memory at 4.1 in Library.

**Tracker and Library.** Tracker groups repeated movie screenings by media ID. Library preserves each screening, including a separate rating, note and optional photo. A photo saved without a movie record also appears in Watched. Deleting an individual memory leaves any existing tracked title in place. Removing a movie from Watched asks before deleting its screenings.

**Completion memories.** Checking the last outstanding episode or using Mark Watched creates a memory in the same transaction as completion. Unchecking an episode removes a blank automatic entry and preserves personalized memories. Starting a rewatch keeps the previous memory, and finishing again creates another. Stopping series tracking keeps the saved history. Older completed shows without a known finish date appear under Earlier. A poster is distinct from an uploaded photo.

**Diary.** New screenings store the user's local calendar time without conversion to the server time zone. The timeline uses this value for sorting and month filters. Existing ambiguous labels and location values stay intact. Disabling the location preference applies to new entries. Poster artwork alone does not count as a new personal photo. Inline photos are limited to 1 MiB after decoding. Optional R2 accepts up to 5 MiB and serves private photos to the owner. R2 remains disabled in the checked-in configuration.

**Series.** Mark Watched covers all episodes up to the recorded series total, including unloaded pages. Explicit episode checks override that default. Unchecking one episode reopens the series while preserving other checks. Rewatch requires confirmation before resetting progress to zero. Whole-series totals use this progress, and plot-only counts use episodes with known classifications. AI coverage is reported for the displayed page.

## Database rollout

For v0.9.0 we recorded a Cloudflare D1 recovery bookmark and applied migrations 0004 through 0007 to production on 26 December 2026. The upgrade preserved the user, movie, series, episode and watchlist counts. Fully checked shows received completion memories under Earlier where needed. The foreign key check returned no errors and there were no orphaned completion links.

For future deployments, record a recovery point, test the upgrade on an isolated database and compare counts and relationships. Apply migrations in filename order before deploying the Worker. Version 0.9.0 requires all seven migrations.

| Migration | Effect |
| --- | --- |
| [0004](migrations/0004_watchlist_identity.sql) | Keeps the newest exact catalog duplicate per user before adding unique indexes. Leaves manual and ambiguous entries alone. |
| [0005](migrations/0005_local_watch_time.sql) | Adds nullable local watch time. Preserves existing diary labels and falls back to creation order for legacy rows. |
| [0006](migrations/0006_series_progress.sql) | Reconciles prior completion and stored episode flags. Adds the completion boundary for unloaded pages. |
| [0007](migrations/0007_completion_memories.sql) | Links each completed watch-through to its memory. Backfills finished series using an existing entry where available. |

Review duplicate counts before upgrading. The migration cannot reconstruct movie identities or photos previously merged by the old app. To roll back an upgrade, restore the matching database snapshot and prior Worker together.

## Android and remaining release checks

Use JDK 21, the Android SDK and a Windows PowerShell session. The debug script honors `JAVA_HOME` and `ANDROID_HOME` or `ANDROID_SDK_ROOT`, with Android Studio and SDK defaults as fallbacks.

```powershell
npm.cmd run android:apk
.\android\gradlew.bat -p android :app:assembleDebugAndroidTest --no-daemon
```

The staging API URL is intentionally unset. A debug APK without an API base is suitable for launch and navigation checks only. For connected testing, set `VITE_API_BASE_URL` to the HTTPS API origin in the environment or ignored `.env.android.local` file and rebuild with `npm.cmd run cap:sync`. The client appends `/api/...`. Gradle checks the API configuration copied into the web assets before release packaging.

On a dedicated emulator or device run `.\android\gradlew.bat -p android :app:connectedDebugAndroidTest`. Verify sign-in after restart, private photo display, system back navigation, an offline save and sign-out on the device. No emulator image or connected device was available for this run. The live catalog preview did not exercise every provider. Paid AI and real R2 were outside the local test suite.
