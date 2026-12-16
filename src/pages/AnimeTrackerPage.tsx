import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpDown, Check, RotateCcw, Search, Star, Trash2, Zap } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

type FormatFilter = 'All' | 'Anime' | 'TV Shows';
type SortMode = 'Recent' | 'Top Rated' | 'A–Z';

const SORT_ORDER: SortMode[] = ['Recent', 'Top Rated', 'A–Z'];

export function AnimeTrackerPage() {
  const { state, toggleSeriesStatus, removeSeries } = useSalista();
  const [statusTab, setStatusTab] = useState<'watching' | 'watched'>('watching');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('All');
  const [sortMode, setSortMode] = useState<SortMode>('Recent');

  const watchingCount = state.series.filter((s) => s.status === 'watching').length;
  const watchedCount = state.series.filter((s) => s.status === 'watched').length;

  const cycleSort = () => {
    setSortMode((prev) => {
      const idx = SORT_ORDER.indexOf(prev);
      return SORT_ORDER[(idx + 1) % SORT_ORDER.length];
    });
  };

  const visibleSeries = useMemo(() => {
    const list = state.series.filter((s) => {
      const matchesStatus = s.status === statusTab;
      const matchesFormat =
        formatFilter === 'All' ||
        (formatFilter === 'Anime' && s.mediaType === 'anime') ||
        (formatFilter === 'TV Shows' && s.mediaType === 'series');
      return matchesStatus && matchesFormat;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'Top Rated') return b.rating - a.rating;
      if (sortMode === 'A–Z') return a.title.localeCompare(b.title);
      return b.updatedAt - a.updatedAt;
    });
  }, [state.series, statusTab, formatFilter, sortMode]);

  return (
    <MobileShell showNav>
      <div className="animate-salista-enter px-5 pt-6 space-y-5">
        <header>
          <h1 className="font-display text-[26px] leading-[32px] tracking-[-0.2px] text-[#F1F5F9]">
            Series &amp; Anime
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Track Plot vs. Filler progress across shows you watch.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#171C22] border border-[#334155]/70 p-1">
          <button
            type="button"
            onClick={() => setStatusTab('watching')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-all duration-120 ease-out ${
              statusTab === 'watching'
                ? 'bg-[#F59E0B] text-[#2A1700] shadow-sm'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Watching ({watchingCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusTab('watched')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-all duration-120 ease-out ${
              statusTab === 'watched'
                ? 'bg-[#F59E0B] text-[#2A1700] shadow-sm'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Watched ({watchedCount})
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['All', 'Anime', 'TV Shows'] as FormatFilter[]).map((chip) => {
              const active = formatFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setFormatFilter(chip)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#3B2E1F] border border-[#F59E0B]/70 text-[#FFC174]'
                      : 'bg-[#171C22] border border-[#334155]/75 text-[#CBD5E1] hover:bg-[#252A31]'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={cycleSort}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#171C22] border border-[#334155]/75 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#FFC174]/50 hover:text-[#F1F5F9] transition"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-[#FFC174]" />
            {sortMode}
          </button>
        </div>

        {visibleSeries.length === 0 ? (
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#064E3B] text-[#10B981]">
              <Zap className="h-5 w-5 fill-current" />
            </div>
            <div>
              <p className="font-display text-base text-[#F1F5F9]">
                {state.series.length === 0 ? 'No series tracked yet' : 'No shows in this filter'}
              </p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Search any anime or TV show to check Plot vs. Filler episodes and tap Track Series.
              </p>
            </div>
            <Link
              to="/search?type=anime"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-5 py-2.5 text-xs font-semibold text-[#2A1700] hover:bg-[#FFC174] transition"
            >
              <Search className="h-3.5 w-3.5" />
              Find Anime &amp; TV Shows
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSeries.map((show) => {
              const pct = Math.round(
                (show.watchedEpisodes / Math.max(1, show.totalEpisodes)) * 100,
              );
              const isAnime = show.mediaType === 'anime';
              const isFillerNext = show.nextCueLabel.toLowerCase().includes('filler');

              return (
                <article
                  key={show.id}
                  className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-3 transition hover:border-[#475569]"
                >
                  <div className="flex gap-3">
                    <Link
                      to={`/episode-guide/${show.id}`}
                      className="h-[92px] w-[64px] shrink-0 overflow-hidden rounded-xl bg-[#252A31]"
                    >
                      <MediaImage
                        src={show.posterUrl}
                        alt={show.title}
                        className="h-full w-full object-cover"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-semibold ${
                              isAnime ? 'text-[#FFC174]' : 'text-[#8ED5FF]'
                            }`}
                          >
                            {show.formatLabel} • {show.seasonLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-[#F1F5F9]">
                            <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                            {show.overallRating.toFixed(1)}
                          </span>
                        </div>

                        <Link
                          to={`/episode-guide/${show.id}`}
                          className="mt-0.5 block truncate font-display text-[16px] text-[#F1F5F9] hover:text-[#FFC174] transition"
                        >
                          {show.title}
                        </Link>

                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span className="font-mono-tabular text-[#CBD5E1]">
                            {show.watchedEpisodes} / {show.totalEpisodes} Eps
                          </span>
                          <span
                            className={`font-semibold ${
                              isFillerNext ? 'text-[#94A3B8]' : 'text-[#10B981]'
                            }`}
                          >
                            {show.nextCueLabel}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#30353C]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isFillerNext ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#334155]/45 pt-2.5">
                    <Link
                      to={`/episode-guide/${show.id}`}
                      className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
                    >
                      Open Plot Guide →
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleSeriesStatus(show.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition active:scale-95 ${
                          show.status === 'watching'
                            ? 'bg-[#252A31] border border-[#334155] text-[#F1F5F9] hover:bg-[#30353C]'
                            : 'bg-[#3B2E1F] border border-[#F59E0B]/40 text-[#FFC174] hover:bg-[#F59E0B] hover:text-[#2A1700]'
                        }`}
                      >
                        {show.status === 'watching' ? (
                          <>
                            <Check className="h-3 w-3 text-[#10B981]" />
                            Mark Watched
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3 w-3" />
                            Rewatch
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeSeries(show.id)}
                        aria-label={`Remove ${show.title} from list`}
                        title={`Remove ${show.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-[#252A31] border border-[#334155] text-[#94A3B8] hover:border-[#FFB4AB]/50 hover:text-[#FFB4AB] transition active:scale-95"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
