import { useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Camera,
  MapPin,
  MoreVertical,
  Play,
  Star,
  X,
  BookmarkPlus,
  Plus,
} from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { StarRating } from '../components/StarRating';
import { ARTWORK } from '../data/seedData';
import { useSalista } from '../store/SalistaContext';
import { readAndCompressImage } from '../utils/imageUpload';

export function MovieDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state, updateMovieRating, updateWatchPhoto, addToWatchlist } = useSalista();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showTrailer, setShowTrailer] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [photoUpdatedToast, setPhotoUpdatedToast] = useState(false);

  const movie =
    state.movies.find((m) => m.id === id) ?? state.movies[0];

  const memory = state.memories.find((m) => m.mediaId === movie.id);
  const currentRating = movie.userRating ?? memory?.rating ?? 5.0;

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImage(file);
      updateWatchPhoto(movie.id, dataUrl);
      setPhotoUpdatedToast(true);
      window.setTimeout(() => setPhotoUpdatedToast(false), 2600);
    } catch {
      // Ignore invalid files
    }
  };

  return (
    <MobileShell>
      <div className="animate-salista-enter pb-10">
        {/* Hero Backdrop */}
        <div className="relative h-[250px] w-full overflow-hidden bg-[#0A0F14]">
          <MediaImage
            src={movie.backdropUrl}
            alt={movie.title}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0F14]/55 via-[#0F141A]/35 to-[#0F141A]" />

          {/* Top Nav Overlays */}
          <div className="absolute inset-x-5 top-5 flex items-center justify-between">
            <BackButton />
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMenu((prev) => !prev)}
                aria-label="More options"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#171C22]/85 text-[#F1F5F9] border border-[#334155]/80 backdrop-blur-md transition hover:bg-[#252A31]"
              >
                <MoreVertical className="h-[18px] w-[18px]" />
              </button>

              {showMenu && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#1B2026] border border-[#334155] p-1.5 shadow-2xl z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      navigate(
                        `/add-movie?title=${encodeURIComponent(movie.title)}&type=${movie.mediaType}`,
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#F1F5F9] hover:bg-[#252A31]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#FFC174]" />
                    Log another screening
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addToWatchlist(
                        movie.title,
                        movie.mediaType,
                        movie.runtime,
                        `${movie.genres[0] ?? 'Film'} • ${movie.overallRating}`,
                      );
                      setShowMenu(false);
                      navigate('/watchlist');
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#F1F5F9] hover:bg-[#252A31]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 text-[#8ED5FF]" />
                    Save to Watchlist
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Centered Play Trailer CTA */}
          <button
            type="button"
            onClick={() => setShowTrailer(true)}
            aria-label="Play trailer"
            className="absolute left-1/2 bottom-8 -translate-x-1/2 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F141A]/70 border border-white/30 text-white backdrop-blur-md shadow-xl transition-transform duration-150 hover:scale-105 hover:bg-[#F59E0B] hover:text-[#2A1700] hover:border-[#F59E0B]"
          >
            <Play className="h-6 w-6 fill-current ml-0.5" />
          </button>
        </div>

        {/* Main Body */}
        <div className="px-5 -mt-3 relative z-10 space-y-5">
          {/* Release Date, Title, Metadata Pills */}
          <div>
            <p className="font-mono-tabular text-xs font-medium text-[#FFC174]">
              {movie.releaseDate}
            </p>
            <h1 className="mt-1 font-display text-[28px] leading-[34px] tracking-[-0.2px] text-[#F1F5F9]">
              {movie.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {[
                movie.runtime,
                movie.genres[0] ?? 'Sci-Fi',
                movie.mediaType === 'movie' ? 'Movie' : movie.mediaType,
                movie.certification,
              ].map((pill) => (
                <span
                  key={pill}
                  className="rounded-full bg-[#1B2026] border border-[#334155]/75 px-3 py-1 text-[11px] font-medium text-[#CBD5E1]"
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>

          {/* Side-by-Side Dual Rating Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-3.5">
              <p className="text-[11px] font-medium text-[#94A3B8]">
                Overall Rating
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B] self-center" />
                <span className="font-display text-xl text-[#F1F5F9] font-mono-tabular">
                  {movie.overallRating.toFixed(1)}
                </span>
                <span className="font-mono-tabular text-xs text-[#94A3B8]">
                  /10
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#94A3B8]">{movie.votesLabel}</p>
            </div>

            <div className="rounded-2xl bg-[#1B2026] border border-[#F59E0B]/45 p-3.5">
              <p className="text-[11px] font-semibold text-[#FFC174]">
                Your Rating
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B] self-center" />
                <span className="font-display text-xl text-[#F1F5F9] font-mono-tabular">
                  {currentRating.toFixed(1)}
                </span>
                <span className="font-mono-tabular text-xs text-[#FFC174]/80">
                  /5
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#CBD5E1]">
                {movie.watchedDateShort
                  ? `Watched ${movie.watchedDateShort}`
                  : 'Tap stars below'}
              </p>
            </div>
          </div>

          {/* Your Watch Memory Card */}
          <section className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[17px] leading-snug text-[#F1F5F9]">
                  Your Watch Memory
                </h2>
                <p className="mt-0.5 font-mono-tabular text-[11px] text-[#94A3B8]">
                  {memory?.watchedAtLabel ?? 'Dec 12, 2026 • 8:15 PM'}
                </p>
              </div>
              <StarRating
                value={currentRating}
                onChange={(r) => updateMovieRating(movie.id, r)}
                size="sm"
              />
            </div>

            {/* Watch-Time Photo with Location Pin Pill */}
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#334155]/70 bg-[#0A0F14]">
              <MediaImage
                src={memory?.photoUrl ?? ARTWORK.watchPhotoImax}
                alt={`Watch photo for ${movie.title}`}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#0A0F14]/80 border border-white/15 px-3 py-1 text-[11px] font-medium text-[#F1F5F9] backdrop-blur-md">
                <MapPin className="h-3 w-3 text-[#F59E0B]" />
                {memory?.location ?? 'Alamo IMAX • Row G'}
              </div>
            </div>

            {/* Quoted Personal Note */}
            <p className="text-[13px] leading-[20px] text-[#CBD5E1] italic">
              “{memory?.note ?? 'Opening IMAX sound design shook the whole row. Worth every minute of the late Friday screening.'}”
            </p>

            {/* Hidden File Input + Update Watch Photo CTA */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-[#F59E0B] py-3 text-sm font-semibold text-[#2A1700] shadow-[0_6px_20px_rgba(245,158,11,0.25)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98]"
            >
              <Camera className="h-4 w-4 stroke-[2.2]" />
              Update Watch Photo
            </button>

            {photoUpdatedToast && (
              <p className="text-center text-xs font-medium text-[#10B981]">
                Watch-time photo saved to your cinema diary!
              </p>
            )}
          </section>

          {/* Cast */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[18px] text-[#F1F5F9]">Cast</h2>
              <span className="text-xs font-semibold text-[#FFC174]">
                See all
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {movie.cast.map((person) => (
                <div key={person.id} className="space-y-1.5">
                  <div className="aspect-[3/4] overflow-hidden rounded-xl border border-[#334155]/60 bg-[#171C22]">
                    <MediaImage
                      src={person.avatar}
                      alt={person.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <p className="truncate text-xs font-semibold text-[#F1F5F9]">
                      {person.name}
                    </p>
                    <p className="truncate text-[10px] text-[#94A3B8]">
                      {person.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Synopsis */}
          <section className="space-y-2">
            <h2 className="font-display text-[18px] text-[#F1F5F9]">
              Synopsis
            </h2>
            <p className="text-[14px] leading-[22px] text-[#CBD5E1]">
              {movie.synopsis}
            </p>
          </section>
        </div>
      </div>

      {/* Interactive Trailer Preview Modal */}
      {showTrailer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${movie.title} trailer preview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-[372px] overflow-hidden rounded-3xl bg-[#171C22] border border-[#334155] shadow-2xl">
            <div className="relative aspect-video bg-[#0A0F14]">
              <MediaImage
                src={movie.backdropUrl}
                alt={movie.title}
                className="h-full w-full object-cover opacity-70"
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 p-4 text-center">
                <span className="rounded-full bg-[#F59E0B] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#2A1700]">
                  Official Trailer • 2:24
                </span>
                <p className="mt-2 font-display text-lg text-white">
                  {movie.title}
                </p>
                <p className="mt-1 text-xs text-[#CBD5E1]">
                  IMAX 4K Preview Mode
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTrailer(false)}
                aria-label="Close trailer"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between p-4">
              <span className="text-xs text-[#94A3B8]">
                {movie.runtime} • {movie.certification}
              </span>
              <button
                type="button"
                onClick={() => setShowTrailer(false)}
                className="rounded-full bg-[#252A31] px-4 py-1.5 text-xs font-semibold text-[#F1F5F9]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
