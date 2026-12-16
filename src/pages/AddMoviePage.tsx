import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Calendar, MapPin, Search, Sparkles } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { StarRating } from '../components/StarRating';
import { ARTWORK } from '../data/seedData';
import { useSalista } from '../store/SalistaContext';
import type { MediaType } from '../types/media';
import { readAndCompressImage } from '../utils/imageUpload';

const GENRE_OPTIONS = ['Sci-Fi', 'Noir', 'Thriller', 'Drama', 'Anime', 'Fantasy'];

const SAMPLE_PHOTOS = [
  { label: 'IMAX', url: ARTWORK.watchPhotoImax },
  { label: 'Couch', url: ARTWORK.watchPhotoCouch },
  { label: 'Cinema', url: ARTWORK.watchPhotoCinemaNight },
];

export function AddMoviePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addScreening } = useSalista();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialType = (searchParams.get('type') as MediaType) || 'movie';
  const initialTitle = searchParams.get('title') || 'Neon Requiem';

  const [mediaType, setMediaType] = useState<MediaType>(initialType);
  const [title, setTitle] = useState(initialTitle);
  const [releaseYear, setReleaseYear] = useState('2026');
  const [runtime, setRuntime] = useState('2h 14min');
  const [genres, setGenres] = useState<string[]>(['Sci-Fi', 'Noir']);
  const [rating, setRating] = useState<number>(4);
  const [photoUrl, setPhotoUrl] = useState<string>(ARTWORK.watchPhotoCinemaNight);
  const [hasCustomPhoto, setHasCustomPhoto] = useState(false);
  const [watchedAt, setWatchedAt] = useState('Dec 15 • 8:30 PM');
  const [location, setLocation] = useState('Century Cinema');
  const [note, setNote] = useState(
    'Late night rainy screening with Sam. Incredible synth score.',
  );

  const toggleGenre = (genre: string) => {
    setGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await readAndCompressImage(file);
      setPhotoUrl(compressed);
      setHasCustomPhoto(true);
    } catch {
      // Ignore error
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const savedId = addScreening({
      title,
      mediaType,
      releaseYear,
      runtime,
      genres,
      rating,
      photoUrl,
      watchedAtLabel: watchedAt,
      location,
      note,
    });
    navigate(`/movie/${savedId}`);
  };

  return (
    <MobileShell>
      <form
        onSubmit={handleSubmit}
        className="animate-salista-enter px-5 pt-5 pb-10 space-y-5"
      >
        {/* Top Bar */}
        <header className="flex items-center gap-3">
          <BackButton />
          <div>
            <h1 className="font-display text-[22px] leading-tight text-[#F1F5F9]">
              Save this screening
            </h1>
            <p className="text-xs text-[#94A3B8]">
              Log your rating and watch-time photo
            </p>
          </div>
        </header>

        {/* Media Type Segmented Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#171C22] border border-[#334155]/70 p-1">
          {(
            [
              { value: 'movie', label: 'Movie' },
              { value: 'series', label: 'Series' },
              { value: 'anime', label: 'Anime' },
            ] as const
          ).map((tab) => {
            const active = mediaType === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setMediaType(tab.value)}
                className={`rounded-full py-2 text-xs font-semibold transition-all duration-120 ease-out ${
                  active
                    ? 'bg-[#F59E0B] text-[#2A1700] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Title + Year & Runtime */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="movie-title"
              className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
            >
              Movie title
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
              <input
                id="movie-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Search or enter title..."
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-4 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="release-year"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Release year
              </label>
              <input
                id="release-year"
                type="text"
                value={releaseYear}
                onChange={(e) => setReleaseYear(e.target.value)}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] px-3.5 py-2.5 font-mono-tabular text-sm text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="runtime"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Runtime
              </label>
              <input
                id="runtime"
                type="text"
                value={runtime}
                onChange={(e) => setRuntime(e.target.value)}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] px-3.5 py-2.5 font-mono-tabular text-sm text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Genre Chips */}
        <div>
          <p className="text-xs font-semibold text-[#CBD5E1] mb-2">Genre</p>
          <div className="flex flex-wrap gap-2">
            {GENRE_OPTIONS.map((genre) => {
              const selected = genres.includes(genre);
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-120 ease-out ${
                    selected
                      ? 'bg-[#3B2E1F] border border-[#F59E0B] text-[#FFC174]'
                      : 'bg-[#171C22] border border-[#334155]/75 text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        {/* Your Rating Card */}
        <div className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#CBD5E1]">Your Rating</p>
            <p className="mt-1 font-mono-tabular text-lg font-semibold text-[#FFC174]">
              {rating.toFixed(1)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">/ 5.0</span>
            </p>
          </div>
          <StarRating value={rating} onChange={setRating} size="lg" />
        </div>

        {/* Watch-Time Photo Card */}
        <div className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#F1F5F9]">
              Watch-Time Photo
            </p>
            <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
              Dec 15, 2026
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFilePick}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative block w-full aspect-[16/9] overflow-hidden rounded-xl border border-dashed border-[#475569] bg-[#0A0F14] text-left transition hover:border-[#F59E0B]"
          >
            <MediaImage
              src={photoUrl}
              alt="Watch-time photo preview"
              className={`h-full w-full object-cover transition ${
                hasCustomPhoto ? 'opacity-100' : 'opacity-65 group-hover:opacity-80'
              }`}
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0A0F14]/45 p-3 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] shadow-lg">
                <Camera className="h-5 w-5" />
              </span>
              <span className="mt-2 text-xs font-semibold text-[#F1F5F9]">
                {hasCustomPhoto
                  ? 'Tap to replace watch-time photo'
                  : 'Tap to capture or choose photo'}
              </span>
            </div>
          </button>

          {/* Quick Preset Moods for Instant Testing */}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
              <Sparkles className="h-3 w-3 text-[#FFC174]" />
              Presets:
            </span>
            {SAMPLE_PHOTOS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPhotoUrl(preset.url);
                  setHasCustomPhoto(true);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  photoUrl === preset.url
                    ? 'bg-[#3B2E1F] text-[#FFC174] border border-[#F59E0B]/50'
                    : 'bg-[#252A31] text-[#CBD5E1] hover:bg-[#30353C]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* When Watched & Location */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="when-watched"
              className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
            >
              When watched
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                id="when-watched"
                type="text"
                value={watchedAt}
                onChange={(e) => setWatchedAt(e.target.value)}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-9 pr-3 py-2.5 font-mono-tabular text-xs text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-location"
              className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
            >
              Location
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                id="watch-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-9 pr-3 py-2.5 text-xs text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Memory Note */}
        <div>
          <label
            htmlFor="memory-note"
            className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
          >
            Memory note
          </label>
          <textarea
            id="memory-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Who were you with? How did the theater sound?"
            className="w-full rounded-xl bg-[#171C22] border border-[#334155] p-3.5 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25"
          />
        </div>

        {/* Primary Submit CTA */}
        <button
          type="submit"
          className="w-full rounded-full bg-[#F59E0B] py-3.5 text-[15px] font-semibold text-[#2A1700] shadow-[0_8px_24px_rgba(245,158,11,0.3)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98]"
        >
          Save Movie &amp; Watch Photo
        </button>
      </form>
    </MobileShell>
  );
}
