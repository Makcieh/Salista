import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, MapPin, Star, Trash2 } from 'lucide-react';
import { memoryPath } from '../utils/diary';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

export function TimelinePage() {
  const navigate = useNavigate();
  const { state, requireAccount, removeMemory } = useSalista();
  const [selectedMonth, setSelectedMonth] = useState<string>('All Memories');

  const months = useMemo(() => {
    const unique = Array.from(new Set(state.memories.filter((m) => m.photoUrl).map((m) => m.monthKey)));
    return ['All Memories', ...unique];
  }, [state.memories]);

  const filtered = useMemo(() => {
    return state.memories.filter((m) => m.photoUrl && (selectedMonth === 'All Memories' || m.monthKey === selectedMonth));
  }, [state.memories, selectedMonth]);

  return (
    <MobileShell>
      <div className="animate-salista-enter px-5 pt-5 pb-10 space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackButton to="/library" />
            <div>
              <h1 className="font-display text-[22px] leading-tight text-[#F1F5F9]">
                Watch Timeline
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Chronological cinema photo diary
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (requireAccount('upload watch-time photos')) {
                navigate('/add-movie');
              }
            }}
            aria-label="Add watch photo"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] shadow-[0_6px_18px_rgba(245,158,11,0.3)] transition hover:bg-[#FFC174] active:scale-95"
          >
            <Camera className="h-[18px] w-[18px] stroke-[2.2]" />
          </button>
        </header>

        {months.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {months.map((month) => {
              const active = selectedMonth === month;
              return (
                <button
                  key={month}
                  type="button"
                  onClick={() => setSelectedMonth(month)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#F59E0B] text-[#2A1700]'
                      : 'bg-[#171C22] border border-[#334155]/75 text-[#CBD5E1] hover:bg-[#252A31]'
                  }`}
                >
                  {month}
                </button>
              );
            })}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B2E1F] text-[#FFC174]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base text-[#F1F5F9]">
                Your photo timeline is empty
              </p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Snap a watch-night photo when logging a movie to build your timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (requireAccount('save watch-time photos')) {
                  navigate('/add-movie');
                }
              }}
              className="rounded-full bg-[#F59E0B] px-5 py-2.5 text-xs font-semibold text-[#2A1700] hover:bg-[#FFC174] transition"
            >
              Log First Watch Photo
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((mem) => {
              const targetUrl = memoryPath(mem.id);

              return (
                <article
                  key={mem.id}
                  className="relative overflow-hidden rounded-2xl bg-[#171C22] border border-[#334155]/65 shadow-lg"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this memory and its photo?')) void removeMemory(mem.id);
                    }}
                    aria-label={`Delete memory for ${mem.title}`}
                    title="Delete watch memory"
                    className="absolute left-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-[#0A0F14]/80 border border-white/15 text-[#CBD5E1] hover:text-[#FFB4AB] backdrop-blur-md transition active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <Link to={targetUrl} className="block group">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0F14]">
                      <MediaImage
                        src={mem.photoUrl}
                        alt={mem.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {mem.rating > 0 && <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-white/15 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#FFC174] backdrop-blur-md">
                        <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                        {mem.rating.toFixed(1)}
                      </div>}
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#FFC174]">
                        <span className="font-mono-tabular">{mem.watchedAtLabel}</span>
                        {mem.location && <>
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                          <span className="truncate">{mem.location}</span>
                        </>}
                      </div>

                      <h2 className="font-display text-[18px] leading-snug text-[#F1F5F9] group-hover:text-[#FFC174] transition">
                        {mem.title}
                        {mem.subtitle ? ` • ${mem.subtitle}` : ''}
                      </h2>

                      {mem.note && <p className="text-[13px] leading-[20px] text-[#CBD5E1] italic">
                        “{mem.note}”
                      </p>}
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
