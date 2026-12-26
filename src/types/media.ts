export type MediaType = 'movie' | 'series' | 'anime';

export type EpisodeClassification = 'canon' | 'filler' | 'mixed' | 'recap';

export interface CastMember {
  id: string;
  name: string;
  role: string;
  avatar: string;
}

export interface WatchMemory {
  id: string;
  mediaId: string;
  completionPoster?: string;
  title: string;
  subtitle?: string; // e.g., "S02 E11"
  mediaType: MediaType;
  watchedLocal?: string;
  watchedAtLabel: string; // e.g., "Dec 12, 2026 • 8:15 PM"
  shortDate: string; // e.g., "Dec 12"
  monthKey: string; // e.g., "Dec 2026"
  location: string; // e.g., "Alamo IMAX • Row G"
  shortLocation: string; // e.g., "Alamo IMAX"
  rating: number; // out of 5.0
  photoUrl: string;
  note: string;
  createdAt: number;
}

export interface MovieItem {
  id: string;
  title: string;
  mediaType: MediaType;
  createdAt?: number;
  releaseDate: string;
  releaseYear: string;
  runtime: string;
  genres: string[];
  certification: string; // e.g., "PG-13"
  overallRating: number; // out of 10
  votesLabel: string; // e.g., "84K votes"
  userRating?: number; // out of 5
  status: 'watched' | 'watchlist' | 'trending';
  watchedDateShort?: string; // e.g., "Dec 12"
  posterUrl: string;
  backdropUrl: string;
  synopsis: string;
  cast: CastMember[];
  trailerUrl?: string;
}

export interface EpisodeItem {
  id: string;
  code: string; // e.g., "S02 E11"
  episodeNumber: number;
  title: string;
  classification: EpisodeClassification;
  runtime: string; // e.g., "24m"
  skipRecommended?: boolean;
  notes: string;
  watched: boolean;
}

export interface SeriesItem {
  id: string;
  title: string;
  mediaType: 'anime' | 'series';
  formatLabel: string; // "Anime" | "TV Show"
  seasonLabel: string; // e.g., "S02"
  seasonFullLabel: string; // e.g., "Anime Series • Season 2"
  rating: number; // e.g., 4.9 or 9.1
  overallRating: number; // out of 10
  status: 'watching' | 'watched';
  totalEpisodes: number;
  watchedEpisodes: number;
  watchedThrough?: number;
  completionMemoryId?: string;
  posterUrl: string;
  backdropUrl: string;
  nextCueLabel: string; // e.g., "Plot Ep Next" | "All Canon" | "E05 Filler"
  counts: {
    canon: number;
    filler: number;
    mixed: number;
    recap: number;
  };
  episodes: EpisodeItem[];
  updatedAt: number;
}

export interface WatchlistEntry {
  id: string;
  mediaId?: string;
  seriesId?: string;
  title: string;
  mediaType: MediaType;
  badgeLabel: string; // e.g., "Up Next • Movie"
  metaPrimary: string; // e.g., "1h 54m" or "12 Eps"
  metaSecondary: string; // e.g., "Thriller • 8.1" or "100% Canon"
  actionType: 'log' | 'start';
  posterUrl: string;
}

export type WatcherType = 'horror' | 'chill' | 'plot' | 'scifi' | 'binge';

export interface UserProfile {
  name: string;
  handle: string;
  bio: string;
  email: string;
  avatarUrl: string;
  memberSince: string;
  watcherType: WatcherType;
  autoHideFiller: boolean;
  saveWatchLocation: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
  totalMoviesOffset: number;
  totalPhotosOffset: number;
  totalSeriesOffset: number;
  totalPlotEpsOffset: number;
}

export interface CatalogSearchItem {
  id: string;
  source: 'kitsu' | 'anilist' | 'tvmaze' | 'imdb' | 'tmdb';
  title: string;
  mediaType: MediaType;
  year: string;
  runtimeOrEps: string;
  genres: string[];
  rating: number;
  posterUrl: string;
  backdropUrl: string;
  hasPlotGuide: boolean;
  subtitle: string;
  synopsis?: string;
}

export interface SeasonOption {
  seasonNumber: number;
  label: string;
  subtitle?: string;
  episodeCount: number;
  seriesId: string;
  seasonParam: number;
  isCurrent: boolean;
}

export interface CatalogSeriesResponse {
  series: SeriesItem;
  page: number;
  hasNextPage: boolean;
  lastVisiblePage: number;
  seasons: SeasonOption[];
  activeSeason: number;
  source: 'kitsu-afl' | 'kitsu' | 'anilist-afl' | 'anilist' | 'tvmaze';
  aiVerified?: boolean;
  aiVerifiedCount?: number;
  aiModel?: string | null;
}

export interface SalistaState {
  user: UserProfile;
  movies: MovieItem[];
  series: SeriesItem[];
  memories: WatchMemory[];
  watchlist: WatchlistEntry[];
}
