import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search as SearchIcon, Star, X } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

type SearchFilter = 'All' | 'Movies' | 'Anime' | 'TV Shows';

const FILTERS: SearchFilter[] = ['All', 'Movies', 'Anime', 'TV Shows'];

interface UnifiedResult {
  id: string;
  to: string;
  title: string;
  kicker: string;
  kickerColor: string;
  meta: string;
  rating: string;
  posterUrl: string;
  filterGroup: 'Movies' | 'Anime' | 'TV Shows';
  searchText: string;
}

export function SearchPage() {
  const { state } = useSalista();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchFilter>('All');

  const allItems = useMemo<UnifiedResult[]>(() => {
    const movieItems: UnifiedResult[] = state.movies.map((m) => {
      const statusText = m.status === 'watched' ? 'Watched' : 'Watchlist';
      const mems = state.memories
        .filter((mem) => mem.mediaId === m.id)
        .map((mem) => `${mem.location} ${mem.note}`)
        .join(' ');
      return {
        id: m.id,
        to: `/movie/${m.id}`,
        title: m.title,
        kicker: `Movie • ${statusText}`,
        kickerColor:
          m.status === 'watched' ? 'text-[#FFC174]' : 'text-[#8ED5FF]',
        meta: `${m.genres[0] ?? 'Film'} • ${m.runtime}`,
        rating: (m.userRating ?? m.overallRating).toFixed(1),
        posterUrl: m.posterUrl,
        filterGroup: 'Movies',
        searchText: `${m.title} ${m.genres.join(' ')} ${statusText} ${mems}`.toLowerCase(),
      };
    });

    const seriesItems: UnifiedResult[] = state.series
      .filter((s) => s.id === 'starlight-grimoire' || s.id === 'neon-precinct' || s.status === 'watching')
      .map((s) => ({
        id: s.id,
        to: `/episode-guide/${s.id}`,
        title: s.title,
        kicker:
          s.mediaType === 'anime'
            ? 'Anime • Plot Guide'
            : `TV Show • ${s.status === 'watching' ? 'Watching' : 'Watched'}`,
        kickerColor:
          s.mediaType === 'anime' ? 'text-[#10B981]' : 'text-[#8ED5FF]',
        meta:
          s.mediaType === 'anime'
            ? `${s.totalEpisodes} Eps • ${s.counts.canon} Plot`
            : `${s.seasonLabel} • ${s.watchedEpisodes} / ${s.totalEpisodes} Eps`,
        rating: s.rating.toFixed(1),
        posterUrl: s.posterUrl,
        filterGroup: s.mediaType === 'anime' ? 'Anime' : 'TV Shows',
        searchText: `${s.title} ${s.formatLabel} ${s.seasonLabel} ${s.nextCueLabel}`.toLowerCase(),
      }));

    // Order nicely so top 5 mirror Stitch's Search results
    const orderedIds = [
      'dune-horizon-zero',
      'starlight-grimoire',
      'neon-requiem',
      'hollow-pines',
      'neon-precinct',
    ];
    const combined = [...movieItems, ...seriesItems];
    return combined.sort((a, b) => {
      const ia = orderedIds.indexOf(a.id);
      const ib = orderedIds.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.title.localeCompare(b.title);
    });
  }, [state.movies, state.series, state.memories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      const matchesFilter =
        activeFilter === 'All' || item.filterGroup === activeFilter;
      const matchesQuery = !q || item.searchText.includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [allItems, activeFilter, query]);

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-6 space-y-5">
        {/* Header */}
        <header>
          <h1 className="font-display text-[26px] leading-[32px] tracking-[-0.2px] text-[#F1F5F9]">
            Search
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Find movies, series, anime, or logged memories.
          </p>
        </header>

        {/* Search Input */}
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, genres, venues..."
            aria-label="Search titles, genres, venues"
            className="w-full rounded-full bg-[#171C22] border border-[#334155] pl-11 pr-10 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#94A3B8] hover:bg-[#252A31] hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-120 ease-out ${
                  active
                    ? 'bg-[#F59E0B] text-[#2A1700]'
                    : 'bg-[#171C22] border border-[#334155]/75 text-[#CBD5E1] hover:bg-[#252A31]'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>

        {/* Results Meta */}
        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <span className="font-mono-tabular">
            {filtered.length} {filtered.length === 1 ? 'title' : 'titles'}
          </span>
          <span>Tap to open</span>
        </div>

        {/* Results List */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center">
            <p className="font-display text-base text-[#F1F5F9]">No matches found</p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Try another title, genre, or venue like “Alamo IMAX”.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => (
              <Link
                key={`${item.filterGroup}-${item.id}`}
                to={item.to}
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
                  <p className={`text-[11px] font-semibold ${item.kickerColor}`}>
                    {item.kicker}
                  </p>
                  <p className="mt-0.5 truncate text-[15px] font-semibold text-[#F1F5F9]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                    {item.meta}
                  </p>
                </div>

                <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#3B2E1F]/80 border border-[#F59E0B]/35 px-2.5 py-1">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  <span className="font-mono-tabular text-xs font-semibold text-[#FFC174]">
                    {item.rating}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
