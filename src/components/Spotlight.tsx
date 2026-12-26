import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark, BookmarkCheck, BookOpen, ChevronLeft, ChevronRight, Clapperboard,
  Film, ListVideo, Loader2, Star,
} from 'lucide-react';
import { useSalista } from '../store/SalistaContext';
import type { CatalogSearchItem, SeriesItem } from '../types/media';
import { MediaImage } from './MediaImage';
import { titlePath, typeLabels } from './MediaRail';

function SaveButton({ item }: { item: CatalogSearchItem }) {
  const { state, requireAccount, addToWatchlist, removeFromWatchlist } = useSalista();
  const [busy, setBusy] = useState(false);
  const saved = state.watchlist.find((entry) => entry.mediaId === item.id || entry.seriesId === item.id);

  async function toggle() {
    if (busy || !requireAccount('save titles to your watchlist')) return;
    setBusy(true);
    if (saved) {
      await removeFromWatchlist(saved.id);
    } else {
      await addToWatchlist({
        mediaId: item.mediaType === 'movie' ? item.id : undefined,
        seriesId: item.mediaType !== 'movie' ? item.id : undefined,
        title: item.title,
        mediaType: item.mediaType,
        runtimeOrEps: item.runtimeOrEps || typeLabels[item.mediaType],
        genre: item.genres[0] || typeLabels[item.mediaType],
        posterUrl: item.posterUrl,
      });
    }
    setBusy(false);
  }

  const label = saved ? 'Remove from watchlist' : 'Add to watchlist';
  return (
    <button className="ui-icon" aria-label={label} title={label} aria-pressed={!!saved}
      onClick={toggle} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" size={20} /> :
        saved ? <BookmarkCheck size={21} /> : <Bookmark size={21} />}
    </button>
  );
}

// Episodes arrive in order, but the diary can contain only some seasons.
// An unloaded gap is unwatched unless the user marked the whole series watched.
function nextEpisode(show: SeriesItem) {
  let number = (show.watchedThrough ?? 0) + 1;
  for (const episode of show.episodes) {
    if (episode.episodeNumber > number) break;
    if (!episode.watched) return { number: episode.episodeNumber, label: `${episode.code}  ${episode.title}` };
    if (episode.episodeNumber === number) number++;
  }
  if (number <= show.totalEpisodes) return { number, label: `Episode ${number}` };
}

function EpisodeProgress({ show, next }: { show: SeriesItem; next?: string }) {
  return (
    <div className="episode-progress">
      <div className="flex gap-3 justify-between">
        <p className="truncate">
          {next ? `Next up · ${next}` : show.seasonFullLabel}
        </p>
        <span className="shrink-0">{show.watchedEpisodes}/{show.totalEpisodes} Eps</span>
      </div>
      {show.totalEpisodes > 0 && (
        <progress max={show.totalEpisodes} value={show.watchedEpisodes} aria-label="Episodes watched" />
      )}
    </div>
  );
}

function TitleInfo({ item }: { item: CatalogSearchItem }) {
  const genre = item.genres.find((tag) => tag !== typeLabels[item.mediaType]);
  const detail = genre || (item.runtimeOrEps !== 'Feature Film' && item.runtimeOrEps);
  return (
    <div className="title-info">
      {item.rating > 0 && item.source !== 'imdb' && (
        <span><Star fill="currentColor" size={16} />{item.rating.toFixed(1)}</span>
      )}
      {item.year && <span>{item.year}</span>}
      <span>{typeLabels[item.mediaType]}</span>
      {detail && <span>{detail}</span>}
    </div>
  );
}

export function Spotlight({ items }: { items: (CatalogSearchItem | SeriesItem)[] }) {
  const [position, setPosition] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const index = position % items.length;
  const item = items[index];
  const resume = 'episodes' in item;
  const next = resume ? nextEpisode(item) : undefined;
  const movie = item.mediaType === 'movie';
  const FeatureIcon = resume ? ListVideo : Clapperboard;
  const change = (direction: number) => setPosition((index + direction + items.length) % items.length);

  return (
    <section className="spotlight" aria-label={resume ? 'Continue watching' : 'Featured titles'} aria-roledescription={items.length > 1 ? 'carousel' : undefined}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(event) => {
        if (!start.current) return;
        const dx = event.changedTouches[0].clientX - start.current.x;
        const dy = event.changedTouches[0].clientY - start.current.y;
        if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) change(dx < 0 ? 1 : -1);
        start.current = null;
      }}
    >
      <div key={item.id} className="spotlight-art">
        <MediaImage src={item.backdropUrl} fallbackSrc={item.posterUrl} alt=""
          priority detectPanorama className="size-full object-cover" />
      </div>
      <div aria-live="polite" aria-atomic="true" className="spotlight-copy">
        <p className="feature-label">
          <FeatureIcon size={17} strokeWidth={2.4} />{resume ? 'Continue watching' : 'Spotlight'}
        </p>
        <h2>{item.title}</h2>
        {resume ? <EpisodeProgress show={item} next={next?.label} /> : <TitleInfo item={item} />}
        <div className="spotlight-actions">
          <Link to={next ? `${titlePath(item)}?resume=${next.number}` : titlePath(item)} className="ui-button ui-primary">
            {movie ? <Film size={18} /> : <BookOpen size={18} />}
            {movie ? 'View movie' : 'Episode guide'}
          </Link>
          {!resume && <SaveButton key={item.id} item={item} />}
        </div>
      </div>
      {items.length > 1 && (
        <div className="spotlight-controls">
          <button className="ui-icon" aria-label="Previous feature" onClick={() => change(-1)}>
            <ChevronLeft size={20} />
          </button>
          <div className="feature-dots">
            {items.map((entry, i) => (
              <button key={entry.id} aria-current={i === index} aria-label={`Show ${entry.title}`}
                onClick={() => setPosition(i)} />
            ))}
          </div>
          <button className="ui-icon" aria-label="Next feature" onClick={() => change(1)}>
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </section>
  );
}
