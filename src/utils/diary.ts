import type { SalistaState, WatchMemory } from '../types/media';

export const formats = [
  ['all', 'All'], ['movie', 'Movies'], ['anime', 'Anime'], ['series', 'TV Shows'],
] as const;

export const formatName = { movie: 'Movie', anime: 'Anime', series: 'TV Show' };

export function memoryPath(id: string) {
  return '/memory/' + encodeURIComponent(id);
}

export function memoryArt(memory: WatchMemory, state: SalistaState) {
  return memory.completionPoster ||
    state.movies.find(movie => movie.id === memory.mediaId)?.posterUrl ||
    state.series.find(series => series.id === memory.mediaId)?.posterUrl || '';
}

export interface WatchedFilm {
  id: string;
  title: string;
  mediaType: 'movie';
  posterUrl: string;
  userRating?: number;
  releaseYear?: string;
  watchedDateShort?: string;
  latest?: WatchMemory;
  viewings: number;
  updatedAt: number;
  path: string;
}

// A movie is counted once even on rewatches. Manual IDs are never merged
// by title. A photo saved directly from the catalog may have no movie row.
export function watchedFilms(state: SalistaState) {
  const titles = new Map<string, WatchedFilm>();
  for (const movie of state.movies) {
    if (movie.mediaType !== 'movie' || movie.status !== 'watched') continue;
    titles.set(movie.id, {
      ...movie, mediaType: 'movie', viewings: 0, updatedAt: movie.createdAt ?? 0,
      path: '/movie/' + encodeURIComponent(movie.id),
    });
  }
  for (const memory of state.memories) {
    if (memory.mediaType !== 'movie') continue;
    const film: WatchedFilm = titles.get(memory.mediaId) ?? {
      id: memory.mediaId, title: memory.title, mediaType: 'movie',
      posterUrl: '', viewings: 0, updatedAt: memory.createdAt, path: memoryPath(memory.id),
    };
    if (!film.latest) {
      film.latest = memory;
      film.watchedDateShort = memory.shortDate;
      film.userRating = memory.rating || undefined;
      film.posterUrl ||= memory.photoUrl;
      film.updatedAt = memory.watchedLocal ? Date.parse(memory.watchedLocal) : memory.createdAt;
    }
    film.viewings++;
    titles.set(film.id, film);
  }
  return [...titles.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}
