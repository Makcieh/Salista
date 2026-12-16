import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Star } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { EpisodeBadge } from '../components/EpisodeBadge';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';
import type { EpisodeClassification } from '../types/media';

type GuideFilter = 'all' | EpisodeClassification;

const FILTER_CHIPS: { key: GuideFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'canon', label: 'Plot Only' },
  { key: 'mixed', label: 'Mixed' },
  { key: 'filler', label: 'Filler' },
  { key: 'recap', label: 'Recap' },
];

export function EpisodeGuidePage() {
  const { id } = useParams();
  const { state, toggleEpisodeWatched } = useSalista();
  const [filter, setFilter] = useState<GuideFilter>('all');

  const series =
    state.series.find((s) => s.id === id) ?? state.series[0];

  const watchedInList = series.episodes.filter((ep) => ep.watched).length;
  const totalInList = series.episodes.length;

  const countSum = Math.max(
    1,
    series.counts.canon +
      series.counts.filler +
      series.counts.mixed +
      series.counts.recap,
  );

  const visibleEpisodes = useMemo(() => {
    if (filter === 'all') return series.episodes;
    return series.episodes.filter((ep) => ep.classification === filter);
  }, [series.episodes, filter]);

  return (
    <MobileShell>
      <div className="animate-salista-enter pb-10">
        {/* Hero Backdrop */}
        <div className="relative h-[196px] w-full overflow-hidden bg-[#0A0F14]">
          <MediaImage
            src={series.backdropUrl}
            alt={series.title}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0F14]/55 via-[#0F141A]/45 to-[#0F141A]" />

          {/* Top Controls */}
          <div className="absolute inset-x-5 top-5 flex items-center justify-between">
            <BackButton />
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-[#334155]/80 px-3 py-1 font-mono-tabular text-xs font-semibold text-[#F1F5F9] backdrop-blur-md">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              {series.overallRating.toFixed(1)}
            </span>
          </div>

          {/* Title Block */}
          <div className="absolute inset-x-5 bottom-4">
            <p className="text-xs font-semibold text-[#FFC174]">
              {series.seasonFullLabel}
            </p>
            <h1 className="mt-0.5 font-display text-[26px] leading-[32px] tracking-[-0.2px] text-[#F1F5F9]">
              {series.title}
            </h1>
          </div>
        </div>

        <div className="px-5 mt-3 space-y-4">
          {/* Episode Checklist Summary Card */}
          <section className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] text-[#F1F5F9]">
                Episode Checklist
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#FFC174]">
                {watchedInList} / {totalInList} watched
              </span>
            </div>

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

          {/* Interactive Episode Checklist Rows */}
          {visibleEpisodes.length === 0 ? (
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#CBD5E1]">
                No episodes in this category.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleEpisodes.map((ep) => (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => toggleEpisodeWatched(series.id, ep.id)}
                  className={`w-full text-left rounded-2xl p-3.5 transition-all duration-150 flex items-start gap-3 ${
                    ep.watched
                      ? 'bg-[#1B2026] border border-[#F59E0B]/45'
                      : 'bg-[#171C22] border border-[#334155]/60 hover:border-[#475569]'
                  }`}
                >
                  {/* Circular Checkbox */}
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

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular text-xs font-semibold text-[#CBD5E1]">
                          {ep.code}
                        </span>
                        <EpisodeBadge type={ep.classification} />
                      </div>
                      <span
                        className={`shrink-0 font-mono-tabular text-[11px] ${
                          ep.skipRecommended
                            ? 'text-[#94A3B8]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {ep.runtime}
                        {ep.skipRecommended ? ' • Skip' : ''}
                      </span>
                    </div>

                    <p
                      className={`mt-1.5 text-[15px] font-semibold leading-snug ${
                        ep.watched ? 'text-[#F1F5F9]' : 'text-[#F1F5F9]'
                      }`}
                    >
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
