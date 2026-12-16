import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, MapPin, Star } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

export function TimelinePage() {
  const navigate = useNavigate();
  const { state } = useSalista();
  const [selectedMonth, setSelectedMonth] = useState<string>('All Memories');

  const months = useMemo(() => {
    const unique = Array.from(new Set(state.memories.map((m) => m.monthKey)));
    return ['All Memories', ...unique];
  }, [state.memories]);

  const filtered = useMemo(() => {
    if (selectedMonth === 'All Memories') return state.memories;
    return state.memories.filter((m) => m.monthKey === selectedMonth);
  }, [state.memories, selectedMonth]);

  return (
    <MobileShell>
      <div className="animate-salista-enter px-5 pt-5 pb-10 space-y-5">
        {/* Header */}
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
            onClick={() => navigate('/add-movie')}
            aria-label="Add watch photo"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] shadow-[0_6px_18px_rgba(245,158,11,0.3)] transition hover:bg-[#FFC174] active:scale-95"
          >
            <Camera className="h-[18px] w-[18px] stroke-[2.2]" />
          </button>
        </header>

        {/* Month Filter Pills */}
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

        {/* Photo Diary Feed */}
        <div className="space-y-4">
          {filtered.map((mem) => {
            const targetUrl =
              mem.mediaType === 'movie'
                ? `/movie/${mem.mediaId}`
                : `/episode-guide/${mem.mediaId}`;

            return (
              <article
                key={mem.id}
                className="overflow-hidden rounded-2xl bg-[#171C22] border border-[#334155]/65 shadow-lg"
              >
                <Link to={targetUrl} className="block group">
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0F14]">
                    <MediaImage
                      src={mem.photoUrl}
                      alt={mem.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#0A0F14]/80 border border-white/15 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#FFC174] backdrop-blur-md">
                      <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                      {mem.rating.toFixed(1)}
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#FFC174]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                      <span className="font-mono-tabular">{mem.shortDate}, 2026</span>
                      <span>•</span>
                      <span className="truncate">{mem.location}</span>
                    </div>

                    <h2 className="font-display text-[18px] leading-snug text-[#F1F5F9] group-hover:text-[#FFC174] transition">
                      {mem.title}
                      {mem.subtitle ? ` • ${mem.subtitle}` : ''}
                    </h2>

                    <p className="text-[13px] leading-[20px] text-[#CBD5E1] italic">
                      “{mem.note}”
                    </p>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </MobileShell>
  );
}
