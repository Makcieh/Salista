import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, X } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';
import type { MediaType } from '../types/media';

type QueueFilter = 'All' | 'Movies' | 'Series';

export function WatchlistPage() {
  const navigate = useNavigate();
  const { state, addToWatchlist, removeFromWatchlist } = useSalista();
  const [filter, setFilter] = useState<QueueFilter>('All');
  const [showAddModal, setShowAddModal] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<MediaType>('movie');
  const [newMeta, setNewMeta] = useState('2h 04m');
  const [newGenre, setNewGenre] = useState('Sci-Fi • 8.3');

  const filtered = useMemo(() => {
    return state.watchlist.filter((item) => {
      if (filter === 'All') return true;
      if (filter === 'Movies') return item.mediaType === 'movie';
      return item.mediaType === 'series' || item.mediaType === 'anime';
    });
  }, [state.watchlist, filter]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addToWatchlist(newTitle, newType, newMeta, newGenre);
    setNewTitle('');
    setShowAddModal(false);
  };

  return (
    <MobileShell>
      <div className="animate-salista-enter px-5 pt-5 pb-10 space-y-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackButton to="/library" />
            <div>
              <h1 className="font-display text-[22px] leading-tight text-[#F1F5F9]">
                Watchlist Queue
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Up next for movie nights &amp; marathons
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            aria-label="Add to watchlist"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] shadow-[0_6px_18px_rgba(245,158,11,0.3)] transition hover:bg-[#FFC174] active:scale-95"
          >
            <Plus className="h-5 w-5 stroke-[2.4]" />
          </button>
        </header>

        {/* Filter Chips */}
        <div className="flex items-center gap-2">
          {(
            [
              { key: 'All', label: `All (${state.watchlist.length})` },
              { key: 'Movies', label: 'Movies' },
              { key: 'Series', label: 'Series' },
            ] as { key: QueueFilter; label: string }[]
          ).map((chip) => {
            const active = filter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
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

        {/* Queue Cards */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#171C22] border border-[#334155]/60 p-8 text-center">
            <p className="font-display text-base text-[#F1F5F9]">Queue is clear</p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Tap the amber + button to save your next movie or anime.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isAnime = item.mediaType === 'anime';
              return (
                <article
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl bg-[#171C22] border border-[#334155]/60 p-3"
                >
                  <div className="h-[80px] w-[58px] shrink-0 overflow-hidden rounded-xl bg-[#252A31]">
                    <MediaImage
                      src={item.posterUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[11px] font-semibold ${
                        isAnime ? 'text-[#10B981]' : 'text-[#FFC174]'
                      }`}
                    >
                      {item.badgeLabel}
                    </p>
                    <h2 className="mt-0.5 truncate font-display text-[16px] text-[#F1F5F9]">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                      <span className="font-mono-tabular">{item.metaPrimary}</span> • {item.metaSecondary}
                    </p>

                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (item.actionType === 'start') {
                            navigate(`/episode-guide/${item.seriesId ?? 'astral-blade'}`);
                          } else {
                            navigate(
                              `/add-movie?title=${encodeURIComponent(item.title)}&type=${item.mediaType}`,
                            );
                          }
                        }}
                        className="rounded-full bg-[#F59E0B] px-3.5 py-1.5 text-[11px] font-semibold text-[#2A1700] transition hover:bg-[#FFC174] active:scale-95"
                      >
                        {item.actionType === 'start' ? 'Start' : 'Log Watch'}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeFromWatchlist(item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="rounded-full bg-[#252A31] p-1.5 text-[#94A3B8] hover:text-[#FFB4AB] transition"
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

      {/* Add to Watchlist Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add to watchlist"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleAdd}
            className="animate-sheet-up w-full max-w-[372px] rounded-3xl bg-[#171C22] border border-[#334155] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-[#F1F5F9]">
                Add to Watchlist
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-[#94A3B8] hover:bg-[#252A31] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#0F141A] p-1 border border-[#334155]/70">
              {(['movie', 'series', 'anime'] as MediaType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setNewType(t);
                    setNewMeta(t === 'movie' ? '2h 04m' : '12 Eps');
                    setNewGenre(t === 'anime' ? '100% Canon' : 'Sci-Fi • 8.3');
                  }}
                  className={`rounded-full py-1.5 text-xs font-semibold capitalize transition ${
                    newType === t
                      ? 'bg-[#F59E0B] text-[#2A1700]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title (e.g., Solaris Echo)"
                className="w-full rounded-xl bg-[#0F141A] border border-[#334155] px-3.5 py-2.5 text-sm text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newMeta}
                  onChange={(e) => setNewMeta(e.target.value)}
                  placeholder="Runtime / Eps"
                  className="rounded-xl bg-[#0F141A] border border-[#334155] px-3 py-2 text-xs text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
                />
                <input
                  type="text"
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value)}
                  placeholder="Genre / Canon"
                  className="rounded-xl bg-[#0F141A] border border-[#334155] px-3 py-2 text-xs text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#F59E0B] py-3 text-sm font-semibold text-[#2A1700] hover:bg-[#FFC174] transition"
            >
              Save to Queue
            </button>
          </form>
        </div>
      )}
    </MobileShell>
  );
}
