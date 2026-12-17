import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  Calendar,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { StarRating } from '../components/StarRating';
import { salistaApi } from '../lib/api';
import { useSalista } from '../store/SalistaContext';
import type { CatalogSearchItem, MediaType } from '../types/media';
import { readAndCompressImage } from '../utils/imageUpload';

const BASE_GENRE_OPTIONS = [
  'Action',
  'Sci-Fi',
  'Drama',
  'Thriller',
  'Comedy',
  'Anime',
  'Romance',
  'Horror',
];

function formatNowLabel(): string {
  const d = new Date();
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
}

export function AddMoviePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state, isGuest, addScreening } = useSalista();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialType = (searchParams.get('type') as MediaType) || 'movie';
  const initialTitle = searchParams.get('title') || '';
  const initialMediaId = searchParams.get('id') || undefined;
  const initialPoster = searchParams.get('poster') || '';
  const initialRuntime = searchParams.get('runtime') || '';
  const initialYear = searchParams.get('year') || '';

  const [mediaId, setMediaId] = useState<string | undefined>(initialMediaId);
  const [mediaType, setMediaType] = useState<MediaType>(initialType);
  const [title, setTitle] = useState(initialTitle);
  const [releaseYear, setReleaseYear] = useState(initialYear);
  const [runtime, setRuntime] = useState(initialRuntime);
  const [genres, setGenres] = useState<string[]>([]);
  const [rating, setRating] = useState<number>(5);
  const [posterUrl, setPosterUrl] = useState<string>(initialPoster);
  const [backdropUrl, setBackdropUrl] = useState<string>(initialPoster);
  const [synopsis, setSynopsis] = useState<string>('');
  const [overallRating, setOverallRating] = useState<number | undefined>(undefined);
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [watchedAt, setWatchedAt] = useState<string>(formatNowLabel);
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');

  // Live search suggestions + automatic metadata enrichment
  const [suggestions, setSuggestions] = useState<CatalogSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [saving, setSaving] = useState(false);

  const genreChipOptions = useMemo(() => {
    const merged = [...BASE_GENRE_OPTIONS];
    for (const g of genres) {
      if (!merged.some((existing) => existing.toLowerCase() === g.toLowerCase())) {
        merged.unshift(g);
      }
    }
    return merged;
  }, [genres]);

  // Auto-enrich if navigated from Movie Detail with ?id=...
  useEffect(() => {
    if (!initialMediaId) return;
    if (initialMediaId.startsWith('imdb-') || initialMediaId.startsWith('tmdb-')) {
      setEnriching(true);
      void salistaApi.getCatalogMovie(initialMediaId).then((res) => {
        setEnriching(false);
        if (res.ok && res.data?.movie) {
          const m = res.data.movie;
          if (m.releaseYear) setReleaseYear(m.releaseYear);
          if (m.runtime && m.runtime !== 'Feature Film') setRuntime(m.runtime);
          if (m.genres?.length) setGenres(m.genres);
          if (m.posterUrl) setPosterUrl(m.posterUrl);
          if (m.backdropUrl) setBackdropUrl(m.backdropUrl);
          if (m.synopsis) setSynopsis(m.synopsis);
          if (m.overallRating) setOverallRating(m.overallRating);
          setAutoFilled(true);
        }
      });
    }
  }, [initialMediaId]);

  // ALWAYS search across ALL types (movies, TV shows, anime) so picking a show works regardless of which tab was active!
  useEffect(() => {
    const q = title.trim();
    if (!showSuggestions || q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void salistaApi.searchCatalog(q, 'all').then((res) => {
        if (cancelled) return;
        setSearching(false);
        if (res.ok && res.data?.results) {
          setSuggestions(res.data.results.slice(0, 7));
        }
      });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [title, showSuggestions]);

  const enrichSelectedItem = async (item: CatalogSearchItem) => {
    let resolvedYear = item.year || '';
    let resolvedRuntime =
      item.runtimeOrEps && item.runtimeOrEps !== 'Feature Film'
        ? item.runtimeOrEps
        : '';
    let resolvedGenres = item.genres.filter(
      (g) => g && g.toLowerCase() !== 'movie' && g.toLowerCase() !== 'tv',
    );
    let resolvedPoster = item.posterUrl;
    let resolvedBackdrop = item.backdropUrl || item.posterUrl;
    let resolvedSynopsis = item.synopsis || '';
    let resolvedOverall = item.rating;

    setMediaId(item.id);
    setTitle(item.title);
    setMediaType(item.mediaType);
    setReleaseYear(resolvedYear);
    setRuntime(resolvedRuntime);
    setGenres(resolvedGenres);
    setPosterUrl(resolvedPoster);
    setBackdropUrl(resolvedBackdrop);
    setSynopsis(resolvedSynopsis);
    setOverallRating(resolvedOverall);
    setShowSuggestions(false);
    setSuggestions([]);
    setAutoFilled(false);

    setEnriching(true);
    if (
      item.mediaType === 'movie' &&
      (item.id.startsWith('imdb-') || item.id.startsWith('tmdb-'))
    ) {
      const res = await salistaApi.getCatalogMovie(item.id);
      if (res.ok && res.data?.movie) {
        const m = res.data.movie;
        if (m.releaseYear) {
          resolvedYear = m.releaseYear;
          setReleaseYear(m.releaseYear);
        }
        if (m.runtime) {
          resolvedRuntime = m.runtime;
          setRuntime(m.runtime);
        }
        if (m.genres?.length) {
          resolvedGenres = m.genres;
          setGenres(m.genres);
        }
        if (m.posterUrl) {
          resolvedPoster = m.posterUrl;
          setPosterUrl(m.posterUrl);
        }
        if (m.backdropUrl) {
          resolvedBackdrop = m.backdropUrl;
          setBackdropUrl(m.backdropUrl);
        }
        if (m.synopsis) {
          resolvedSynopsis = m.synopsis;
          setSynopsis(m.synopsis);
        }
        if (m.overallRating) {
          resolvedOverall = m.overallRating;
          setOverallRating(m.overallRating);
        }
      }
    } else if (
      item.id.startsWith('tvmaze-') ||
      item.id.startsWith('kitsu-') ||
      item.id.startsWith('al-')
    ) {
      const res = await salistaApi.getCatalogSeries(item.id, 1);
      if (res.ok && res.data?.series) {
        const s = res.data.series;
        const seasonCount = res.data.seasons?.length ?? 1;
        resolvedRuntime =
          s.totalEpisodes === 1
            ? item.runtimeOrEps || 'Movie'
            : seasonCount > 1
              ? `${s.totalEpisodes} Eps • ${seasonCount} Seasons`
              : `${s.totalEpisodes} Eps`;
        setRuntime(resolvedRuntime);
        if (s.posterUrl) {
          resolvedPoster = s.posterUrl;
          setPosterUrl(s.posterUrl);
        }
        if (s.backdropUrl) {
          resolvedBackdrop = s.backdropUrl;
          setBackdropUrl(s.backdropUrl);
        }
        if (s.overallRating) {
          resolvedOverall = s.overallRating;
          setOverallRating(s.overallRating);
        }
        if (item.mediaType === 'anime' && !resolvedGenres.includes('Anime')) {
          resolvedGenres = ['Anime', ...resolvedGenres].slice(0, 4);
          setGenres(resolvedGenres);
        }
      }
    }

    setAutoFilled(true);
    setEnriching(false);

    return {
      mediaId: item.id,
      title: item.title,
      mediaType: item.mediaType,
      releaseYear: resolvedYear,
      runtime: resolvedRuntime,
      genres: resolvedGenres,
      posterUrl: resolvedPoster,
      backdropUrl: resolvedBackdrop,
      synopsis: resolvedSynopsis,
      overallRating: resolvedOverall,
    };
  };

  const toggleGenre = (genre: string) => {
    setGenres((prev) =>
      prev.some((g) => g.toLowerCase() === genre.toLowerCase())
        ? prev.filter((g) => g.toLowerCase() !== genre.toLowerCase())
        : [...prev, genre],
    );
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await readAndCompressImage(file);
      setPhotoUrl(compressed);
    } catch {
      // Ignore error
    }
  };

  const handleClearSelection = () => {
    setTitle('');
    setMediaId(undefined);
    setReleaseYear('');
    setRuntime('');
    setGenres([]);
    setPosterUrl('');
    setBackdropUrl('');
    setSynopsis('');
    setOverallRating(undefined);
    setAutoFilled(false);
    setShowSuggestions(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;

    setSaving(true);
    let finalPayload = {
      mediaId,
      title,
      mediaType,
      releaseYear: releaseYear || String(new Date().getFullYear()),
      runtime: runtime || (mediaType === 'movie' ? '2h 00m' : 'Series'),
      genres: genres.length ? genres : ['Film'],
      posterUrl,
      backdropUrl,
      synopsis,
      overallRating,
    };

    // If user typed a title and pressed Save without clicking a dropdown item, auto-resolve the top live match!
    if (!mediaId) {
      let bestMatch = suggestions[0];
      if (!bestMatch) {
        const res = await salistaApi.searchCatalog(title.trim(), 'all');
        if (res.ok && res.data?.results?.length) {
          bestMatch = res.data.results[0];
        }
      }
      if (bestMatch) {
        const enriched = await enrichSelectedItem(bestMatch);
        finalPayload = {
          mediaId: enriched.mediaId,
          title: enriched.title,
          mediaType: enriched.mediaType,
          releaseYear: enriched.releaseYear || String(new Date().getFullYear()),
          runtime: enriched.runtime || '2h 00m',
          genres: enriched.genres.length ? enriched.genres : ['Film'],
          posterUrl: enriched.posterUrl,
          backdropUrl: enriched.backdropUrl,
          synopsis: enriched.synopsis,
          overallRating: enriched.overallRating,
        };
      }
    }

    const savedId = addScreening({
      ...finalPayload,
      rating,
      photoUrl,
      watchedAtLabel: watchedAt,
      location: location.trim() || 'Home',
      note,
    });
    setSaving(false);
    navigate(`/movie/${savedId}`);
  };

  if (isGuest) {
    return (
      <MobileShell>
        <div className="animate-salista-enter px-5 pt-5 pb-10 space-y-6">
          <BackButton />
          <div className="rounded-3xl bg-[#171C22] border border-[#334155]/70 p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B2E1F] text-[#FFC174]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl text-[#F1F5F9]">
                Sign up to log screenings
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                Create a free Salista account to rate movies, save watch-time photos, and build your personal cinema timeline.
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="w-full rounded-full bg-[#F59E0B] py-3 text-sm font-semibold text-[#2A1700] hover:bg-[#FFC174] transition"
              >
                Create Free Account
              </button>
              <button
                type="button"
                onClick={() => navigate('/signin')}
                className="w-full rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell>
      <form
        onSubmit={handleSubmit}
        className="animate-salista-enter px-5 pt-5 pb-10 space-y-5"
      >
        <header className="flex items-center gap-3">
          <BackButton />
          <div>
            <h1 className="font-display text-[22px] leading-tight text-[#F1F5F9]">
              Save this screening
            </h1>
            <p className="text-xs text-[#94A3B8]">
              Search any movie, TV show, or anime and tap to auto-fill
            </p>
          </div>
        </header>

        {/* Title with Unified All-Type Live Search */}
        <div className="space-y-3">
          <div className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="movie-title"
                className="text-xs font-semibold text-[#CBD5E1]"
              >
                Search Movie, TV Show, or Anime
              </label>
              {enriching ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FFC174]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading details...
                </span>
              ) : autoFilled ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
                  <Sparkles className="h-3 w-3" />
                  Auto-filled
                </span>
              ) : null}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
              <input
                id="movie-title"
                type="text"
                required
                value={title}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setMediaId(undefined);
                  setAutoFilled(false);
                  setShowSuggestions(true);
                }}
                placeholder="Type any title (e.g., Star vs. the Forces of Evil, Dune)..."
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-9 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25"
              />
              {searching ? (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-[#FFC174]" />
              ) : title ? (
                <button
                  type="button"
                  aria-label="Clear title"
                  onClick={handleClearSelection}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#94A3B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 z-30 max-h-72 overflow-y-auto rounded-2xl bg-[#1B2026] border border-[#334155] shadow-2xl">
                {suggestions.map((item) => {
                  const typeLabel =
                    item.mediaType === 'anime'
                      ? 'Anime'
                      : item.mediaType === 'series'
                        ? 'TV Show'
                        : 'Movie';
                  const typeBadgeClass =
                    item.mediaType === 'anime'
                      ? 'bg-[#064E3B] text-[#A7F3D0]'
                      : item.mediaType === 'series'
                        ? 'bg-[#0C4A6E] text-[#BAE6FD]'
                        : 'bg-[#3B2E1F] text-[#FFC174]';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void enrichSelectedItem(item)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#252A31] transition border-b border-[#334155]/40 last:border-b-0"
                    >
                      <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-[#0F141A]">
                        <MediaImage
                          src={item.posterUrl}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${typeBadgeClass}`}
                          >
                            {typeLabel}
                          </span>
                          {item.year && (
                            <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                              {item.year}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-sm font-semibold text-[#F1F5F9]">
                          {item.title}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-mono-tabular text-xs font-semibold text-[#FFC174]">
                        <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                        {item.rating.toFixed(1)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Title Rich Preview Card */}
          {mediaId && (
            <div className="flex gap-3 rounded-2xl bg-[#1B2026] border border-[#F59E0B]/40 p-3">
              <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-[#0F141A]">
                <MediaImage
                  src={posterUrl}
                  alt={title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#FFC174]">
                    {mediaType === 'anime'
                      ? 'Anime'
                      : mediaType === 'series'
                        ? 'TV Show'
                        : 'Movie'}
                    {releaseYear ? ` • ${releaseYear}` : ''}
                  </span>
                  {overallRating ? (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-[#F1F5F9]">
                      <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                      {overallRating.toFixed(1)}/10
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate font-display text-[15px] text-[#F1F5F9]">
                  {title}
                </p>
                {synopsis && (
                  <p className="mt-1 line-clamp-2 text-[11px] leading-[15px] text-[#94A3B8]">
                    {synopsis}
                  </p>
                )}
              </div>
            </div>
          )}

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
                placeholder={enriching ? 'Loading...' : 'Auto-filled'}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] px-3.5 py-2.5 font-mono-tabular text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="runtime"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Runtime / Episodes
              </label>
              <input
                id="runtime"
                type="text"
                value={runtime}
                onChange={(e) => setRuntime(e.target.value)}
                placeholder={enriching ? 'Loading...' : 'Auto-filled'}
                className="w-full rounded-xl bg-[#171C22] border border-[#334155] px-3.5 py-2.5 font-mono-tabular text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Genre Chips */}
        <div>
          <p className="text-xs font-semibold text-[#CBD5E1] mb-2">Genre</p>
          <div className="flex flex-wrap gap-2">
            {genreChipOptions.map((genre) => {
              const selected = genres.some(
                (g) => g.toLowerCase() === genre.toLowerCase(),
              );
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

        {/* Watch-Time Photo Upload Card */}
        <div className="rounded-2xl bg-[#171C22] border border-[#334155]/65 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#F1F5F9]">
              Watch-Time Photo
            </p>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl('')}
                className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#FFB4AB]"
              >
                <X className="h-3 w-3" />
                Remove
              </button>
            )}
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
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Your watch-time photo"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] shadow-lg">
                  <Camera className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-xs font-semibold text-[#F1F5F9]">
                  Tap to capture or choose your watch photo
                </span>
                <span className="mt-0.5 text-[11px] text-[#94A3B8]">
                  Optional — snaps your cinema ticket, couch, or theater screen
                </span>
              </div>
            )}
          </button>
        </div>

        {/* When Watched & Location */}
        <div
          className={`grid gap-3 ${
            state.user.saveWatchLocation ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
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

          {state.user.saveWatchLocation && (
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
                  placeholder="e.g., IMAX, Home Couch"
                  className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-9 pr-3 py-2.5 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>
          )}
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
            placeholder="Who were you with? Favorite scene or cinema vibe..."
            className="w-full rounded-xl bg-[#171C22] border border-[#334155] p-3.5 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25"
          />
        </div>

        <button
          type="submit"
          disabled={saving || enriching}
          className="w-full rounded-full bg-[#F59E0B] py-3.5 text-[15px] font-semibold text-[#2A1700] shadow-[0_8px_24px_rgba(245,158,11,0.3)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98] disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Movie & Watch Photo'}
        </button>
      </form>
    </MobileShell>
  );
}
