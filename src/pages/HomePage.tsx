import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Star, Zap, ChevronRight } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

type DiscoverTab = 'All' | 'Movies' | 'Series' | 'Anime' | 'Trending';

const DISCOVER_TABS: DiscoverTab[] = ['All', 'Movies', 'Series', 'Anime', 'Trending'];

export function HomePage() {
  const navigate = useNavigate();
  const { state, stats } = useSalista();
  const [activeTab, setActiveTab] = useState<DiscoverTab>('All');

  const activeSeries = state.series[0]; // Starlight Grimoire
  const plotTotal = activeSeries?.counts.canon ?? 15;
  const plotWatched = Math.min(plotTotal, activeSeries?.watchedEpisodes ?? 11);

  // Recent movie watch memories for "Movies You Watched"
  const movieMemories = useMemo(
    () => state.memories.filter((m) => m.mediaType === 'movie').slice(0, 3),
    [state.memories],
  );

  // Trending / Discovery 2-col poster cards
  const discoverCards = useMemo(() => {
    const items = [
      {
        id: 'starlight-grimoire',
        to: '/episode-guide/starlight-grimoire',
        title: 'Starlight Grimoire',
        subtitle: 'Anime • 24 Eps',
        category: 'Anime' as const,
        trending: true,
        isPlotGuide: true,
        rating: '9.1',
        posterUrl: state.series.find((s) => s.id === 'starlight-grimoire')?.posterUrl ?? '',
      },
      {
        id: 'hollow-pines',
        to: '/movie/hollow-pines',
        title: 'Hollow Pines',
        subtitle: 'Thriller • 1h 54m',
        category: 'Movies' as const,
        trending: true,
        isPlotGuide: false,
        rating: '8.1',
        posterUrl: state.movies.find((m) => m.id === 'hollow-pines')?.posterUrl ?? '',
      },
      {
        id: 'neon-precinct',
        to: '/episode-guide/neon-precinct',
        title: 'Neon Precinct',
        subtitle: 'TV Show • 10 Eps',
        category: 'Series' as const,
        trending: true,
        isPlotGuide: true,
        rating: '8.7',
        posterUrl: state.series.find((s) => s.id === 'neon-precinct')?.posterUrl ?? '',
      },
      {
        id: 'glass-meridian',
        to: '/movie/glass-meridian',
        title: 'Glass Meridian',
        subtitle: 'Sci-Fi • 2h 08m',
        category: 'Movies' as const,
        trending: true,
        isPlotGuide: false,
        rating: '8.4',
        posterUrl: state.movies.find((m) => m.id === 'glass-meridian')?.posterUrl ?? '',
      },
    ];

    if (activeTab === 'All' || activeTab === 'Trending') return items;
    return items.filter((item) => item.category === activeTab);
  }, [activeTab, state.movies, state.series]);

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-5 space-y-6">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-3">
          <Link to="/library" className="flex items-center gap-3 min-w-0 group">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#FFC174]/40 bg-[#1B2026]">
              <MediaImage
                src={state.user.avatarUrl}
                alt={state.user.name}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#94A3B8] leading-tight">
                Welcome back
              </p>
              <p className="truncate font-semibold text-[15px] text-[#F1F5F9] group-hover:text-[#FFC174] transition">
                {state.user.name}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => navigate('/add-movie')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#2A1700] shadow-[0_6px_18px_rgba(245,158,11,0.28)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            Add Movie
          </button>
        </header>

        {/* Dashboard Section */}
        <section aria-labelledby="dashboard-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="dashboard-heading"
              className="font-display text-[19px] leading-[24px] text-[#F1F5F9]"
            >
              Dashboard
            </h2>
            <span className="text-xs font-medium text-[#94A3B8]">All time</span>
          </div>

          {/* 3-Column Stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/55 p-3">
              <p className="text-[11px] font-medium text-[#94A3B8]">Watched</p>
              <p className="mt-1 font-display text-[22px] leading-tight text-[#F1F5F9] font-mono-tabular">
                {stats.watchedMoviesCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#10B981]">
                +4 this mo
              </p>
            </div>

            <Link
              to="/timeline"
              className="rounded-2xl bg-[#171C22] border border-[#334155]/55 p-3 transition hover:border-[#F59E0B]/40"
            >
              <p className="text-[11px] font-medium text-[#94A3B8]">Photos</p>
              <p className="mt-1 font-display text-[22px] leading-tight text-[#FFC174] font-mono-tabular">
                {stats.photosCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#94A3B8]">
                {stats.photoRatioPercent}% logged
              </p>
            </Link>

            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/55 p-3">
              <p className="text-[11px] font-medium text-[#94A3B8]">Avg Score</p>
              <p className="mt-1 font-display text-[22px] leading-tight text-[#F1F5F9] font-mono-tabular">
                {stats.avgScore}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#FFC174]">
                Out of 5.0
              </p>
            </div>
          </div>

          {/* Active Series Plot-Progress Card */}
          {activeSeries && (
            <Link
              to={`/episode-guide/${activeSeries.id}`}
              className="block rounded-2xl bg-[#171C22] border border-[#334155]/60 p-3.5 transition-all duration-150 hover:border-[#10B981]/50 hover:bg-[#1B2026]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Zap className="h-4 w-4 shrink-0 text-[#10B981] fill-[#10B981]/25" />
                  <span className="truncate text-sm font-semibold text-[#F1F5F9]">
                    {activeSeries.title} • {activeSeries.seasonLabel}
                  </span>
                </div>
                <span className="shrink-0 font-mono-tabular text-xs font-medium text-[#A7F3D0]">
                  {plotWatched}/{plotTotal} Plot
                </span>
              </div>

              {/* Segmented Emerald/Slate Progress Bar */}
              <div className="mt-2.5 flex gap-1" aria-hidden>
                {Array.from({ length: plotTotal }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full ${
                      idx < plotWatched ? 'bg-[#10B981]' : 'bg-[#30353C]'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[#94A3B8]">
                  Next: <span className="font-mono-tabular text-[#CBD5E1]">S02 E12</span> (Filler — Safe to skip)
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#FFC174]">
                  Skip to E13
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          )}
        </section>

        {/* Movies You Watched */}
        <section aria-labelledby="watched-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="watched-heading"
              className="font-display text-[19px] leading-[24px] text-[#F1F5F9]"
            >
              Movies You Watched
            </h2>
            <Link
              to="/library"
              className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
            >
              See all
            </Link>
          </div>

          <div className="space-y-2.5">
            {movieMemories.map((mem) => (
              <Link
                key={mem.id}
                to={`/movie/${mem.mediaId}`}
                className="flex items-center gap-3 rounded-2xl bg-[#171C22] border border-[#334155]/55 p-2.5 transition-all duration-150 hover:border-[#F59E0B]/40 hover:bg-[#1B2026]"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#252A31]">
                  <MediaImage
                    src={mem.photoUrl}
                    alt={mem.title}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-[#F1F5F9]">
                    {mem.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                    <span className="font-mono-tabular">{mem.shortDate}</span> • {mem.shortLocation}
                  </p>
                </div>

                <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#252A31] border border-[#334155]/70 px-2.5 py-1">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  <span className="font-mono-tabular text-xs font-semibold text-[#F1F5F9]">
                    {mem.rating.toFixed(1)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Trending Movies / Discovery Grid */}
        <section aria-labelledby="trending-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="trending-heading"
              className="font-display text-[19px] leading-[24px] text-[#F1F5F9]"
            >
              Trending Movies
            </h2>
            <Link
              to="/search"
              className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
            >
              See all
            </Link>
          </div>

          {/* Filter Tab Strip */}
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-0.5">
            {DISCOVER_TABS.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`relative shrink-0 pb-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {tab}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#F59E0B]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* 2-Column Full-Bleed Poster Grid */}
          <div className="grid grid-cols-2 gap-3">
            {discoverCards.map((card) => (
              <Link
                key={card.id}
                to={card.to}
                className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-[#334155]/60 bg-[#171C22]"
              >
                <MediaImage
                  src={card.posterUrl}
                  alt={card.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0F14] via-[#0A0F14]/35 to-transparent" />

                {/* Top Badge */}
                <div className="absolute top-2.5 left-2.5">
                  {card.isPlotGuide ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#064E3B]/90 border border-[#10B981]/50 px-2.5 py-0.5 text-[10px] font-semibold text-[#A7F3D0] backdrop-blur-md">
                      <Zap className="h-2.5 w-2.5 fill-current" />
                      Plot Guide
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-[#334155]/70 px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F1F5F9] backdrop-blur-md">
                      <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                      {card.rating}
                    </span>
                  )}
                </div>

                {/* Bottom Overlay Title */}
                <div className="absolute inset-x-3 bottom-3">
                  <p className="truncate font-display text-[15px] leading-tight text-[#F1F5F9]">
                    {card.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#CBD5E1]/85">
                    {card.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </MobileShell>
  );
}
