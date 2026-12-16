import { INITIAL_SEED_STATE } from '../src/data/seedData';

export async function seedUserWorkspace(db: D1Database, userId: string): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  const now = Date.now();

  for (const movie of INITIAL_SEED_STATE.movies) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO movies (
            id, user_id, title, media_type, release_date, release_year, runtime,
            genres_json, certification, overall_rating, votes_label, user_rating,
            status, watched_date_short, poster_url, backdrop_url, synopsis, cast_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          movie.id,
          userId,
          movie.title,
          movie.mediaType,
          movie.releaseDate,
          movie.releaseYear,
          movie.runtime,
          JSON.stringify(movie.genres),
          movie.certification,
          movie.overallRating,
          movie.votesLabel,
          movie.userRating ?? null,
          movie.status,
          movie.watchedDateShort ?? null,
          movie.posterUrl,
          movie.backdropUrl,
          movie.synopsis,
          JSON.stringify(movie.cast),
          now,
        ),
    );
  }

  for (const series of INITIAL_SEED_STATE.series) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO series (
            id, user_id, title, media_type, format_label, season_label, season_full_label,
            rating, overall_rating, status, total_episodes, watched_episodes,
            poster_url, backdrop_url, next_cue_label, counts_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          series.status,
          series.totalEpisodes,
          series.watchedEpisodes,
          series.posterUrl,
          series.backdropUrl,
          series.nextCueLabel,
          JSON.stringify(series.counts),
          series.updatedAt,
        ),
    );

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
  }

  for (const mem of INITIAL_SEED_STATE.memories) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO watch_memories (
            id, user_id, media_id, title, subtitle, media_type, watched_at_label,
            short_date, month_key, location, short_location, rating, photo_url, note, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${userId}-${mem.id}`,
          userId,
          mem.mediaId,
          mem.title,
          mem.subtitle ?? null,
          mem.mediaType,
          mem.watchedAtLabel,
          mem.shortDate,
          mem.monthKey,
          mem.location,
          mem.shortLocation,
          mem.rating,
          mem.photoUrl,
          mem.note,
          mem.createdAt,
        ),
    );
  }

  for (const wl of INITIAL_SEED_STATE.watchlist) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO watchlist (
            id, user_id, media_id, series_id, title, media_type, badge_label,
            meta_primary, meta_secondary, action_type, poster_url, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${userId}-${wl.id}`,
          userId,
          wl.mediaId ?? null,
          wl.seriesId ?? null,
          wl.title,
          wl.mediaType,
          wl.badgeLabel,
          wl.metaPrimary,
          wl.metaSecondary,
          wl.actionType,
          wl.posterUrl,
          now,
        ),
    );
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }
}
