import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2, Search as SearchIcon, Star, X, Zap } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { salistaApi } from '../lib/api';
import type { CatalogSearchItem } from '../types/media';

type SearchFilter = 'all' | 'movie' | 'anime' | 'series';

const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'movie', label: 'Movies' },
  { key: 'anime', label: 'Anime' },
  { key: 'series', label: 'TV Shows' },
];

const QUICK_SEARCHES = ['Naruto', 'One Piece', 'Bleach', 'Interstellar', 'Breaking Bad'];

export function SearchPage() {
  const [searchParams] = useSearchParams();
  const initialFilter = (searchParams.get('type') as SearchFilter) || 'all';

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchFilter>(
    FILTERS.some((f) => f.key === initialFilter) ? initialFilter : 'all',
  );
  const [results, setResults] = useState<CatalogSearchItem[]>([]);
  const [trending, setTrending] = useState<CatalogSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load initial trending catalog when search bar is empty
  useEffect(() => {
    let active = true;
    void salistaApi.getTrendingCatalog().then((res) => {
      if (!active) return;
      if (res.ok && res.data?.results) {
        setTrending(res.data.results);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced live API search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      void salistaApi.searchCatalog(trimmed, activeFilter).then((res) => {
        if (cancelled) return;
        setLoading(false);
        if (res.ok && res.data?.results) {
          setResults(res.data.results);
        } else {
          setError(res.error || 'Search failed. Check your connection.');
        }
      });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, activeFilter]);

  const displayedItems = query.trim()
    ? results
    : activeFilter === 'all'
      ? trending
      : trending.filter((t) => t.mediaType === activeFilter);

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-6 space-y-5">
        <header>
          <h1 className="font-display text-[26px] leading-[32px] tracking-[-0.2px] text-[#F1F5F9]">
            Search
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Live search across Movies, TV Shows, and Anime Plot/Filler guides.
          </p>
        </header>

        {/* Search Bar */}
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Naruto, One Piece, Dune, Breaking Bad..."
            aria-label="Search movies, anime, and TV shows"
            className="w-full rounded-full bg-[#171C22] border border-[#334155] pl-11 pr-10 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
          />
          {loading ? (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-[#FFC174]" />
          ) : query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#94A3B8] hover:bg-[#252A31] hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map((filter) => {
            const active = activeFilter === filter.key;
            return (
              <button
                key={filter.key}
                type="button"
                onClick={() => setActiveFilter(filter.key)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-120 ease-out ${
                  active
                    ? 'bg-[#F59E0B] text-[#2A1700]'
                    : 'bg-[#171C22] border border-[#334155]/75 text-[#CBD5E1] hover:bg-[#252A31]'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        {/* Quick Search Chips when empty */}
        {!query.trim() && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="shrink-0 text-[11px] text-[#94A3B8]">Try:</span>
            {QUICK_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="shrink-0 rounded-full bg-[#1B2026] border border-[#334155]/60 px-3 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-[#F59E0B]/60 hover:text-[#FFC174] transition"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Results Meta */}
        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <span className="font-mono-tabular">
            {query.trim()
              ? `${displayedItems.length} live ${displayedItems.length === 1 ? 'result' : 'results'}`
              : 'Trending right now'}
          </span>
          <span>Tap to open</span>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#93000A]/40 border border-[#FFB4AB]/40 p-4 text-xs text-[#FFB4AB]">
            {error}
          </div>
        )}

        {/* Results List */}
        {loading && displayedItems.length === 0 ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[88px] rounded-2xl bg-[#171C22] border border-[#334155]/40 animate-pulse"
              />
            ))}
          </div>
        ) : displayedItems.length === 0 && query.trim() ? (
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center">
            <p className="font-display text-base text-[#F1F5F9]">No titles found</p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Try a different title or switch the filter pill above.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedItems.map((item) => {
              const to =
                item.mediaType === 'movie'
                  ? `/movie/${item.id}`
                  : `/episode-guide/${item.id}`;
              const kickerColor =
                item.mediaType === 'anime'
                  ? 'text-[#10B981]'
                  : item.mediaType === 'series'
                    ? 'text-[#8ED5FF]'
                    : 'text-[#FFC174]';

              return (
                <Link
                  key={item.id}
                  to={to}
                  className="flex items-center gap-3 rounded-2xl bg-[#171C22] border border-[#334155]/55 p-2.5 transition-all duration-150 hover:border-[#F59E0B]/45 hover:bg-[#1B2026]"
                >
                  <div className="h-[68px] w-[50px] shrink-0 overflow-hidden rounded-xl bg-[#252A31]">
                    <MediaImage
                      src={item.posterUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className={`text-[11px] font-semibold ${kickerColor}`}>
                        {item.mediaType === 'anime'
                          ? 'Anime • Plot Guide'
                          : item.mediaType === 'series'
                            ? 'TV Show • Episodes'
                            : `Movie • ${item.year}`}
                      </p>
                      {item.hasPlotGuide && (
                        <Zap className="h-3 w-3 text-[#10B981] fill-current" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[15px] font-semibold text-[#F1F5F9]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                      {item.genres.slice(0, 2).join(', ')} • {item.runtimeOrEps}
                    </p>
                  </div>

                  <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#3B2E1F]/80 border border-[#F59E0B]/35 px-2.5 py-1">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    <span className="font-mono-tabular text-xs font-semibold text-[#FFC174]">
                      {item.rating.toFixed(1)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
