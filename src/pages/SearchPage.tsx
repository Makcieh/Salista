import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, RefreshCw, Search, X } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { categories, PosterLink, typeLabels } from '../components/MediaRail';
import { Spotlight } from '../components/Spotlight';
import { salistaApi } from '../lib/api';
import { useTrending } from '../lib/useTrending';
import type { CatalogSearchItem } from '../types/media';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const tracking = params.get('track') === '1';
  const filters = tracking ? categories.filter(([key]) => key !== 'movie') : categories;
  const filter = filters.find(([key]) => key === params.get('type'))?.[0] ?? 'all';
  const input = useRef<HTMLInputElement>(null);
  const query = params.get('q') || '';
  const term = query.trim();
  const trending = useTrending(!term);
  const [search, setSearch] = useState<{ key: string; items: CatalogSearchItem[]; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([term, filter, tracking, attempt]);

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (tracking) input.current?.focus();
  }, [tracking]);

  useEffect(() => {
    if (!term) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const res = await salistaApi.searchCatalog(term, filter);
      if (active) setSearch({key, items: res.data?.results || [], failed: !res.ok});
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [term, filter, key]);

  const loading = term ? search?.key !== key : trending.status === 'loading';
  const failed = term ? search?.failed : trending.status === 'error';
  const items = term ? search?.items ?? [] : trending.items;
  const visible = items.filter(item => (!tracking || item.mediaType !== 'movie') &&
    (filter === 'all' || item.mediaType === filter));
  const feature = !term && !tracking;
  const slides = feature ? visible.filter(item => item.backdropUrl || item.posterUrl).slice(0, 4) : [];
  const posters = slides.length && visible.length > 3
    ? [...visible.filter(item => item.id !== slides[0].id), slides[0]] : visible;
  const heading = term ? 'Search results' : 'Trending now';
  const title = tracking ? 'Track a series or anime' : 'Discover';

  return (
    <MobileShell showNav wide>
      <div className="home-page discover-page">
        <header className="discover-header">
          <div>
            <h1 className="ui-heading">{title}</h1>
            {tracking && <p>Open an episode guide to start tracking.</p>}
          </div>
          <div className="catalog-search">
            <Search size={20} aria-hidden />
            <input
              type="search" ref={input} value={query} autoComplete="off"
              placeholder={tracking ? 'Search series and anime' : 'Search movies, series and anime'}
              aria-label={tracking ? 'Search series and anime' : 'Search movies, anime, and TV shows'}
              onChange={event => setParam('q', event.target.value)}
            />
            {term && loading && <Loader2 size={16} className="animate-spin" />}
            {query && (
              <button aria-label="Clear search" onClick={() => { setParam('q', ''); input.current?.focus(); }}>
                <X size={19} />
              </button>
            )}
          </div>
        </header>

        {feature && loading && (
          <div className="spotlight skeleton" role="status" aria-label="Loading featured titles" />
        )}
        {!loading && !failed && slides.length > 0 && (
          <Spotlight key={filter} items={slides} />
        )}

        <section aria-label={heading} aria-busy={loading}>
          <div className="shelf-header">
            <h2 className="ui-heading">{heading}</h2>
            <div className="media-filters" role="group" aria-label="Title categories">
              {filters.map(([id, label]) => (
                <button key={id} aria-pressed={filter === id} onClick={() => setParam('type', id === 'all' ? '' : id)}>
                  {label}
                </button>
              ))}
            </div>
            {term && !loading && !failed && (
              <span className="text-muted text-sm ml-auto" role="status">
                {visible.length} {visible.length === 1 ? 'result' : 'results'}
              </span>
            )}
          </div>
          {loading ? (
            <div className="catalog-grid" role="status" aria-label="Loading titles">
              {Array.from({length:6}, (_, i) => <div key={i} className="skeleton aspect-[2/3] rounded-xl" />)}
            </div>
          ) : failed || !visible.length ? (
            <div className="catalog-message" role="status">
              <h3 className="ui-heading">
                {failed ? (term ? 'Search unavailable' : 'Couldn’t load trending titles')
                  : (term ? 'No titles found' : 'No trending titles yet')}
              </h3>
              {failed || (!term && !items.length) ? (
                <button className="ui-button" onClick={() => term ? setAttempt(n => n + 1) : trending.retry()}>
                  <RefreshCw size={16} /> Retry
                </button>
              ) : (
                <p className="text-muted">Try another title or change the category.</p>
              )}
            </div>
          ) : (
            <div className="catalog-grid">
              {posters.map(item => (
                <PosterLink key={item.id} item={item}
                  caption={[item.year, typeLabels[item.mediaType]].filter(Boolean).join(' · ')}
                  score={item.source !== 'imdb' ? item.rating : undefined} />
              ))}
            </div>
          )}
        </section>
      </div>
    </MobileShell>
  );
}
