import type { SalistaState } from '../types/media';

export const EMPTY_SALISTA_STATE: SalistaState = {
  user: {
    name: 'Cinema Fan',
    email: '',
    avatarUrl: '',
    isAuthenticated: false,
    totalMoviesOffset: 0,
    totalPhotosOffset: 0,
    totalSeriesOffset: 0,
    totalPlotEpsOffset: 0,
  },
  movies: [],
  series: [],
  memories: [],
  watchlist: [],
};
