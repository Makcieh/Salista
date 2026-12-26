import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown, Bookmark, BookOpen, Check, ChevronRight, Film, Images,
  Plus, RotateCcw, Search, Star, Trash2,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { titlePath } from '../components/MediaRail';
import { useSalista } from '../store/SalistaContext';
import { formatName, formats, memoryPath, watchedFilms, type WatchedFilm } from '../utils/diary';
import type { SeriesItem } from '../types/media';

type Title = WatchedFilm | SeriesItem;

function score(item: Title, ratings: Map<string, number>) {
  if (item.mediaType === 'movie') return (item.userRating ?? 0) * 2;
  const personal = item.completionMemoryId && ratings.get(item.completionMemoryId);
  return personal ? personal * 2 : item.overallRating;
}

function MovieCard({ movie }: { movie: WatchedFilm }) {
  return (
    <article className="tracker-card">
      <Link className="tracker-summary" to={movie.path}>
        <MediaImage src={movie.posterUrl} alt="" className="tracker-poster" />
        <div className="min-w-0">
          <p className="tracker-type">Movie {movie.releaseYear && ' · ' + movie.releaseYear}</p>
          <h2>{movie.title}</h2>
          <p className="tracker-meta">
            {movie.userRating && <span className="diary-score"><Star size={14} /> {movie.userRating.toFixed(1)}/5</span>}
            {movie.watchedDateShort && <span>{movie.watchedDateShort}</span>}
          </p>
        </div>
        <ChevronRight className="ml-auto text-muted shrink-0" size={18} />
      </Link>
      {movie.latest && (
        <div className="tracker-memory">
          <Link to={memoryPath(movie.latest.id)} className="flex flex-1 items-center gap-2 min-h-11">
            <Images size={16} /> View memory
            {movie.viewings === 1 && <ChevronRight size={16} className="ml-auto" />}
          </Link>
          {movie.viewings > 1 && (
            <Link className="ui-link" to={`/library?title=${encodeURIComponent(movie.id)}`}>
              All {movie.viewings} viewings <ChevronRight size={15} />
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

function ShowCard({ show, onStatus }: { show: SeriesItem; onStatus: (tab: SeriesItem['status']) => void }) {
  const { state, toggleSeriesStatus, removeSeries } = useSalista();
  const [busy, setBusy] = useState(false);
  const finished = show.status === 'watched';
  const memory = state.memories.find(m => m.id === show.completionMemoryId);
  const percent = Math.round(100 * show.watchedEpisodes / Math.max(1, show.totalEpisodes));

  async function toggle() {
    if (finished && !window.confirm('Start a rewatch of ' + show.title + '? Episode checks will reset. Your memories will stay in Library.')) return;
    setBusy(true);
    const changed = await toggleSeriesStatus(show.id);
    if (changed) onStatus(finished ? 'watching' : 'watched');
    setBusy(false);
  }

  return (
    <article className="tracker-card">
      <Link className="tracker-summary" to={titlePath(show)}>
        <MediaImage src={show.posterUrl} alt="" className="tracker-poster" />
        <div className="min-w-0 flex-1">
          <div className="flex justify-between items-center gap-2">
            <p className="tracker-type truncate">{formatName[show.mediaType]} · {show.seasonLabel}</p>
            <span className="diary-score"><Star size={13} /> {memory?.rating ? memory.rating.toFixed(1) + '/5' : show.overallRating.toFixed(1) + '/10'}</span>
          </div>
          <h2>{show.title}</h2>
          <div className="tracker-meta justify-between">
            <span>{show.watchedEpisodes} / {show.totalEpisodes} Eps</span>
            <span className="text-emerald-300">{finished ? 'Completed' : percent + '%'}</span>
          </div>
          <progress aria-label="Series progress" value={percent} max={100} />
        </div>
      </Link>
      {memory && (
        <Link className="tracker-memory" to={memoryPath(memory.id)}>
          <Images size={16} /> View memory <ChevronRight size={16} className="ml-auto" />
        </Link>
      )}
      <div className="tracker-actions">
        <Link to={titlePath(show)} aria-label="Open Plot Guide" className="ui-link">
          <BookOpen size={16} /> Plot guide
        </Link>
        <button className="ui-button ml-auto" disabled={busy} onClick={toggle}>
          {finished ? <RotateCcw size={15} /> : <Check size={16} />}
          {finished ? 'Rewatch' : 'Mark Watched'}
        </button>
        <button className="ui-icon" aria-label={`Remove ${show.title} from list`} disabled={busy}
          onClick={async () => {
            if (!window.confirm('Remove ' + show.title + ' from Tracker? Your memories will stay in Library.')) return;
            setBusy(true);
            await removeSeries(show.id);
            setBusy(false);
          }}>
          <Trash2 size={16} />
        </button>
      </div>
    </article>
  );
}

export function AnimeTrackerPage() {
  const { state, requireAccount } = useSalista();
  const [params, setParams] = useSearchParams();
  const [sort, setSort] = useState('Recent');
  const films = watchedFilms(state);
  const ratings = new Map(state.memories.map(memory => [memory.id, memory.rating]));
  const watching = state.series.filter(show => show.status === 'watching');
  const watched: Title[] = [...films, ...state.series.filter(show => show.status === 'watched')];
  const type = formats.find(([key]) => key === params.get('type'))?.[0] ?? 'all';
  const defaultToWatched = !params.has('tab') && !watching.length && watched.length > 0;
  const tab = type === 'movie' || params.get('tab') === 'watched' || defaultToWatched ? 'watched' : 'watching';
  const visible = (tab === 'watching' ? watching : watched)
    .filter(item => type === 'all' || type === item.mediaType)
    .sort((a, b) => sort === 'A–Z' ? a.title.localeCompare(b.title)
      : sort === 'Top rated' ? score(b, ratings) - score(a, ratings) : b.updatedAt - a.updatedAt);

  function select(nextTab: string, nextType: string) {
    setParams({ tab: nextTab, type: nextType }, { replace: true });
  }

  return (
    <MobileShell showNav>
      <div className="diary-page">
        <header className="diary-header">
          <h1 className="ui-heading">Tracker</h1>
          <Link to="/watchlist" className="ui-button">
            <Bookmark size={16} /> Watchlist {state.watchlist.length || ''}
          </Link>
        </header>
        <div className="tracker-tabs" role="group" aria-label="Watch status">
          <button aria-pressed={tab === 'watching'} onClick={() => select('watching', type === 'movie' ? 'all' : type)}>
            Watching ({watching.length})
          </button>
          <button aria-pressed={tab === 'watched'} onClick={() => select('watched', type)}>
            Watched ({watched.length})
          </button>
        </div>
        <div className="media-filters" role="group" aria-label="Tracker format">
          {formats.map(([key, label]) => (
            <button key={key} aria-pressed={type === key}
              onClick={() => select(key === 'movie' ? 'watched' : tab, key)}>{label}</button>
          ))}
        </div>
        {visible.length ? (
          <>
            <div className="diary-section">
              <h2>{visible.length} {visible.length === 1 ? 'title' : 'titles'}</h2>
              <label>
                <ArrowUpDown size={14} />
                <select aria-label="Sort titles" value={sort} onChange={e => setSort(e.target.value)}>
                  <option>Recent</option><option>Top rated</option><option>A–Z</option>
                </select>
              </label>
            </div>
            <div className="tracker-items">
              {visible.map(item => item.mediaType === 'movie'
                ? <MovieCard key={'film-' + item.id} movie={item} />
                : <ShowCard key={item.id} show={item} onStatus={status => select(status, type)} />)}
            </div>
          </>
        ) : (
          <div className="diary-empty">
            <Film size={32} />
            <h2>{tab === 'watching' ? 'Nothing in progress' : type === 'movie' ? 'No movies watched yet' : 'No watched titles yet'}</h2>
            <p>{tab === 'watching' ? 'Find a series or anime and track it from the episode guide.'
              : type === 'movie' ? 'Log a movie memory to see it here.'
              : 'Movies appear here when you log them. Shows move here when you finish them.'}</p>
            {tab === 'watched' && (type === 'movie' || type === 'all') ? (
              <Link className="ui-button ui-primary" to="/add-movie" onClick={e => {
                if (!requireAccount('log movies')) e.preventDefault();
              }}><Plus size={17} /> Log a movie</Link>
            ) : (
              <Link className="ui-button ui-primary" to={type === 'all' ? '/search?track=1' : '/search?type=' + type}>
                <Search size={16} /> Find a show
              </Link>
            )}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
