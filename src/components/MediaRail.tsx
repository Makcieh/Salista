import { Children, type ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MediaImage } from './MediaImage';
import type { MediaType } from '../types/media';

export const categories = [
  ['all', 'All'], ['movie', 'Movies'], ['series', 'Series'], ['anime', 'Anime'],
] as const;

export const typeLabels: Record<MediaType, string> = {
  movie: 'Movie',
  anime: 'Anime',
  series: 'Series',
};

export function titlePath({ id, mediaType }: { id: string; mediaType: MediaType }) {
  return `/${mediaType === 'movie' ? 'movie' : 'episode-guide'}/${encodeURIComponent(id)}`;
}

interface RailProps {
  title: string;
  action: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  photos?: boolean;
  resetOn?: string;
}

export function MediaRail({ title, action, filters, children, photos, resetOn }: RailProps) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const count = Children.count(children);

  useEffect(() => {
    const el = rail.current!;
    const measure = () => setEdges({
      start: el.scrollLeft < 2,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
    });
    el.scrollLeft = 0;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [resetOn, count]);

  function shift(direction: number) {
    const el = rail.current!;
    el.scrollBy({ left: direction * el.clientWidth * .9, behavior: 'smooth' });
  }

  return (
    <section aria-label={title} className="media-shelf">
      <div className="shelf-header">
        <h2 className="ui-heading">{title}</h2>
        {filters}
        <div className="shelf-controls">
          {action}
          {!(edges.start && edges.end) && (
            <div className="rail-arrows">
              <button className="ui-icon" aria-label={`Previous ${title}`} disabled={edges.start} onClick={() => shift(-1)}>
                <ChevronLeft size={18} />
              </button>
              <button className="ui-icon" aria-label={`Next ${title}`} disabled={edges.end} onClick={() => shift(1)}>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={`media-rail no-scrollbar ${photos ? 'photo-rail' : ''}`} ref={rail}>
        {children}
      </div>
    </section>
  );
}

interface PosterProps {
  item: { id: string; title: string; mediaType: MediaType; posterUrl: string };
  caption: string;
  score?: number;
  to?: string;
}

export function PosterLink({ item, caption, score, to }: PosterProps) {
  return (
    <Link to={to || titlePath(item)} className="poster-link">
      <div className="poster-frame">
        <MediaImage src={item.posterUrl} alt="" className="size-full object-cover" />
        {score != null && score > 0 && (
          <span className="poster-score"><Star fill="currentColor" size={13} />{score.toFixed(1)}</span>
        )}
      </div>
      <p className="line-clamp-2 break-words" title={item.title}>{item.title}</p>
      <span>{caption}</span>
    </Link>
  );
}
