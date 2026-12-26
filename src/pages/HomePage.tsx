import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, Camera, ChevronRight, Clapperboard, Compass, Film, Plus, RefreshCw, Tv } from 'lucide-react';
import { DiaryActivity } from '../components/DiaryActivity';
import { MediaImage } from '../components/MediaImage';
import { categories, MediaRail, PosterLink, typeLabels } from '../components/MediaRail';
import { MobileShell } from '../components/MobileShell';
import { Spotlight } from '../components/Spotlight';
import { watchedFilms, memoryArt, memoryPath } from '../utils/diary';
import { useTrending } from '../lib/useTrending';
import { useSalista } from '../store/SalistaContext';
import type { CatalogSearchItem, MediaType } from '../types/media';

function Trending({ items }: { items: CatalogSearchItem[] }) {
  const [category, setCategory] = useState<MediaType | 'all'>('all');
  const visible = items.filter((item) => category === 'all' || item.mediaType === category);
  return (
    <MediaRail title="Trending now" resetOn={category}
      action={
        <Link className="ui-link" to={category === 'all' ? '/search' : `/search?type=${category}`}>
          See all <ChevronRight size={16} />
        </Link>
      }
      filters={
        <div className="media-filters" role="group" aria-label="Trending categories">
          {categories.map(([key, label]) => (
            <button key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>{label}</button>
          ))}
        </div>
      }
    >
      {visible.length ? visible.map((item) => (
        <PosterLink key={item.id} item={item}
          caption={[item.year, typeLabels[item.mediaType]].filter(Boolean).join(' · ')} />
      )) : (
        <p className="empty-filter">No trending titles in this category yet.</p>
      )}
    </MediaRail>
  );
}

function RecentlyWatched() {
  const { state } = useSalista();
  const movies = watchedFilms(state);
  if (!movies.length) return null;

  return (
    <MediaRail title="Recently watched"
      action={<Link className="ui-link" to="/library">Library <ChevronRight size={16} /></Link>}>
      {movies.slice(0, 12).map((item) => (
        <PosterLink key={item.id} item={item} score={item.userRating}
          to={item.path}
          caption={item.watchedDateShort || item.releaseYear || typeLabels[item.mediaType]} />
      ))}
    </MediaRail>
  );
}

function PosterStack({ items }: { items: CatalogSearchItem[] }) {
  const posters = items.filter(item => item.posterUrl);
  const art = posters.length >= 7 ? posters.slice(-3) : posters;
  return (
    <div className="poster-stack" aria-hidden="true">
      {[art[0], art[2], art[1]].map((item, index) => (
        <div key={index}>
          <MediaImage src={item?.posterUrl || ''} alt="" priority className="size-full object-cover" />
        </div>
      ))}
    </div>
  );
}

function GettingStarted({ guest }: { guest: boolean }) {
  const { items, status, retry } = useTrending();
  return (
    <>
      <section className="start-diary">
        <PosterStack items={items} />
        <div className="start-copy">
          <p className="feature-label"><Clapperboard size={17} /> Cinema diary</p>
          {guest ? <h1>Remember every movie night.</h1> : <h2>What did you watch last?</h2>}
          <p>{guest ? 'Keep your ratings, photos and episode progress in one place.'
            : 'Log your first movie to start your personal dashboard.'}</p>
          <div className="start-actions">
            <Link className="ui-button ui-primary" to={guest ? '/signup' : '/add-movie'}>
              {guest ? 'Create account' : 'Log a movie'} <ArrowRight size={16} />
            </Link>
            <Link className="ui-button" to={guest ? '/search' : '/search?track=1'}>
              {guest ? 'Discover' : 'Track a show'}
            </Link>
          </div>
        </div>
      </section>
      {status === 'loading' ? (
        <div className="loading-rail" role="status" aria-label="Loading trending titles">
          {Array.from({ length: 7 }, (_, i) => <div key={i} className="skeleton" />)}
        </div>
      ) : items.length ? (
        <Trending items={items} />
      ) : (
        <section className="catalog-message" role="status">
          <h2 className="ui-heading">
            {status === 'error' ? 'Couldn’t load trending titles' : 'No trending titles yet'}
          </h2>
          <div className="flex items-center justify-center gap-4">
            <button className="ui-button" onClick={retry}><RefreshCw size={16} /> Retry</button>
            <Link className="ui-link" to="/search">Search titles <ArrowRight size={16} /></Link>
          </div>
        </section>
      )}
    </>
  );
}

function DashboardTotals() {
  const { stats, state } = useSalista();
  const episodes = state.series.reduce((sum, show) => sum + show.watchedEpisodes, 0);
  const metrics = [
    { label: stats.watchedMoviesCount === 1 ? 'Movie' : 'Movies', count: stats.watchedMoviesCount, icon: Film, to: '/tracker?tab=watched&type=movie' },
    { label: episodes === 1 ? 'Episode' : 'Episodes', count: episodes, icon: Tv, to: '/tracker' },
    { label: state.memories.length === 1 ? 'Memory' : 'Memories', count: state.memories.length, icon: Camera, to: '/library' },
    { label: 'Watchlist', count: stats.watchlistBadgeCount, icon: Bookmark, to: '/watchlist' },
  ];
  return (
    <section className="dashboard-totals" aria-label="Your totals">
      {metrics.map(({label, count, icon: Icon, to}) => (
        <Link key={label} to={to}>
          <span><Icon size={20} /></span>
          <strong>{count.toLocaleString()}</strong>
          <p>{label}</p>
        </Link>
      ))}
    </section>
  );
}

function NextWatch() {
  const { state } = useSalista();
  const watching = state.series.filter(show => show.status === 'watching').slice(0, 4);
  if (watching.length) return <Spotlight key={watching[0].id} items={watching} />;

  const queued = state.watchlist[0];
  const memory = state.memories[0];
  const art = queued ? queued.posterUrl : memory ? memory.photoUrl || memoryArt(memory, state) : '';
  const to = queued ? '/watchlist' : memory ? memoryPath(memory.id) : '/search';
  return (
    <Link className="dashboard-pick" to={to}>
      {art && <MediaImage src={art} alt="" priority className="pick-image" />}
      <div>
        <p className="feature-label">
          {queued ? <Bookmark size={16} /> : memory ? <Camera size={16} /> : <Compass size={16} />}
          {queued ? 'From your watchlist' : memory ? 'Latest memory' : 'Discover'}
        </p>
        <h2>{queued?.title || memory?.title || 'Find your next watch'}</h2>
        <span className="ui-button ui-primary">
          {queued ? 'Open watchlist' : memory ? 'View memory' : 'Browse titles'} <ArrowRight size={16} />
        </span>
      </div>
    </Link>
  );
}

function PersonalDashboard() {
  const { state } = useSalista();
  const memories = state.memories.filter(memory => memory.photoUrl).slice(0, 9);

  return (
    <>
      <DashboardTotals />
      <div className="dashboard-grid">
        <NextWatch />
        <DiaryActivity memories={state.memories} />
      </div>
      <RecentlyWatched />
      {memories.length > 0 && (
        <MediaRail title="Watch memories" photos
          action={<Link className="ui-link" to="/timeline">Timeline <ChevronRight size={16} /></Link>}>
          {memories.map((memory) => (
            <Link key={memory.id} className="memory-link"
              to={memoryPath(memory.id)}>
              <MediaImage src={memory.photoUrl} alt="" className="size-full object-cover" />
              <div>
                <p className="truncate">{memory.title}</p>
                <span>{memory.shortDate}</span>
              </div>
            </Link>
          ))}
        </MediaRail>
      )}
    </>
  );
}

export function HomePage() {
  const { state, isGuest, loadingAccount } = useSalista();
  const navigate = useNavigate();
  if (loadingAccount) return (
    <MobileShell showNav home>
      <div className="home-page dashboard" role="status" aria-label="Loading Home">
        <div className="skeleton h-12 w-48 rounded-xl" />
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-60 rounded-2xl" />
      </div>
    </MobileShell>
  );
  const active = state.memories.length || state.series.length || state.movies.length || state.watchlist.length;

  return (
    <MobileShell showNav home>
      <div className="home-page dashboard">
        {!isGuest && (
          <header className="home-welcome">
            <div className="min-w-0">
              <p>Welcome back, <strong>{state.user.name}</strong></p>
              <h1>Your dashboard</h1>
            </div>
            <button className="ui-button" onClick={() => navigate('/add-movie')}>
              <Plus size={17} /> Add Movie
            </button>
          </header>
        )}
        {!isGuest && active ? <PersonalDashboard /> : <GettingStarted guest={isGuest} />}
      </div>
    </MobileShell>
  );
}
