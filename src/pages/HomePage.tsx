import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Star, Zap, ChevronRight, Camera, Search, Lock } from 'lucide-react';
import { GuestBanner } from '../components/GuestBanner';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { salistaApi } from '../lib/api';
import { useSalista } from '../store/SalistaContext';
import type { CatalogSearchItem } from '../types/media';

type DiscoverTab = 'All' | 'Movies' | 'Series' | 'Anime';

const DISCOVER_TABS: DiscoverTab[] = ['All', 'Movies', 'Series', 'Anime'];

export function HomePage() {
  const navigate = useNavigate();
  const { state, stats, isGuest, requireAccount } = useSalista();
  const [activeTab, setActiveTab] = useState<DiscoverTab>('All');
  const [trending, setTrending] = useState<CatalogSearchItem[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(true);

  useEffect(() => {
    let active = true;
    void salistaApi.getTrendingCatalog().then((res) => {
      if (!active) return;
      if (res.ok && res.data?.results) {
        setTrending(res.data.results);
      }
      setLoadingTrending(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeSeries = state.series.find((s) => s.status === 'watching') ?? state.series[0];
  const activeCanonTotal = activeSeries ? Math.max(1, activeSeries.counts.canon) : 0;
  const activeCanonWatched = activeSeries
    ? activeSeries.episodes.filter(
        (e) => e.watched && (e.classification === 'canon' || e.classification === 'mixed'),
      ).length
    : 0;
  const nextEpisode = activeSeries?.episodes.find((e) => !e.watched);

  const movieMemories = useMemo(
    () => state.memories.filter((m) => m.mediaType === 'movie').slice(0, 3),
    [state.memories],
  );

  const discoverCards = useMemo(() => {
    if (activeTab === 'All') return trending.slice(0, 8);
    if (activeTab === 'Movies') return trending.filter((i) => i.mediaType === 'movie');
    if (activeTab === 'Anime') return trending.filter((i) => i.mediaType === 'anime');
    return trending.filter((i) => i.mediaType === 'series');
  }, [activeTab, trending]);

  const userInitial = (state.user.name || 'S').trim().charAt(0).toUpperCase();

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-5 space-y-6">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-3">
          <Link to="/profile" className="flex items-center gap-3 min-w-0 group">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#FFC174]/45 bg-[#3B2E1F] flex items-center justify-center font-display text-sm text-[#FFC174]">
              {state.user.avatarUrl ? (
                <MediaImage
                  src={state.user.avatarUrl}
                  alt={state.user.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                userInitial
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#94A3B8] leading-tight">
                Welcome back
              </p>
              <p className="truncate font-semibold text-[15px] text-[#F1F5F9] group-hover:text-[#FFC174] transition">
                {state.user.name || 'Cinema Fan'}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => {
              if (requireAccount('log movies and watch-time photos')) {
                navigate('/add-movie');
              }
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#2A1700] shadow-[0_6px_18px_rgba(245,158,11,0.28)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-95"
          >
            {isGuest ? (
              <Lock className="h-3.5 w-3.5 stroke-[2.4]" />
            ) : (
              <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            )}
            Add Movie
          </button>
        </header>

        {isGuest && <GuestBanner />}

        {/* Dashboard Section */}
        <section aria-labelledby="dashboard-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="dashboard-heading"
              className="font-display text-[19px] leading-[24px] text-[#F1F5F9]"
            >
              Dashboard
            </h2>
            <span className="text-xs font-medium text-[#94A3B8]">Your log</span>
          </div>

          {/* 3-Column Stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/55 p-3">
              <p className="text-[11px] font-medium text-[#94A3B8]">Watched</p>
              <p className="mt-1 font-display text-[22px] leading-tight text-[#F1F5F9] font-mono-tabular">
                {stats.watchedMoviesCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#10B981]">
                {stats.watchedMoviesCount === 0 ? 'Start logging' : 'Movies logged'}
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
                {stats.photosCount === 0 ? 'Watch diary' : `${stats.photoRatioPercent}% logged`}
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

          {/* Active Series Plot-Progress Card OR Clean Prompt */}
          {activeSeries ? (
            <Link
              to={`/episode-guide/${activeSeries.id}`}
              className="block rounded-2xl bg-[#171C22] border border-[#334155]/60 p-3.5 transition-all duration-150 hover:border-[#10B981]/50 hover:bg-[#1B2026]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Zap className="h-4 w-4 shrink-0 text-[#10B981] fill-[#10B981]/25" />
                  <span className="truncate text-sm font-semibold text-[#F1F5F9]">
                    {activeSeries.title}
                  </span>
                </div>
                <span className="shrink-0 font-mono-tabular text-xs font-medium text-[#A7F3D0]">
                  {activeCanonWatched}/{activeCanonTotal} Plot
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#30353C]">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((activeCanonWatched / activeCanonTotal) * 100))}%`,
                  }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[#94A3B8]">
                  {nextEpisode
                    ? `Next: ${nextEpisode.code} (${nextEpisode.classification === 'filler' ? 'Filler — Safe to skip' : nextEpisode.classification === 'recap' ? 'Recap — Safe to skip' : 'Plot Canon'})`
                    : 'All loaded episodes checked'}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#FFC174]">
                  Open Guide
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ) : (
            <Link
              to="/search?type=anime"
              className="flex items-center justify-between gap-3 rounded-2xl bg-[#171C22] border border-dashed border-[#334155] p-3.5 transition hover:border-[#10B981]/60 hover:bg-[#1B2026]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#064E3B] text-[#10B981]">
                  <Zap className="h-4 w-4 fill-current" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F1F5F9]">
                    Spot Plot vs. Filler Episodes
                  </p>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Search Naruto, One Piece, Bleach, or any anime/TV show
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#FFC174]" />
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
            {movieMemories.length > 0 && (
              <Link
                to="/library"
                className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
              >
                See all
              </Link>
            )}
          </div>

          {movieMemories.length === 0 ? (
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B2E1F] text-[#FFC174]">
                  <Camera className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F1F5F9]">
                    No screenings logged yet
                  </p>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Rate your next movie and save a watch-night photo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (requireAccount('log movies and save watch-time photos')) {
                    navigate('/add-movie');
                  }
                }}
                className="shrink-0 rounded-full bg-[#252A31] border border-[#334155] px-3 py-1.5 text-xs font-semibold text-[#FFC174] hover:bg-[#30353C]"
              >
                Log now
              </button>
            </div>
          ) : (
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
          )}
        </section>

        {/* Live Discovery / Trending Feed */}
        <section aria-labelledby="trending-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="trending-heading"
              className="font-display text-[19px] leading-[24px] text-[#F1F5F9]"
            >
              Discover Live
            </h2>
            <Link
              to="/search"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
            >
              <Search className="h-3 w-3" />
              Search all
            </Link>
          </div>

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

          {loadingTrending ? (
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="aspect-[3/4] rounded-2xl bg-[#171C22] border border-[#334155]/40 animate-pulse"
                />
              ))}
            </div>
          ) : discoverCards.length === 0 ? (
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#CBD5E1]">
                Tap Search to explore movies, TV shows, and anime.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {discoverCards.map((card) => {
                const targetTo =
                  card.mediaType === 'movie'
                    ? `/movie/${card.id}`
                    : `/episode-guide/${card.id}`;
                return (
                  <Link
                    key={card.id}
                    to={targetTo}
                    className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-[#334155]/60 bg-[#171C22]"
                  >
                    <MediaImage
                      src={card.posterUrl}
                      alt={card.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0F14] via-[#0A0F14]/35 to-transparent" />

                    <div className="absolute top-2.5 left-2.5">
                      {card.hasPlotGuide ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#064E3B]/90 border border-[#10B981]/50 px-2.5 py-0.5 text-[10px] font-semibold text-[#A7F3D0] backdrop-blur-md">
                          <Zap className="h-2.5 w-2.5 fill-current" />
                          Plot Guide
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-[#334155]/70 px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F1F5F9] backdrop-blur-md">
                          <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                          {card.rating.toFixed(1)}
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-3 bottom-3">
                      <p className="truncate font-display text-[15px] leading-tight text-[#F1F5F9]">
                        {card.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#CBD5E1]/85">
                        {card.subtitle}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </MobileShell>
  );
}
