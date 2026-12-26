import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Sparkles,
  Star,
} from 'lucide-react';
import { memoryPath } from '../utils/diary';
import { BackButton } from '../components/BackButton';
import { EpisodeBadge } from '../components/EpisodeBadge';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { salistaApi } from '../lib/api';
import { useSalista } from '../store/SalistaContext';
import type {
  EpisodeClassification,
  SeasonOption,
  SeriesItem,
} from '../types/media';

type GuideFilter = 'all' | EpisodeClassification;

const FILTER_CHIPS: { key: GuideFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'canon', label: 'Plot Only' },
  { key: 'filler', label: 'Filler' },
  { key: 'mixed', label: 'Mixed' },
  { key: 'recap', label: 'Recap' },
];

function formatModelLabel(model?: string | null): string {
  if (!model) return 'AI Verified';
  if (model.includes('gemini')) return 'AI Verified • Gemini';
  if (model.includes('70b')) return 'AI Verified • Llama 3.3 70B';
  return 'AI Verified • Workers AI';
}

export function EpisodeGuidePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const resumeEpisode = Number(params.get('resume'));
  const resumePending = useRef(false);
  const { state, trackSeries, removeSeries, toggleEpisodeWatched, requireAccount } = useSalista();

  const [filter, setFilter] = useState<GuideFilter>(
    state.user.autoHideFiller ? 'canon' : 'all',
  );
  const [seasonParam, setSeasonParam] = useState(1);
  const [seasons, setSeasons] = useState<SeasonOption[]>([]);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [lastVisiblePage, setLastVisiblePage] = useState(1);
  const [catalogSeries, setCatalogSeries] = useState<SeriesItem | null>(null);
  const [aiVerified, setAiVerified] = useState(false);
  const [coverage, setCoverage] = useState(0);
  const [source, setSource] = useState('');
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trackedSeries = state.series.find((s) => s.id === id);
  const completion = trackedSeries?.status === 'watched'
    ? state.memories.find(m => m.id === trackedSeries.completionMemoryId) : undefined;

  useEffect(() => {
    resumePending.current = Number.isSafeInteger(resumeEpisode) && resumeEpisode > 0;
    setSeasonParam(1);
    setCatalogSeries(null);
    setCoverage(0);
    setAiVerified(false);
    setSource('');
    setSeasons([]);
  }, [id, resumeEpisode]);

  useEffect(() => {
    setFilter(state.user.autoHideFiller ? 'canon' : 'all');
  }, [id, state.user.autoHideFiller]);

  useEffect(() => {
    if (!id) return;
    if (!id.startsWith('kitsu-') && !id.startsWith('al-') && !id.startsWith('tvmaze-')) return;

    let active = true;
    setLoading(true);
    setError(null);
    void salistaApi.getCatalogSeries(id, seasonParam).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok && res.data?.series) {
        // Use the provider's season sizes rather than assuming a fixed page length.
        if (resumePending.current) {
          resumePending.current = false;
          let end = 0;
          const parts = res.data.seasons?.filter((option) => option.seriesId === id) ?? [];
          const pageSize = res.data.series.episodes.length;
          // A franchise can have a separate series ID for each season and
          // pagination inside that season, independent of its season list.
          const targetPage = parts.length <= 1 && pageSize && res.data.hasNextPage
            ? Math.min(Math.ceil(resumeEpisode / pageSize), res.data.lastVisiblePage)
            : parts.find((part) => {
                end += part.episodeCount;
                return end >= resumeEpisode;
              })?.seasonParam;
          if (targetPage && targetPage !== seasonParam) {
            setLoading(true);
            setSeasonParam(targetPage);
            return;
          }
        }
        setCatalogSeries(res.data.series);
        setSeasons(res.data.seasons ?? []);
        setHasNextPage(res.data.hasNextPage);
        setLastVisiblePage(res.data.lastVisiblePage);
        setAiVerified(Boolean(res.data.aiVerified));
        setCoverage(res.data.aiVerifiedCount ?? 0);
        setSource(res.data.source);
        setAiModel(res.data.aiModel ?? null);
      } else {
        setError(res.error || 'Could not load episodes from API.');
      }
    });

    return () => {
      active = false;
    };
  }, [id, seasonParam, resumeEpisode]);

  const handleSelectSeason = (option: SeasonOption) => {
    if (loading || aiRunning) return;
    if (option.seriesId !== id) {
      navigate(`/episode-guide/${option.seriesId}`, { replace: true });
    } else if (option.seasonParam !== seasonParam) {
      setSeasonParam(option.seasonParam);
      setFilter('all');
    }
  };

  const handleRunAiAnalysis = async () => {
    if (!id || aiRunning) return;
    if (!requireAccount('run on-demand AI episode analysis')) return;
    setAiRunning(true);
    setError(null);
    const res = await salistaApi.classifySeriesWithAi(id, seasonParam, true);
    setAiRunning(false);
    if (res.ok && res.data?.series) {
      setCatalogSeries(res.data.series);
      setSeasons(res.data.seasons ?? seasons);
      setAiVerified(Boolean(res.data.aiVerified));
      setCoverage(res.data.aiVerifiedCount ?? 0);
      setSource(res.data.source);
      setAiModel(res.data.aiModel ?? null);
    } else {
      setError(res.error || 'AI analysis failed. Please try again.');
    }
  };

  // Merge live catalog episodes with user's D1 watched checkboxes
  const series: SeriesItem | null = useMemo(() => {
    if (catalogSeries?.id === id) {
      const watched = new Map(trackedSeries?.episodes.map(ep => [ep.id, ep.watched]));
      return {
        ...catalogSeries,
        status: trackedSeries?.status ?? catalogSeries.status,
        watchedEpisodes: trackedSeries?.watchedEpisodes ?? 0,
        episodes: catalogSeries.episodes.map((ep) => ({
          ...ep,
          watched: watched.get(ep.id) ?? (ep.episodeNumber <= (trackedSeries?.watchedThrough ?? 0)),
        })),
      };
    }
    return trackedSeries ?? null;
  }, [catalogSeries, trackedSeries, id]);

  const visibleEpisodes = useMemo(() => {
    if (!series) return [];
    if (filter === 'all') return series.episodes;
    return series.episodes.filter((ep) => ep.classification === filter);
  }, [series, filter]);

  const currentSeasonObj = seasons.find((s) => s.isCurrent) ?? seasons[0];
  const isPartGrouped = seasons.some((s) => s.label.startsWith('Part '));

  if (loading && !series) {
    return (
      <MobileShell>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center text-[#94A3B8]">
          <Loader2 className="h-7 w-7 animate-spin text-[#FFC174]" />
          <p className="text-sm font-medium text-[#F1F5F9]">
            Loading seasons &amp; Plot vs. Filler guide...
          </p>
          <p className="text-xs text-[#94A3B8]">
            Grouping seasons and checking episodes with Salista AI
          </p>
        </div>
      </MobileShell>
    );
  }

  if (!series) {
    return (
      <MobileShell>
        <div className="p-5 space-y-6">
          <BackButton />
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center">
            <p className="font-display text-lg text-[#F1F5F9]">
              {error || 'Episode guide unavailable'}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Search any anime or TV show to inspect its AI Plot &amp; Filler guide.
            </p>
            <button
              type="button"
              onClick={() => navigate('/search?type=anime')}
              className="mt-4 rounded-full bg-[#F59E0B] px-5 py-2 text-xs font-semibold text-[#2A1700]"
            >
              Search Anime &amp; TV
            </button>
          </div>
        </div>
      </MobileShell>
    );
  }

  const watchedInSeason = series.episodes.filter((ep) => ep.watched).length;
  const totalInSeason = series.episodes.length;
  const countSum = Math.max(
    1,
    series.counts.canon +
      series.counts.filler +
      series.counts.mixed +
      series.counts.recap,
  );

  return (
    <MobileShell>
      <div className="animate-salista-enter pb-10">
        {/* Hero Backdrop */}
        <div className="relative h-[204px] w-full overflow-hidden bg-[#0A0F14]">
          <MediaImage
            src={series.backdropUrl || series.posterUrl}
            alt={series.title}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0F14]/55 via-[#0F141A]/45 to-[#0F141A]" />

          <div className="absolute inset-x-5 top-5 flex items-center justify-between gap-2">
            <BackButton />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  trackedSeries ? removeSeries(series.id) : trackSeries(series)
                }
                title={trackedSeries ? 'Tap to remove from tracked list' : 'Track this series'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold backdrop-blur-md transition ${
                  trackedSeries
                    ? 'bg-[#064E3B]/90 border border-[#10B981]/50 text-[#A7F3D0] hover:bg-[#93000A]/80 hover:border-[#FFB4AB]/50 hover:text-[#FFB4AB]'
                    : 'bg-[#F59E0B] text-[#2A1700] hover:bg-[#FFC174]'
                }`}
              >
                {trackedSeries ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    Tracking
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Track Series
                  </>
                )}
              </button>

              <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-[#334155]/80 px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[#F1F5F9] backdrop-blur-md">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                {series.overallRating.toFixed(1)}
              </span>
            </div>
          </div>

          <div className="absolute inset-x-5 bottom-4">
            <p className="text-xs font-semibold text-[#FFC174]">
              {series.seasonFullLabel}
            </p>
            <h1 className="mt-0.5 font-display text-[25px] leading-[30px] tracking-[-0.2px] text-[#F1F5F9]">
              {series.title}
            </h1>
          </div>
        </div>

        <div className="px-5 mt-3 space-y-4">
          {/* Grouped Seasons Selector Bar */}
          {seasons.length > 1 && (
            <section aria-label="Seasons" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                  <Layers className="h-3.5 w-3.5 text-[#FFC174]" />
                  {isPartGrouped ? 'Story Parts' : 'All Seasons'} ({seasons.length})
                </span>
                {loading && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#FFC174]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Switching...
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {seasons.map((opt) => (
                  <button
                    key={`${opt.seriesId}-${opt.seasonParam}-${opt.seasonNumber}`}
                    type="button"
                    disabled={loading || aiRunning}
                    onClick={() => handleSelectSeason(opt)}
                    className={`shrink-0 rounded-2xl px-3.5 py-2 text-left transition-all duration-120 ease-out border ${
                      opt.isCurrent
                        ? 'bg-[#F59E0B] border-[#F59E0B] text-[#2A1700] shadow-[0_4px_14px_rgba(245,158,11,0.28)]'
                        : 'bg-[#171C22] border-[#334155]/75 text-[#CBD5E1] hover:border-[#FFC174]/50 hover:bg-[#1B2026]'
                    }`}
                  >
                    <p className="text-xs font-bold leading-tight">
                      {opt.label}
                    </p>
                    {opt.subtitle && (
                      <p
                        className={`mt-0.5 max-w-[130px] truncate text-[10px] font-medium ${
                          opt.isCurrent ? 'text-[#2A1700]/80' : 'text-[#94A3B8]'
                        }`}
                      >
                        {opt.subtitle}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {completion && (
            <Link className="tracker-memory" to={memoryPath(completion.id)}>
              <Check size={16} /> Finished · View memory
              <ChevronRight size={16} className="ml-auto" />
            </Link>
          )}

          {/* Episode Checklist Summary Card + AI Controls */}
          <section className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[17px] text-[#F1F5F9]">
                {currentSeasonObj ? `${currentSeasonObj.label} Guide` : 'Episode Guide'}
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#FFC174]">
                {watchedInSeason} / {totalInSeason} watched
              </span>
            </div>

            {/* AI Status & Re-analyze Bar */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F141A]/85 border border-[#334155]/55 px-3 py-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles
                  className={`h-3.5 w-3.5 shrink-0 ${
                    aiVerified ? 'text-[#10B981]' : 'text-[#FFC174]'
                  }`}
                />
                <span className="truncate text-[11px] font-semibold text-[#CBD5E1]">
                  {aiRunning
                    ? 'AI analyzing episodes...'
                    : aiVerified
                      ? formatModelLabel(aiModel)
                      : coverage > 0
                        ? `AI checked ${coverage}/${totalInSeason} episodes`
                        : source.endsWith('-afl') ? 'AnimeFillerList Guide' : 'Episode guide'}
                </span>
              </div>

              <button
                type="button"
                disabled={aiRunning || loading}
                onClick={handleRunAiAnalysis}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#3B2E1F] border border-[#F59E0B]/45 px-2.5 py-1 text-[11px] font-semibold text-[#FFC174] hover:bg-[#F59E0B] hover:text-[#2A1700] transition disabled:opacity-50"
              >
                {aiRunning ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {aiVerified ? 'Re-analyze' : 'AI Verify'}
              </button>
            </div>

            {error && (
              <p className="rounded-xl bg-[#93000A]/40 border border-[#FFB4AB]/40 px-3 py-2 text-xs text-[#FFB4AB]">
                {error}
              </p>
            )}

            {/* 4-Color Horizontal Segmented Bar */}
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#252A31] gap-0.5"
              aria-label="Episode type breakdown"
            >
              {series.counts.canon > 0 && (
                <div
                  className="bg-[#10B981]"
                  style={{ width: `${(series.counts.canon / countSum) * 100}%` }}
                />
              )}
              {series.counts.mixed > 0 && (
                <div
                  className="bg-[#38BDF8]"
                  style={{ width: `${(series.counts.mixed / countSum) * 100}%` }}
                />
              )}
              {series.counts.filler > 0 && (
                <div
                  className="bg-[#94A3B8]"
                  style={{ width: `${(series.counts.filler / countSum) * 100}%` }}
                />
              )}
              {series.counts.recap > 0 && (
                <div
                  className="bg-[#F472B6]"
                  style={{ width: `${(series.counts.recap / countSum) * 100}%` }}
                />
              )}
            </div>

            {/* 2x2 Color-Dot Legend */}
            <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs">
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                <span>Plot (Canon):</span>
                <span className="font-mono-tabular font-semibold text-[#F1F5F9]">
                  {series.counts.canon}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
                <span>Filler:</span>
                <span className="font-mono-tabular font-semibold text-[#F1F5F9]">
                  {series.counts.filler}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
                <span>Mixed Canon:</span>
                <span className="font-mono-tabular font-semibold text-[#F1F5F9]">
                  {series.counts.mixed}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F472B6]" />
                <span>Recap / Special:</span>
                <span className="font-mono-tabular font-semibold text-[#F1F5F9]">
                  {series.counts.recap}
                </span>
              </div>
            </div>
          </section>

          {/* Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {FILTER_CHIPS.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setFilter(chip.key)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-120 ease-out ${
                    active
                      ? 'bg-[#F59E0B] text-[#2A1700]'
                      : 'bg-[#171C22] border border-[#334155]/75 text-[#CBD5E1] hover:bg-[#252A31]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Sub-pagination only when a single anime season itself has >50 episodes (e.g. Naruto Shippuden inside Naruto franchise) */}
          {lastVisiblePage > 1 && !isPartGrouped && (
            <div className="flex items-center justify-between rounded-xl bg-[#171C22] border border-[#334155]/60 px-3 py-2 text-xs">
              <button
                type="button"
                disabled={seasonParam <= 1 || loading || aiRunning}
                onClick={() => setSeasonParam((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 font-semibold text-[#FFC174] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev Eps
              </button>
              <span className="font-mono-tabular text-[#CBD5E1]">
                {loading ? 'Loading...' : `Part ${seasonParam} of ${lastVisiblePage}`}
              </span>
              <button
                type="button"
                disabled={!hasNextPage || loading || aiRunning}
                onClick={() => setSeasonParam((p) => p + 1)}
                className="inline-flex items-center gap-1 font-semibold text-[#FFC174] disabled:opacity-40"
              >
                Next Eps
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Interactive Episode Checklist Rows */}
          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-2xl bg-[#171C22] border border-[#334155]/40 animate-pulse"
                />
              ))}
            </div>
          ) : visibleEpisodes.length === 0 ? (
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#CBD5E1]">
                No episodes in this category for this season.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleEpisodes.map((ep) => (
                <button
                  key={ep.id}
                  type="button"
                  aria-pressed={ep.watched}
                  onClick={() => toggleEpisodeWatched(series.id, ep.id, series)}
                  className={`w-full text-left rounded-2xl p-3.5 transition-all duration-150 flex items-start gap-3 ${
                    ep.watched
                      ? 'bg-[#1B2026] border border-[#F59E0B]/45'
                      : 'bg-[#171C22] border border-[#334155]/60 hover:border-[#475569]'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-120 ${
                      ep.watched
                        ? 'bg-[#F59E0B] border-[#F59E0B] text-[#2A1700]'
                        : 'bg-transparent border-[#475569] text-transparent'
                    }`}
                    aria-hidden
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular text-xs font-semibold text-[#CBD5E1]">
                          {ep.code}
                        </span>
                        <EpisodeBadge type={ep.classification} />
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[11px] text-[#94A3B8]">
                        {ep.runtime}
                        {ep.skipRecommended ? ' • Skip' : ''}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[15px] font-semibold leading-snug text-[#F1F5F9]">
                      {ep.title}
                    </p>
                    <p className="mt-1 text-xs leading-[18px] text-[#94A3B8]">
                      {ep.notes}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
