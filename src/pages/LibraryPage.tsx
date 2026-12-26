import { Link, useSearchParams } from 'react-router-dom';
import { Camera, ChevronRight, Clapperboard, Image, Images, Plus, Star, UserRound, X } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';
import type { WatchMemory } from '../types/media';
import { formatName, formats, memoryArt, memoryPath } from '../utils/diary';

export function LibraryPage() {
  const { state, isGuest, stats, requireAccount } = useSalista();
  const [params, setParams] = useSearchParams();
  const type = formats.find(([key]) => key === params.get('type'))?.[0] ?? 'all';
  const titleId = params.get('title');
  const selectedMonth = params.get('month');
  const title = state.movies.find(movie => movie.id === titleId)?.title ??
    state.memories.find(memory => memory.mediaId === titleId)?.title;
  const months = new Map<string, WatchMemory[]>();
  let visibleCount = 0;
  for (const memory of state.memories) {
    if (selectedMonth && memory.monthKey !== selectedMonth) continue;
    if (titleId ? titleId !== memory.mediaId : type !== 'all' && memory.mediaType !== type) continue;
    const group = months.get(memory.monthKey) ?? [];
    group.push(memory);
    visibleCount++;
    months.set(memory.monthKey, group);
  }
  const total = state.memories.length;
  const count = visibleCount === total ? total : `${visibleCount} of ${total}`;
  const add = (
    <Link className="ui-button ui-primary" to="/add-movie" onClick={e => {
      if (!requireAccount('save memories')) e.preventDefault();
    }}>
      <Plus size={17} /> Log a movie
    </Link>
  );

  return (
    <MobileShell showNav>
      <div className="diary-page">
        <header className="diary-header">
          <h1 className="ui-heading">Library</h1>
          <Link to="/profile" className="ui-icon overflow-hidden" aria-label="View profile">
            {state.user.avatarUrl
              ? <MediaImage src={state.user.avatarUrl} alt="" className="size-full object-cover" />
              : <UserRound size={19} />}
          </Link>
        </header>
        <div className="diary-intro">
          <div>
            <h2>Watch memories</h2>
            <p>{total ? `${count} ${total === 1 ? 'memory' : 'memories'}`
              : 'Your personal cinema diary'}</p>
          </div>
          {stats.photosCount > 0 && (
            <Link className="ui-link" to="/timeline"><Images size={16} /> {stats.photosCount} {stats.photosCount === 1 ? 'photo' : 'photos'} <ChevronRight size={14} /></Link>
          )}
        </div>
        {selectedMonth && (
          <button className="ui-button max-w-full self-start" aria-label="Show all months" onClick={() => {
            const next = new URLSearchParams(params);
            next.delete('month');
            setParams(next, {replace:true});
          }}>
            <span className="truncate">{selectedMonth}</span><X size={16} />
          </button>
        )}
        {titleId ? (
          <button className="ui-button max-w-full self-start" onClick={() => setParams({})}>
            <span className="truncate">{title || 'Selected title'}</span><X size={16} />
          </button>
        ) : (
          <div className="media-filters" role="group" aria-label="Memory format">
            {formats.map(([key, label]) => (
              <button key={key} aria-pressed={type === key} onClick={() => setParams(selectedMonth ? {type:key, month:selectedMonth} : {type:key}, {replace:true})}>
                {label}
              </button>
            ))}
          </div>
        )}
        {months.size === 0 && (
          <section className="diary-empty">
            <Camera size={32} />
            <h2>{isGuest ? 'Keep your movie nights' : 'No memories here yet'}</h2>
            <p>{isGuest ? 'Sign in to keep your photos, notes and ratings together.'
              : type === 'anime' || type === 'series'
                ? 'Finishing a title in Tracker automatically saves a memory here.'
                : 'Log a movie to start your diary. Finished anime and TV shows appear here too.'}</p>
            {isGuest ? <Link to="/signin" className="ui-button ui-primary">Sign in</Link> :
              type === 'anime' || type === 'series'
                ? <Link to={`/tracker?type=${type}`} className="ui-button ui-primary">Open Tracker</Link> : add}
          </section>
        )}
        {[...months].map(([month, memories]) => (
          <section key={month} aria-label={month}>
            <div className="diary-section"><h2>{month}</h2><span>{memories.length}</span></div>
            <div className="memory-grid">
              {memories.map(memory => {
                const art = memoryArt(memory, state);
                return (
                  <Link key={memory.id} to={memoryPath(memory.id)} className="diary-tile">
                    <div className="diary-art">
                      {memory.photoUrl || art ? (
                        <MediaImage src={memory.photoUrl || art} fallbackSrc={art} alt="" className="size-full object-cover" />
                      ) : <Clapperboard size={40} />}
                      <span className="diary-date">
                        {memory.photoUrl && <Image size={13} aria-label="Photo" />}{memory.shortDate}
                      </span>
                      {memory.rating > 0 && <span className="diary-score"><Star size={12} />{memory.rating.toFixed(1)}</span>}
                    </div>
                    <h3>{memory.title}</h3>
                    <span>{formatName[memory.mediaType]}{memory.completionPoster !== undefined && ' · Finished'}</span>
                    {memory.note && memory.note !== 'Logged in Salista.' && memory.note !== 'Captured watch-time photo.' &&
                      <p className="line-clamp-2">{memory.note}</p>}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
        {months.size > 0 && <div className="self-center mt-3">{add}</div>}
      </div>
    </MobileShell>
  );
}
