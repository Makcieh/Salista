import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  Coffee,
  Compass,
  Loader2,
  LogOut,
  Moon,
  Pencil,
  Rocket,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import { version } from '../../package.json';
import { BackButton } from '../components/BackButton';
import { GuestBanner } from '../components/GuestBanner';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { salistaApi } from '../lib/api';
import { useSalista } from '../store/SalistaContext';
import type { CatalogSearchItem, WatcherType } from '../types/media';
import { readAndCompressImage } from '../utils/imageUpload';

interface VibeDefinition {
  key: WatcherType;
  label: string;
  pluralLabel: string;
  icon: typeof Moon;
}

const WATCHER_VIBES: VibeDefinition[] = [
  { key: 'horror', label: 'Horror Watcher', pluralLabel: 'Horror Watchers', icon: Moon },
  { key: 'chill', label: 'Chill Watcher', pluralLabel: 'Chill Watchers', icon: Coffee },
  { key: 'plot', label: 'Plot Purist', pluralLabel: 'Plot Purists', icon: Zap },
  { key: 'scifi', label: 'Sci-Fi Explorer', pluralLabel: 'Sci-Fi Explorers', icon: Rocket },
  { key: 'binge', label: 'Binge Marathoner', pluralLabel: 'Binge Marathoners', icon: Tv },
];

type VibeSuggestion = CatalogSearchItem & { kicker: string; tagline: string };

export function ProfilePage() {
  const navigate = useNavigate();
  const [imageError, setImageError] = useState('');
  const { state, stats, isGuest, requireAccount, updateProfile, signOut } = useSalista();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [suggestions, setSuggestions] = useState<VibeSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);

  // Edit Profile Modal state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(state.user.name);
  const [editHandle, setEditHandle] = useState(state.user.handle);
  const [editBio, setEditBio] = useState(state.user.bio);
  const [editAvatar, setEditAvatar] = useState(state.user.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const activeVibeDef =
    WATCHER_VIBES.find((v) => v.key === state.user.watcherType) ?? WATCHER_VIBES[2];
  const ActiveVibeIcon = activeVibeDef.icon;

  // Fetch live suggestions tuned to the selected Watcher Type
  useEffect(() => {
    let active = true;
    setLoadingSuggestions(true);
    void salistaApi.getVibeSuggestions(state.user.watcherType).then((res) => {
      if (!active) return;
      setLoadingSuggestions(false);
      if (res.ok && res.data?.results) {
        setSuggestions(res.data.results);
      }
    });
    return () => {
      active = false;
    };
  }, [state.user.watcherType]);

  const openEditModal = () => {
    if (!requireAccount('edit your display name, photo, and bio')) return;
    setEditName(state.user.name);
    setEditHandle(state.user.handle);
    setEditBio(state.user.bio);
    setEditAvatar(state.user.avatarUrl);
    setEditing(true);
  };

  const handleAvatarFile = async (
    e: ChangeEvent<HTMLInputElement>,
    directSave = false,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError('');
    e.target.value = '';
    try {
      const compressed = await readAndCompressImage(file, 480);
      if (directSave) {
        if (!await updateProfile({ avatarUrl: compressed })) return;
        setSavedToast(true);
        window.setTimeout(() => setSavedToast(false), 2000);
      } else {
        setEditAvatar(compressed);
      }
    } catch {
      setImageError('Could not read this photo. Choose another image.');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || savingProfile) return;
    setSavingProfile(true);
    const saved = await updateProfile({
      name: editName.trim(),
      handle: editHandle.trim(),
      bio: editBio.trim(),
      avatarUrl: editAvatar,
    });
    setSavingProfile(false);
    if (!saved) return;
    setEditing(false);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const handleSignOut = async () => {
    if (await signOut()) navigate('/');
  };

  const userInitial = (state.user.name || 'S').trim().charAt(0).toUpperCase();

  return (
    <MobileShell>
      <div className="animate-salista-enter px-5 pt-4 pb-10 space-y-6">
        {/* 3-Slot Top Bar */}
        <header className="flex items-center justify-between">
          <BackButton />
          <h1 className="font-display text-[20px] leading-tight text-[#F1F5F9]">
            Profile
          </h1>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1B2026] border border-[#334155]/70 text-[#FFB4AB] transition hover:bg-[#252A31] active:scale-95"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </header>

        {isGuest && (
          <GuestBanner message="Guest preview — sign up free to edit your profile, save your watcher vibe & preferences." />
        )}

        {/* Hidden quick-change avatar input */}
        {!editing && imageError && <p role="alert" className="text-sm text-[#FFB4AB]">{imageError}</p>}
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleAvatarFile(e, !editing)}
          className="hidden"
        />

        {/* Section 1 — Watcher Identity & Live Stats Card */}
        <section className="rounded-2xl bg-[#171C22] border border-[#334155]/55 p-4">
          <div className="flex items-start gap-3.5">
            {/* Avatar with Amber Ring + Camera Tap Button */}
            <button
              type="button"
              onClick={() => {
                if (requireAccount('upload a profile photo')) {
                  avatarInputRef.current?.click();
                }
              }}
              aria-label="Change profile photo"
              className="relative h-[60px] w-[60px] shrink-0 rounded-full ring-2 ring-[#F59E0B] bg-[#3B2E1F] flex items-center justify-center font-display text-xl text-[#FFC174] group"
            >
              <div className="h-full w-full overflow-hidden rounded-full flex items-center justify-center">
                {state.user.avatarUrl ? (
                  <MediaImage
                    src={state.user.avatarUrl}
                    alt={state.user.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#F59E0B] text-[#2A1700] ring-2 ring-[#171C22]">
                <Camera className="h-3 w-3 stroke-[2.4]" />
              </span>
            </button>

            {/* Name + Watcher Type Badge + Handle + Edit */}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-[18px] leading-snug text-[#F1F5F9]">
                      {state.user.name || 'Cinema Fan'}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-semibold text-[#2A1700]">
                      <ActiveVibeIcon className="h-3 w-3 stroke-[2.3]" />
                      {activeVibeDef.label}
                    </span>
                  </div>
                  <p className="mt-1 font-mono-tabular text-xs text-[#94A3B8]">
                    @{state.user.handle || 'cinemafan'} • Since {state.user.memberSince || '2026'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openEditModal}
                  aria-label="Edit profile"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#252A31] border border-[#334155]/80 px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#F59E0B]/60 hover:text-[#FFC174] transition"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
              </div>

              {state.user.bio && (
                <p className="mt-2 text-xs leading-[18px] text-[#CBD5E1]">
                  {state.user.bio}
                </p>
              )}
            </div>
          </div>

          {savedToast && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981]">
              <Check className="h-3.5 w-3.5" />
              Profile updated &amp; saved
            </p>
          )}

          {/* Hairline Divider */}
          <div className="my-3.5 border-t border-[#334155]/45" />

          {/* 3-Column Live Stats Row */}
          <div className="grid grid-cols-3 text-center">
            <Link to="/tracker?tab=watched&type=movie" className="group">
              <p className="font-display text-[19px] leading-tight text-[#F1F5F9] font-mono-tabular group-hover:text-[#FFC174] transition">
                {stats.watchedMoviesCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">Movies</p>
            </Link>

            <Link to="/tracker" className="group">
              <p className="font-display text-[19px] leading-tight text-[#F59E0B] font-mono-tabular group-hover:text-[#FFC174] transition">
                {stats.seriesCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">Series</p>
            </Link>

            <Link to="/timeline" className="group">
              <p className="font-display text-[19px] leading-tight text-[#F1F5F9] font-mono-tabular group-hover:text-[#FFC174] transition">
                {stats.photosCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">Photos</p>
            </Link>
          </div>
        </section>

        {/* Section 2 — Interactive Watcher Type Selector */}
        <section aria-labelledby="watcher-type-heading">
          <h2
            id="watcher-type-heading"
            className="text-[16px] font-semibold text-[#F1F5F9]"
          >
            What type of watcher are you?
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Pick your vibe to tune Salista’s suggestions.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {WATCHER_VIBES.map(({ key, label, icon: Icon }) => {
              const active = state.user.watcherType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void updateProfile({ watcherType: key })}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-120 ease-out active:scale-95 ${
                    active
                      ? 'bg-[#F59E0B] text-[#2A1700] shadow-[0_4px_14px_rgba(245,158,11,0.3)]'
                      : 'bg-[#1B2026] border border-[#334155]/75 text-[#CBD5E1] hover:border-[#FFC174]/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3 — Dynamic Live Suggestions */}
        <section aria-labelledby="suggestions-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="suggestions-heading"
              className="text-[16px] font-semibold text-[#F1F5F9]"
            >
              Suggested for {activeVibeDef.pluralLabel}
            </h2>
            <Link
              to="/search"
              className="text-xs font-semibold text-[#F59E0B] hover:text-[#FFC174] transition"
            >
              Explore
            </Link>
          </div>

          {loadingSuggestions ? (
            <div className="space-y-2.5">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-[96px] rounded-2xl bg-[#171C22] border border-[#334155]/45 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {suggestions.map((item) => {
                const targetUrl =
                  item.mediaType === 'movie'
                    ? `/movie/${item.id}`
                    : `/episode-guide/${item.id}`;
                return (
                  <Link
                    key={item.id}
                    to={targetUrl}
                    className="flex items-center gap-3 rounded-2xl bg-[#171C22] border border-[#334155]/55 p-3 transition hover:border-[#F59E0B]/45 hover:bg-[#1B2026]"
                  >
                    <div className="h-[72px] w-[52px] shrink-0 overflow-hidden rounded-xl bg-[#252A31]">
                      <MediaImage
                        src={item.posterUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium text-[#FFB598]">
                        {item.kicker}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[#94A3B8]">
                        {item.tagline}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 4 — Watch Preferences Card */}
        <section
          aria-label="Watch preferences"
          className="rounded-2xl bg-[#171C22] border border-[#334155]/55 divide-y divide-[#334155]/45"
        >
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F1F5F9]">
                Auto-hide filler episodes
              </p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Highlight plot-only guides by default
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.user.autoHideFiller}
              aria-label="Auto-hide filler episodes"
              onClick={() =>
                void updateProfile({ autoHideFiller: !state.user.autoHideFiller })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 ${
                state.user.autoHideFiller ? 'bg-[#F59E0B]' : 'bg-[#30353C]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-[#0F141A] shadow transition-transform duration-150 ${
                  state.user.autoHideFiller ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F1F5F9]">
                Save watch-night location
              </p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Tag theater or couch on new photos
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.user.saveWatchLocation}
              aria-label="Save watch-night location"
              onClick={() =>
                void updateProfile({
                  saveWatchLocation: !state.user.saveWatchLocation,
                })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 ${
                state.user.saveWatchLocation ? 'bg-[#F59E0B]' : 'bg-[#30353C]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-[#0F141A] shadow transition-transform duration-150 ${
                  state.user.saveWatchLocation ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>
        <footer className="flex items-center justify-between">
          <Link to="/onboarding" state={{ from: 'profile' }} className="ui-link gap-2">
            <Compass size={18} /> Replay tour
          </Link>
          <span className="text-sm text-muted">Salista v{version}</span>
        </footer>
      </div>

      {/* Edit Profile Sheet Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveProfile}
            className="animate-sheet-up w-full max-w-[372px] rounded-3xl bg-[#171C22] border border-[#334155] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-[#F1F5F9]">
                Edit Watcher Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close edit profile"
                className="rounded-full p-1.5 text-[#94A3B8] hover:bg-[#252A31] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {imageError && <p role="alert" className="text-sm text-[#FFB4AB]">{imageError}</p>}
            {/* Avatar Upload Preview */}
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full ring-2 ring-[#F59E0B] bg-[#3B2E1F] flex items-center justify-center font-display text-xl text-[#FFC174]">
                {editAvatar ? (
                  <MediaImage
                    src={editAvatar}
                    alt="Profile preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (editName || 'S').trim().charAt(0).toUpperCase()
                )}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#252A31] border border-[#334155] px-3.5 py-1.5 text-xs font-semibold text-[#F1F5F9] hover:border-[#F59E0B]"
                >
                  <Camera className="h-3.5 w-3.5 text-[#FFC174]" />
                  Change Photo
                </button>
                {editAvatar && (
                  <button
                    type="button"
                    onClick={() => setEditAvatar('')}
                    className="block text-[11px] text-[#94A3B8] hover:text-[#FFB4AB]"
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="edit-name"
                  className="block text-xs font-semibold text-[#CBD5E1] mb-1"
                >
                  Display name
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  maxLength={48}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl bg-[#0F141A] border border-[#334155] px-3.5 py-2.5 text-sm text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-handle"
                  className="block text-xs font-semibold text-[#CBD5E1] mb-1"
                >
                  Username
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono-tabular text-sm text-[#94A3B8]">
                    @
                  </span>
                  <input
                    id="edit-handle"
                    type="text"
                    maxLength={24}
                    value={editHandle}
                    onChange={(e) =>
                      setEditHandle(
                        e.target.value.replace(/^@+/, '').replace(/\s+/g, ''),
                      )
                    }
                    placeholder="cinemafan"
                    className="w-full rounded-xl bg-[#0F141A] border border-[#334155] pl-8 pr-3.5 py-2.5 font-mono-tabular text-sm text-[#F1F5F9] focus:border-[#F59E0B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-bio"
                  className="block text-xs font-semibold text-[#CBD5E1] mb-1"
                >
                  Bio (optional)
                </label>
                <textarea
                  id="edit-bio"
                  rows={2}
                  maxLength={140}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Late-night IMAX & canon-only anime fan..."
                  className="w-full rounded-xl bg-[#0F141A] border border-[#334155] p-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F59E0B] py-3 text-sm font-semibold text-[#2A1700] hover:bg-[#FFC174] transition disabled:opacity-60"
            >
              {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      )}
    </MobileShell>
  );
}
