import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  LogOut,
  Plus,
  Star,
  Zap,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { ARTWORK } from '../data/seedData';
import { useSalista } from '../store/SalistaContext';

export function LibraryPage() {
  const navigate = useNavigate();
  const { state, stats, backendMode, signOut } = useSalista();

  const nextWatchlistItem = state.watchlist[0];
  const compactMemory = state.memories.find((m) => m.mediaId === 'dune-horizon-zero') ?? state.memories[0];
  const featuredMemory = state.memories.find((m) => m.mediaId === 'starlight-grimoire') ?? state.memories[1] ?? state.memories[0];

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-6 space-y-6">
        {/* Header */}
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] leading-[32px] tracking-[-0.2px] text-[#F1F5F9]">
              Library
            </h1>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Every film rated, every watch-night photo saved.
            </p>
          </div>

          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[#FFC174]/45 bg-[#1B2026]">
            <MediaImage
              src={state.user.avatarUrl}
              alt={state.user.name}
              className="h-full w-full object-cover"
            />
          </div>
        </header>

        {/* High-Contrast 2-Column Bento Grid */}
        <section aria-label="Library overview" className="grid grid-cols-2 gap-3">
          {/* Top-Left: Movies Dark Card */}
          <Link
            to="/add-movie"
            className="flex flex-col justify-between rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 min-h-[128px] transition hover:border-[#F59E0B]/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#CBD5E1]">Movies</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#252A31] text-[#FFC174]">
                <Plus className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display text-[30px] leading-none text-[#FFC174] font-mono-tabular">
                {stats.watchedMoviesCount}
              </p>
              <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                Watched &amp; rated
              </p>
            </div>
          </Link>

          {/* Top-Right: High-Contrast White Photos Card */}
          <Link
            to="/timeline"
            className="flex flex-col justify-between rounded-2xl bg-white text-[#171C22] p-4 min-h-[128px] shadow-lg transition hover:bg-[#F8F9FF]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171C22]">Photos</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F1F5F9] text-[#171C22]">
                <Camera className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="font-display text-[30px] leading-none text-[#B45309] font-mono-tabular">
                {stats.photosCount}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-[#475569]">
                Watch-time memories
              </p>
            </div>
          </Link>

          {/* Mid-Left: Full-Bleed Watch-Time Photo Showcase Tile */}
          <Link
            to="/timeline"
            className="group relative overflow-hidden rounded-2xl border border-[#334155]/65 bg-[#171C22] min-h-[128px]"
          >
            <MediaImage
              src={compactMemory?.photoUrl ?? ARTWORK.watchPhotoImax}
              alt="Watch-time photo highlight"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0F14]/85 via-transparent to-transparent" />
            <span className="absolute left-3 bottom-2.5 text-[11px] font-semibold text-white">
              Photo Diary →
            </span>
          </Link>

          {/* Mid-Right: Series Dark Card */}
          <Link
            to="/tracker"
            className="flex flex-col justify-between rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 min-h-[128px] transition hover:border-[#10B981]/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#CBD5E1]">Series</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#064E3B] text-[#10B981]">
                <Zap className="h-4 w-4 fill-current" />
              </span>
            </div>
            <div>
              <p className="font-display text-[30px] leading-none text-[#FFC174] font-mono-tabular">
                {stats.seriesCount}
              </p>
              <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                {stats.plotEpisodesWatched} plot eps watched
              </p>
            </div>
          </Link>

          {/* Bottom Full-Width Warm Peach Watchlist Card */}
          <Link
            to="/watchlist"
            className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-[#F6E2D3] text-[#2A180D] p-4 shadow-md transition hover:brightness-95"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#72351B]">
                Watchlist • {stats.watchlistBadgeCount} Saved
              </p>
              <p className="mt-1 truncate font-display text-[17px] text-[#2A180D]">
                {nextWatchlistItem
                  ? `Next: ${nextWatchlistItem.title} (${nextWatchlistItem.metaPrimary})`
                  : 'All caught up — add your next film'}
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2A180D] text-[#F6E2D3]">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* Watch Memories Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[19px] text-[#F1F5F9]">
              Watch Memories
            </h2>
            <Link
              to="/add-movie"
              className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
            >
              + Log new
            </Link>
          </div>

          {/* Compact Movie Memory Row */}
          {compactMemory && (
            <Link
              to={`/movie/${compactMemory.mediaId}`}
              className="flex items-center gap-3 rounded-2xl bg-[#171C22] border border-[#334155]/60 p-2.5 transition hover:border-[#F59E0B]/45"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#252A31]">
                <MediaImage
                  src={compactMemory.photoUrl}
                  alt={compactMemory.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F1F5F9]">
                  {compactMemory.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                  <span className="font-mono-tabular">{compactMemory.shortDate}</span> • {compactMemory.shortLocation}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#252A31] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#FFC174]">
                <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                {compactMemory.rating.toFixed(1)}
              </span>
            </Link>
          )}

          {/* Featured Wide Photo Memory Card */}
          {featuredMemory && (
            <Link
              to="/timeline"
              className="block overflow-hidden rounded-2xl bg-[#171C22] border border-[#334155]/60 transition hover:border-[#F59E0B]/45"
            >
              <div className="relative aspect-[16/9] w-full bg-[#0A0F14]">
                <MediaImage
                  src={featuredMemory.photoUrl}
                  alt={featuredMemory.title}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0F14]/90 via-transparent to-transparent" />
                <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[15px] text-white">
                      {featuredMemory.title}
                      {featuredMemory.subtitle ? ` • ${featuredMemory.subtitle}` : ''}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-[11px] text-[#CBD5E1]">
                      {featuredMemory.shortDate} • {featuredMemory.shortLocation}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-white/15 px-2.5 py-0.5 font-mono-tabular text-xs font-semibold text-[#FFC174]">
                    <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                    {featuredMemory.rating.toFixed(1)}
                  </span>
                </div>
              </div>
            </Link>
          )}
        </section>

        {/* Account Footer Card */}
        <section className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-[#F1F5F9]">
                {state.user.name}
              </p>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  backendMode === 'cloudflare'
                    ? 'bg-[#064E3B] text-[#A7F3D0]'
                    : 'bg-[#252A31] text-[#94A3B8]'
                }`}
              >
                {backendMode === 'cloudflare' ? 'Cloudflare D1' : 'Local'}
              </span>
            </div>
            <p className="truncate font-mono-tabular text-xs text-[#94A3B8]">
              {state.user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B91C1C] active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </section>
      </div>
    </MobileShell>
  );
}
