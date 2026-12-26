import { useEffect, useState } from 'react';
import type { CatalogSearchItem } from '../types/media';
import { salistaApi } from './api';

export function useTrending(enabled = true) {
  const [items, setItems] = useState<CatalogSearchItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (!enabled || status !== 'loading') return;
    let active = true;
    void salistaApi.getTrendingCatalog().then(res => {
      if (!active) return;
      if (res.ok && res.data?.results) {
        setItems(res.data.results);
        setStatus('ready');
      } else {
        setStatus('error');
      }
    });
    return () => { active = false; };
  }, [enabled, status]);

  return { items, status, retry: () => setStatus('loading') };
}
