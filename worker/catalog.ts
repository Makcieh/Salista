import type {
  CastMember,
  EpisodeClassification,
  EpisodeItem,
  MediaType,
  MovieItem,
  SeasonOption,
  SeriesItem,
  WatcherType,
} from '../src/types/media';

export interface CatalogSearchItem {
  id: string;
  source: 'kitsu' | 'anilist' | 'tvmaze' | 'imdb' | 'tmdb';
  title: string;
  mediaType: MediaType;
  year: string;
  runtimeOrEps: string;
  genres: string[];
  rating: number;
  posterUrl: string;
  backdropUrl: string;
  hasPlotGuide: boolean;
  subtitle: string;
  synopsis?: string;
}

export interface CatalogSeriesResponse {
  series: SeriesItem;
  page: number;
  hasNextPage: boolean;
  lastVisiblePage: number;
  seasons: SeasonOption[];
  activeSeason: number;
  source: 'kitsu-afl' | 'kitsu' | 'anilist-afl' | 'anilist' | 'tvmaze';
}

const KITSU_BASE = 'https://kitsu.io/api/edge';
const ANILIST_URL = 'https://graphql.anilist.co';
const AFL_BASE = 'https://www.animefillerlist.com/shows';
const TVMAZE_BASE = 'https://api.tvmaze.com';
const IMDB_SUGGEST_BASE = 'https://v3.sg.media-imdb.com/suggestion/x';
const IMDB_DETAIL_BASE = 'https://imdb.iamidiotareyoutoo.com/search';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

const BROWSER_UA =
  'SalistaApp/1.0 (+https://salista.maxxfrio123.workers.dev)';

function stripHtml(html?: string | null): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatRuntimeMinutes(mins?: number | null): string {
  if (!mins || mins <= 0) return '2h 00m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function parseIsoDuration(iso?: string | null): string {
  if (!iso) return '2h 00m';
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?/i.exec(iso);
  if (!m) return '2h 00m';
  const h = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  return formatRuntimeMinutes(h * 60 + mins);
}

function slugifyAfl(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export class GuideUnavailable extends Error {}

async function fetchJson<T>(url: string, init?: RequestInit, requiredGuide = false): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'User-Agent': BROWSER_UA,
        ...(init?.headers ?? {}),
      },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Provider unavailable');
    return (await res.json()) as T;
  } catch {
    if (requiredGuide) throw new GuideUnavailable();
    return null;
  }
}

/* ============================
   KITSU + ANIMEFILLERLIST — Primary Worker-Friendly Anime API
   ============================ */

interface KitsuAnime {
  id: string;
  attributes: {
    slug?: string;
    canonicalTitle?: string;
    titles?: { en?: string; en_us?: string; en_jp?: string };
    averageRating?: string | null;
    startDate?: string | null;
    subtype?: string | null;
    episodeCount?: number | null;
    episodeLength?: number | null;
    posterImage?: { large?: string; medium?: string; original?: string } | null;
    coverImage?: { large?: string; small?: string; original?: string } | null;
  };
}

interface KitsuEpisode {
  id: string;
  attributes: {
    number?: number | null;
    canonicalTitle?: string | null;
    synopsis?: string | null;
    airdate?: string | null;
    length?: number | null;
  };
}

function mapKitsuToSearchItem(
  item: KitsuAnime,
  genres: string[] = [],
): CatalogSearchItem {
  const a = item.attributes;
  const title = a.titles?.en || a.titles?.en_us || a.canonicalTitle || 'Anime';
  const poster =
    a.posterImage?.large || a.posterImage?.medium || a.posterImage?.original || '';
  const backdrop = a.coverImage?.large || a.coverImage?.small || poster;
  const score10 = a.averageRating
    ? Number((Number(a.averageRating) / 10).toFixed(1))
    : 8.0;
  const year = a.startDate ? a.startDate.slice(0, 4) : 'Anime';
  const isMovie =
    (a.subtype || '').toLowerCase() === 'movie' || a.episodeCount === 1;
  const runtimeOrEps = isMovie && a.episodeLength
    ? formatRuntimeMinutes(a.episodeLength)
    : a.episodeCount
      ? `${a.episodeCount} Eps`
      : 'Ongoing';

  const cleanGenres = Array.from(
    new Set(['Anime', ...genres.filter(Boolean)]),
  ).slice(0, 4);

  return {
    id: `kitsu-${item.id}`,
    source: 'kitsu',
    title,
    mediaType: 'anime',
    year,
    runtimeOrEps,
    genres: cleanGenres,
    rating: score10,
    posterUrl: poster,
    backdropUrl: backdrop,
    hasPlotGuide: !isMovie,
    subtitle: isMovie ? `Anime Movie • ${runtimeOrEps}` : `Anime • ${runtimeOrEps}`,
  };
}

interface KitsuIncludedResource {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  relationships?: {
    destination?: { data?: { id: string; type: string } };
  };
}

interface KitsuAnimeWithIncludes {
  data?: KitsuAnime;
  included?: KitsuIncludedResource[];
}

function getKitsuDisplayTitle(a: KitsuAnime['attributes']): string {
  return a.titles?.en || a.titles?.en_us || a.canonicalTitle || 'Anime';
}

function normalizeFranchiseKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\b(season\s*\d+|\d+(st|nd|rd|th)\s*season|part\s*\d+|final\s*season|the\s*final\s*chapters|cour\s*\d+|ii|iii|iv|v)\b/gi, '')
    .replace(/[:\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchKitsuAnime(query: string): Promise<CatalogSearchItem[]> {
  const data = await fetchJson<{
    data?: (KitsuAnime & {
      relationships?: { categories?: { data?: { id: string }[] } };
    })[];
    included?: KitsuIncludedResource[];
  }>(
    `${KITSU_BASE}/anime?filter[text]=${encodeURIComponent(query)}&include=categories&page[limit]=16`,
    { headers: { Accept: 'application/vnd.api+json' } },
  );
  const raw = data?.data ?? [];
  const catMap = new Map<string, string>();
  for (const inc of data?.included ?? []) {
    if (inc.type === 'categories' && inc.attributes?.title) {
      catMap.set(inc.id, String(inc.attributes.title));
    }
  }

  const getItemGenres = (
    anime: KitsuAnime & {
      relationships?: { categories?: { data?: { id: string }[] } };
    },
  ): string[] => {
    const ids = anime.relationships?.categories?.data?.map((d) => d.id) ?? [];
    return ids
      .map((cid) => catMap.get(cid) || '')
      .filter((name) => Boolean(name) && name.length <= 18)
      .slice(0, 3);
  };

  const grouped = new Map<
    string,
    {
      item: KitsuAnime & {
        relationships?: { categories?: { data?: { id: string }[] } };
      };
      seasonCount: number;
    }
  >();

  const sorted = [...raw].sort((a, b) => {
    const typeRank = (s?: string | null) =>
      s === 'TV' ? 0 : s === 'ONA' ? 1 : s === 'movie' ? 2 : 3;
    const diff = typeRank(a.attributes.subtype) - typeRank(b.attributes.subtype);
    if (diff !== 0) return diff;
    const yearA = a.attributes.startDate || '9999';
    const yearB = b.attributes.startDate || '9999';
    return yearA.localeCompare(yearB);
  });

  for (const anime of sorted) {
    const subtype = (anime.attributes.subtype || '').toLowerCase();
    if (subtype === 'music' || subtype === 'special') continue;
    const title = getKitsuDisplayTitle(anime.attributes);
    const key = normalizeFranchiseKey(title) || anime.id;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { item: anime, seasonCount: 1 });
    } else if (anime.attributes.subtype === 'TV' || anime.attributes.subtype === 'ONA') {
      existing.seasonCount += 1;
    }
  }

  return Array.from(grouped.values())
    .slice(0, 10)
    .map(({ item, seasonCount }) => {
      const mapped = mapKitsuToSearchItem(item, getItemGenres(item));
      if (seasonCount > 1) {
        return {
          ...mapped,
          runtimeOrEps: `${seasonCount}+ Seasons`,
          subtitle: `Anime • All Seasons`,
        };
      }
      return mapped;
    });
}

export async function getTrendingKitsuAnime(): Promise<CatalogSearchItem[]> {
  const data = await fetchJson<{ data?: KitsuAnime[] }>(
    `${KITSU_BASE}/trending/anime?limit=6`,
    { headers: { Accept: 'application/vnd.api+json' } },
  );
  return (data?.data ?? []).slice(0, 6).map((item) => mapKitsuToSearchItem(item));
}

function extractRelatedAnimeId(
  payload: KitsuAnimeWithIncludes | null,
  role: 'prequel' | 'sequel',
): KitsuAnime | null {
  if (!payload?.included) return null;
  const rels = payload.included.filter(
    (inc) =>
      inc.type === 'mediaRelationships' &&
      String(inc.attributes?.role || '').toLowerCase() === role,
  );
  for (const rel of rels) {
    const dest = rel.relationships?.destination?.data;
    if (!dest || dest.type !== 'anime') continue;
    const target = payload.included.find(
      (inc) => inc.type === 'anime' && inc.id === dest.id,
    );
    if (!target?.attributes) continue;
    const subtype = String(target.attributes.subtype || '');
    if (subtype === 'TV' || subtype === 'ONA') {
      return {
        id: target.id,
        attributes: target.attributes as KitsuAnime['attributes'],
      };
    }
  }
  return null;
}

async function fetchKitsuWithRelations(
  numericId: string,
  requiredGuide = false,
): Promise<KitsuAnimeWithIncludes | null> {
  return fetchJson<KitsuAnimeWithIncludes>(
    `${KITSU_BASE}/anime/${encodeURIComponent(numericId)}?include=mediaRelationships.destination`,
    { headers: { Accept: 'application/vnd.api+json' } },
    requiredGuide,
  );
}

async function resolveKitsuFranchiseChain(
  currentId: string,
  currentPayload: KitsuAnimeWithIncludes,
): Promise<KitsuAnime[]> {
  const currentAnime = currentPayload.data;
  if (!currentAnime) return [];

  const visited = new Set<string>([currentId]);
  const before: KitsuAnime[] = [];
  const after: KitsuAnime[] = [];

  let backPayload: KitsuAnimeWithIncludes | null = currentPayload;
  for (let hop = 0; hop < 6; hop += 1) {
    const prev = extractRelatedAnimeId(backPayload, 'prequel');
    if (!prev || visited.has(prev.id)) break;
    visited.add(prev.id);
    before.unshift(prev);
    backPayload = await fetchKitsuWithRelations(prev.id);
  }

  let fwdPayload: KitsuAnimeWithIncludes | null = currentPayload;
  for (let hop = 0; hop < 10; hop += 1) {
    const next = extractRelatedAnimeId(fwdPayload, 'sequel');
    if (!next || visited.has(next.id)) break;
    visited.add(next.id);
    after.push(next);
    fwdPayload = await fetchKitsuWithRelations(next.id);
  }

  return [...before, currentAnime, ...after];
}

export async function getKitsuAnimeGuide(
  kitsuId: string,
  page = 1,
): Promise<CatalogSeriesResponse | null> {
  const numericId = kitsuId.replace(/^kitsu-/, '');
  const detail = await fetchKitsuWithRelations(numericId, true);
  const anime = detail?.data;
  if (!anime || !detail) return null;

  const a = anime.attributes;
  const displayTitle = getKitsuDisplayTitle(a);
  const durationLabel = a.episodeLength ? `${a.episodeLength}m` : '24m';

  const [aflEpisodes, franchiseChain] = await Promise.all([
    fetchAnimeFillerListEpisodes([
      a.slug || '',
      a.titles?.en || '',
      a.titles?.en_us || '',
      a.canonicalTitle || '',
    ]),
    resolveKitsuFranchiseChain(numericId, detail),
  ]);

  const pageSize = 50;
  let allEpisodes: EpisodeItem[] = [];
  let source: 'kitsu-afl' | 'kitsu' = 'kitsu';

  if (aflEpisodes && aflEpisodes.length > 0) {
    source = 'kitsu-afl';
    allEpisodes = aflEpisodes.map((ep) => ({
      id: `kitsu-${numericId}-ep-${ep.episodeNumber}`,
      code: `EP ${String(ep.episodeNumber).padStart(2, '0')}`,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      classification: ep.classification,
      runtime: durationLabel,
      skipRecommended:
        ep.classification === 'filler' || ep.classification === 'recap',
      notes:
        ep.classification === 'filler'
          ? `AnimeFillerList: ${ep.rawType} — Safe to skip.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
          : ep.classification === 'mixed'
            ? `AnimeFillerList: ${ep.rawType} — Contains partial canon scenes.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
            : ep.classification === 'recap'
              ? `Recap episode — Safe to skip.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
              : `AnimeFillerList: ${ep.rawType} — Main plot episode.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`,
      watched: false,
    }));
  } else {
    const kitsuEpsRes = await fetchJson<{ data?: KitsuEpisode[] }>(
      `${KITSU_BASE}/anime/${encodeURIComponent(numericId)}/episodes?page[limit]=20&page[offset]=${(page - 1) * 20}`,
      { headers: { Accept: 'application/vnd.api+json' } },
    );
    const kitsuEps = kitsuEpsRes?.data ?? [];
    if (kitsuEps.length > 0) {
      allEpisodes = kitsuEps.map((ep, idx) => {
        const epNum = ep.attributes.number ?? (page - 1) * 20 + idx + 1;
        const epTitle = ep.attributes.canonicalTitle || `Episode ${epNum}`;
        const isRecap = /recap|summary|digest/i.test(epTitle);
        const classification: EpisodeClassification = isRecap ? 'recap' : 'canon';
        return {
          id: `kitsu-${numericId}-ep-${epNum}`,
          code: `EP ${String(epNum).padStart(2, '0')}`,
          episodeNumber: epNum,
          title: epTitle,
          classification,
          runtime: ep.attributes.length ? `${ep.attributes.length}m` : durationLabel,
          skipRecommended: isRecap,
          notes:
            stripHtml(ep.attributes.synopsis) ||
            (isRecap
              ? 'Recap / summary episode.'
              : 'Main story plot episode (no filler listed for this series).'),
          watched: false,
        };
      });
    } else {
      const total = a.episodeCount || 12;
      const offset = (Math.min(page, Math.ceil(total / 20)) - 1) * 20;
      const count = Math.min(total - offset, 20);
      allEpisodes = Array.from({ length: count }, (_, idx) => {
        const epNum = offset + idx + 1;
        return {
          id: `kitsu-${numericId}-ep-${epNum}`,
          code: `EP ${String(epNum).padStart(2, '0')}`,
          episodeNumber: epNum,
          title: `Episode ${epNum}`,
          classification: 'canon',
          runtime: durationLabel,
          skipRecommended: false,
          notes: 'Main story plot episode (no filler listed for this series).',
          watched: false,
        };
      });
    }
  }

  let canon = 0;
  let filler = 0;
  let mixed = 0;
  let recap = 0;
  for (const ep of allEpisodes) {
    if (ep.classification === 'canon') canon += 1;
    else if (ep.classification === 'filler') filler += 1;
    else if (ep.classification === 'mixed') mixed += 1;
    else recap += 1;
  }

  const totalEps =
    source === 'kitsu-afl'
      ? allEpisodes.length
      : Math.max(a.episodeCount || allEpisodes.length, allEpisodes.length);
  const lastVisiblePage =
    source === 'kitsu-afl'
      ? Math.max(1, Math.ceil(allEpisodes.length / pageSize))
      : Math.max(1, Math.ceil(totalEps / 20));
  const clampedPage = Math.max(1, Math.min(page, lastVisiblePage));
  const pageEpisodes =
    source === 'kitsu-afl'
      ? allEpisodes.slice((clampedPage - 1) * pageSize, clampedPage * pageSize)
      : allEpisodes;

  let seasons: SeasonOption[] = [];
  let activeSeason = 1;

  if (franchiseChain.length > 1) {
    seasons = franchiseChain.map((entry, idx) => {
      const isCurrent = entry.id === numericId;
      if (isCurrent) activeSeason = idx + 1;
      const entryTitle = getKitsuDisplayTitle(entry.attributes);
      const yr = entry.attributes.startDate
        ? entry.attributes.startDate.slice(0, 4)
        : '';
      const eps = entry.attributes.episodeCount || 0;
      return {
        seasonNumber: idx + 1,
        label: `Season ${idx + 1}`,
        subtitle: entryTitle.length <= 28 ? entryTitle : yr || `${eps} Eps`,
        episodeCount: eps,
        seriesId: `kitsu-${entry.id}`,
        seasonParam: 1,
        isCurrent,
      };
    });
  } else if (lastVisiblePage > 1) {
    const chunk = source === 'kitsu-afl' ? pageSize : 20;
    activeSeason = clampedPage;
    seasons = Array.from({ length: lastVisiblePage }, (_, idx) => {
      const startEp = idx * chunk + 1;
      const endEp = Math.min(totalEps, (idx + 1) * chunk);
      return {
        seasonNumber: idx + 1,
        label: `Part ${idx + 1}`,
        subtitle: `Eps ${startEp}–${endEp}`,
        episodeCount: endEp - startEp + 1,
        seriesId: `kitsu-${numericId}`,
        seasonParam: idx + 1,
        isCurrent: idx + 1 === clampedPage,
      };
    });
  } else {
    seasons = [
      {
        seasonNumber: 1,
        label: 'Season 1',
        subtitle: `${totalEps} Eps`,
        episodeCount: totalEps,
        seriesId: `kitsu-${numericId}`,
        seasonParam: 1,
        isCurrent: true,
      },
    ];
  }

  const score10 = a.averageRating
    ? Number((Number(a.averageRating) / 10).toFixed(1))
    : 8.0;
  const poster =
    a.posterImage?.large || a.posterImage?.medium || a.posterImage?.original || '';
  const backdrop = a.coverImage?.large || a.coverImage?.small || poster;
  const year = a.startDate ? a.startDate.slice(0, 4) : '';

  const seasonSummary =
    franchiseChain.length > 1
      ? `Anime • ${franchiseChain.length} Seasons • Season ${activeSeason}`
      : `Anime • ${a.subtype || 'TV'}${year ? ` • ${year}` : ''}`;

  const series: SeriesItem = {
    id: `kitsu-${numericId}`,
    title: displayTitle,
    mediaType: 'anime',
    formatLabel: 'Anime',
    seasonLabel:
      franchiseChain.length > 1
        ? `S${String(activeSeason).padStart(2, '0')} of ${franchiseChain.length}`
        : year || a.subtype || 'TV',
    seasonFullLabel: seasonSummary,
    rating: Number((score10 / 2).toFixed(1)),
    overallRating: score10,
    status: 'watching',
    totalEpisodes: totalEps,
    watchedEpisodes: 0,
    posterUrl: poster,
    backdropUrl: backdrop,
    nextCueLabel:
      filler === 0 && mixed === 0
        ? '100% Canon'
        : `${canon} Plot • ${filler} Filler`,
    counts: { canon, filler, mixed, recap },
    episodes: pageEpisodes,
    updatedAt: Date.now(),
  };

  return {
    series,
    page: clampedPage,
    hasNextPage: clampedPage < lastVisiblePage,
    lastVisiblePage,
    seasons,
    activeSeason,
    source,
  };
}

/* ============================
   ANILIST + ANIMEFILLERLIST — Secondary Anime API
   ============================ */

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title: { romaji?: string | null; english?: string | null };
  format?: string | null;
  episodes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  seasonYear?: number | null;
  genres?: string[];
  description?: string | null;
  coverImage?: { extraLarge?: string | null; large?: string | null };
  bannerImage?: string | null;
  streamingEpisodes?: { title?: string | null; thumbnail?: string | null }[];
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  requiredGuide = false,
): Promise<T | null> {
  return fetchJson<T>(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  }, requiredGuide);
}

function mapAniListToSearchItem(m: AniListMedia): CatalogSearchItem {
  const title = m.title.english || m.title.romaji || 'Untitled Anime';
  const poster = m.coverImage?.extraLarge || m.coverImage?.large || '';
  const backdrop = m.bannerImage || poster;
  const score10 = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.0;
  const epCount = m.episodes ? `${m.episodes} Eps` : 'Ongoing';
  const year = m.seasonYear ? String(m.seasonYear) : 'Anime';
  const genres = (m.genres ?? []).slice(0, 3);

  return {
    id: `al-${m.id}`,
    source: 'anilist',
    title,
    mediaType: 'anime',
    year,
    runtimeOrEps: epCount,
    genres: genres.length ? genres : ['Anime'],
    rating: score10,
    posterUrl: poster,
    backdropUrl: backdrop,
    hasPlotGuide: true,
    subtitle: `Anime • ${epCount}`,
  };
}

export async function searchAniListAnime(query: string): Promise<CatalogSearchItem[]> {
  const gql = `
    query ($search: String) {
      Page(perPage: 10) {
        media(search: $search, type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
          id
          idMal
          title { romaji english }
          format
          episodes
          averageScore
          seasonYear
          genres
          coverImage { extraLarge large }
          bannerImage
        }
      }
    }
  `;
  const data = await queryAniList<{ data?: { Page?: { media?: AniListMedia[] } } }>(
    gql,
    { search: query },
  );
  return (data?.data?.Page?.media ?? []).map(mapAniListToSearchItem);
}

export async function getTrendingAniListAnime(): Promise<CatalogSearchItem[]> {
  const gql = `
    query {
      Page(perPage: 6) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
          id
          idMal
          title { romaji english }
          format
          episodes
          averageScore
          seasonYear
          genres
          coverImage { extraLarge large }
          bannerImage
        }
      }
    }
  `;
  const data = await queryAniList<{ data?: { Page?: { media?: AniListMedia[] } } }>(
    gql,
    {},
  );
  return (data?.data?.Page?.media ?? []).map(mapAniListToSearchItem);
}

interface AflParsedEpisode {
  episodeNumber: number;
  title: string;
  classification: EpisodeClassification;
  rawType: string;
  airdate: string;
}

const KNOWN_AFL_SLUGS: Record<string, string> = {
  'naruto-shippuuden': 'naruto-shippuden',
  'naruto-shippuden': 'naruto-shippuden',
  'kimetsu-no-yaiba': 'demon-slayer-kimetsu-no-yaiba',
  'demon-slayer-kimetsu-no-yaiba': 'demon-slayer-kimetsu-no-yaiba',
  'shingeki-no-kyojin': 'attack-titan',
  'attack-on-titan': 'attack-titan',
  'boku-no-hero-academia': 'my-hero-academia',
  'boruto-naruto-next-generations': 'boruto-naruto-next-generations',
  'hunter-x-hunter-2011': 'hunter-x-hunter',
  'fullmetal-alchemist-brotherhood': 'fullmetal-alchemist-brotherhood',
  'dragon-ball-z': 'dragon-ball-z',
  'dragon-ball-super': 'dragon-ball-super',
  'detective-conan': 'detective-conan',
  'case-closed': 'detective-conan',
  'one-piece': 'one-piece',
  bleach: 'bleach',
  'bleach-thousand-year-blood-war': 'bleach-thousand-year-blood-war',
  'black-clover': 'black-clover',
  'fairy-tail': 'fairy-tail',
  'jujutsu-kaisen': 'jujutsu-kaisen',
  'gintama': 'gintama',
  'inuyasha': 'inuyasha',
  'sailor-moon': 'sailor-moon',
  'yu-gi-oh': 'yu-gi-oh',
};

function mapAflType(rawClass: string, rawLabel: string, title: string): EpisodeClassification {
  const cls = rawClass.toLowerCase();
  const lbl = rawLabel.toLowerCase();
  const t = title.toLowerCase();
  if (t.includes('recap') || lbl.includes('recap')) return 'recap';
  if (cls.includes('mixed') || lbl.includes('mixed')) return 'mixed';
  if (cls.includes('filler') || lbl === 'filler') return 'filler';
  if (cls.includes('anime_canon') || lbl.includes('anime canon')) return 'mixed';
  return 'canon';
}

async function fetchAnimeFillerListEpisodes(
  titles: string[],
): Promise<AflParsedEpisode[] | null> {
  const candidates = new Set<string>();
  for (const t of titles) {
    if (!t) continue;
    const base = slugifyAfl(t);
    if (KNOWN_AFL_SLUGS[base]) candidates.add(KNOWN_AFL_SLUGS[base]);
    candidates.add(base);
    // Also try removing trailing ": ..." subtitle
    const colonIdx = t.indexOf(':');
    if (colonIdx > 3) {
      const shortSlug = slugifyAfl(t.slice(0, colonIdx));
      if (KNOWN_AFL_SLUGS[shortSlug]) candidates.add(KNOWN_AFL_SLUGS[shortSlug]);
      candidates.add(shortSlug);
    }
  }

  for (const slug of candidates) {
    try {
      const res = await fetch(`${AFL_BASE}/${encodeURIComponent(slug)}`, {
        headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (!html.includes('EpisodeList')) continue;

      const rowRegex =
        /<tr\s+class="([^"]+)"[^>]*>\s*<td\s+class="Number">(\d+)<\/td>\s*<td\s+class="Title">(?:<a[^>]*>)?([^<]+)(?:<\/a>)?<\/td>\s*<td\s+class="Type"><span>([^<]+)<\/span><\/td>\s*<td\s+class="Date">([^<]*)<\/td>/gi;

      const parsed: AflParsedEpisode[] = [];
      let match: RegExpExecArray | null;
      while ((match = rowRegex.exec(html)) !== null) {
        const rawClass = match[1];
        const epNum = Number(match[2]);
        const title = stripHtml(match[3]);
        const rawType = stripHtml(match[4]);
        const airdate = stripHtml(match[5]);
        parsed.push({
          episodeNumber: epNum,
          title,
          classification: mapAflType(rawClass, rawType, title),
          rawType,
          airdate,
        });
      }

      if (parsed.length > 0) return parsed;
    } catch {
      // Try next slug
    }
  }
  return null;
}

export async function getAniListAnimeGuide(
  alId: string,
  page = 1,
): Promise<CatalogSeriesResponse | null> {
  const numericId = Number(alId.replace(/^al-/, ''));
  if (!Number.isFinite(numericId)) return null;

  const gql = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        idMal
        title { romaji english }
        format
        episodes
        duration
        averageScore
        seasonYear
        genres
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage
        streamingEpisodes { title thumbnail }
      }
    }
  `;

  const res = await queryAniList<{ data?: { Media?: AniListMedia } }>(gql, {
    id: numericId,
  }, true);
  const media = res?.data?.Media;
  if (!media) return null;

  const displayTitle = media.title.english || media.title.romaji || 'Anime';
  const durationLabel = media.duration ? `${media.duration}m` : '24m';
  const aflEpisodes = await fetchAnimeFillerListEpisodes([
    media.title.english || '',
    media.title.romaji || '',
  ]);

  const pageSize = 50;
  let allEpisodes: EpisodeItem[] = [];
  let source: 'anilist-afl' | 'anilist' = 'anilist';

  if (aflEpisodes && aflEpisodes.length > 0) {
    source = 'anilist-afl';
    allEpisodes = aflEpisodes.map((ep) => ({
      id: `al-${numericId}-ep-${ep.episodeNumber}`,
      code: `EP ${String(ep.episodeNumber).padStart(2, '0')}`,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      classification: ep.classification,
      runtime: durationLabel,
      skipRecommended:
        ep.classification === 'filler' || ep.classification === 'recap',
      notes:
        ep.classification === 'filler'
          ? `AnimeFillerList: ${ep.rawType} — Safe to skip.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
          : ep.classification === 'mixed'
            ? `AnimeFillerList: ${ep.rawType} — Contains partial canon scenes.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
            : ep.classification === 'recap'
              ? `Recap episode — Safe to skip.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`
              : `AnimeFillerList: ${ep.rawType} — Main plot episode.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`,
      watched: false,
    }));
  } else {
    // Fallback to AniList streamingEpisodes or episode count (seasonal canon shows)
    const count = media.episodes || media.streamingEpisodes?.length || 12;
    const streaming = media.streamingEpisodes ?? [];
    allEpisodes = Array.from({ length: count }, (_, idx) => {
      const epNum = idx + 1;
      const rawTitle = streaming[idx]?.title || `Episode ${epNum}`;
      const cleanedTitle = rawTitle.replace(/^Episode\s+\d+\s*[-:]\s*/i, '') || rawTitle;
      const isRecap = /recap|summary|digest/i.test(cleanedTitle);
      const classification: EpisodeClassification = isRecap ? 'recap' : 'canon';
      return {
        id: `al-${numericId}-ep-${epNum}`,
        code: `EP ${String(epNum).padStart(2, '0')}`,
        episodeNumber: epNum,
        title: cleanedTitle,
        classification,
        runtime: durationLabel,
        skipRecommended: isRecap,
        notes: isRecap
          ? 'Recap / summary episode.'
          : 'Main story plot episode (no filler reported for this series).',
        watched: false,
      };
    });
  }

  let canon = 0;
  let filler = 0;
  let mixed = 0;
  let recap = 0;
  for (const ep of allEpisodes) {
    if (ep.classification === 'canon') canon += 1;
    else if (ep.classification === 'filler') filler += 1;
    else if (ep.classification === 'mixed') mixed += 1;
    else recap += 1;
  }

  const lastVisiblePage = Math.max(1, Math.ceil(allEpisodes.length / pageSize));
  const clampedPage = Math.max(1, Math.min(page, lastVisiblePage));
  const pageEpisodes = allEpisodes.slice(
    (clampedPage - 1) * pageSize,
    clampedPage * pageSize,
  );

  const score10 = media.averageScore ? Number((media.averageScore / 10).toFixed(1)) : 8.0;
  const poster = media.coverImage?.extraLarge || media.coverImage?.large || '';
  const backdrop = media.bannerImage || poster;

  const series: SeriesItem = {
    id: `al-${numericId}`,
    title: displayTitle,
    mediaType: 'anime',
    formatLabel: 'Anime',
    seasonLabel: media.seasonYear ? `${media.seasonYear}` : media.format || 'TV',
    seasonFullLabel: `Anime • ${media.format || 'TV'}${media.seasonYear ? ` • ${media.seasonYear}` : ''}`,
    rating: Number((score10 / 2).toFixed(1)),
    overallRating: score10,
    status: 'watching',
    totalEpisodes: allEpisodes.length,
    watchedEpisodes: 0,
    posterUrl: poster,
    backdropUrl: backdrop,
    nextCueLabel:
      filler === 0 && mixed === 0
        ? '100% Canon'
        : `${canon} Plot • ${filler} Filler`,
    counts: { canon, filler, mixed, recap },
    episodes: pageEpisodes,
    updatedAt: Date.now(),
  };

  const alSeasons: SeasonOption[] = Array.from(
    { length: lastVisiblePage },
    (_, idx) => {
      const startEp = idx * pageSize + 1;
      const endEp = Math.min(allEpisodes.length, (idx + 1) * pageSize);
      return {
        seasonNumber: idx + 1,
        label: lastVisiblePage === 1 ? 'Season 1' : `Part ${idx + 1}`,
        subtitle: `Eps ${startEp}–${endEp}`,
        episodeCount: endEp - startEp + 1,
        seriesId: `al-${numericId}`,
        seasonParam: idx + 1,
        isCurrent: idx + 1 === clampedPage,
      };
    },
  );

  return {
    series,
    page: clampedPage,
    hasNextPage: clampedPage < lastVisiblePage,
    lastVisiblePage,
    seasons: alSeasons,
    activeSeason: clampedPage,
    source,
  };
}

/* ============================
   TVMAZE — TV Series + Real Episodes (Zero API Key)
   ============================ */

interface TvMazeShow {
  id: number;
  name: string;
  genres?: string[];
  premiered?: string | null;
  averageRuntime?: number | null;
  runtime?: number | null;
  rating?: { average?: number | null };
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
  _embedded?: { episodes?: TvMazeEpisode[] };
}

interface TvMazeEpisode {
  id: number;
  name: string;
  season: number;
  number: number | null;
  type?: string;
  runtime?: number | null;
  airdate?: string | null;
  summary?: string | null;
}

function mapTvMazeToSearchItem(show: TvMazeShow): CatalogSearchItem {
  const poster = show.image?.medium || show.image?.original || '';
  const backdrop = show.image?.original || poster;
  const year = show.premiered ? show.premiered.slice(0, 4) : 'TV';
  const runtime = show.averageRuntime || show.runtime;
  return {
    id: `tvmaze-${show.id}`,
    source: 'tvmaze',
    title: show.name,
    mediaType: 'series',
    year,
    runtimeOrEps: runtime ? `${runtime}m / ep` : 'TV Series',
    genres: show.genres?.length ? show.genres.slice(0, 3) : ['TV Show'],
    rating: Number((show.rating?.average ?? 7.8).toFixed(1)),
    posterUrl: poster,
    backdropUrl: backdrop,
    hasPlotGuide: true,
    subtitle: `TV Show • ${year}`,
    synopsis: stripHtml(show.summary),
  };
}

export async function searchTvMazeShows(query: string): Promise<CatalogSearchItem[]> {
  const data = await fetchJson<{ show: TvMazeShow }[]>(
    `${TVMAZE_BASE}/search/shows?q=${encodeURIComponent(query)}`,
  );
  return (data ?? []).slice(0, 8).map((entry) => mapTvMazeToSearchItem(entry.show));
}

export async function getTrendingTvMazeShows(): Promise<CatalogSearchItem[]> {
  const data = await fetchJson<TvMazeShow[]>(`${TVMAZE_BASE}/shows?page=0`);
  if (!data) return [];
  return data
    .filter((s) => (s.rating?.average ?? 0) >= 8.2 && s.image?.medium)
    .sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0))
    .slice(0, 6)
    .map(mapTvMazeToSearchItem);
}

export async function getTvMazeGuide(
  tvmazeId: string,
  seasonParam = 1,
): Promise<CatalogSeriesResponse | null> {
  const numericId = tvmazeId.replace(/^tvmaze-/, '');
  const show = await fetchJson<TvMazeShow>(
    `${TVMAZE_BASE}/shows/${encodeURIComponent(numericId)}?embed=episodes`,
    undefined, true,
  );
  if (!show) return null;

  const allRaw = show._embedded?.episodes ?? [];

  const bySeason = new Map<number, { ep: TvMazeEpisode; globalNum: number }[]>();
  allRaw.forEach((ep, idx) => {
    const sNum = ep.season || 1;
    const list = bySeason.get(sNum) ?? [];
    list.push({ ep, globalNum: idx + 1 });
    bySeason.set(sNum, list);
  });

  const seasonNumbers = Array.from(bySeason.keys()).sort((a, b) => a - b);
  const activeSeason = seasonNumbers.includes(seasonParam)
    ? seasonParam
    : seasonNumbers[0] ?? 1;
  const currentSeasonItems = bySeason.get(activeSeason) ?? [];

  const seasons: SeasonOption[] = seasonNumbers.map((sNum) => {
    const epsInSeason = bySeason.get(sNum) ?? [];
    const firstAirYear = epsInSeason[0]?.ep.airdate?.slice(0, 4) || '';
    return {
      seasonNumber: sNum,
      label: `Season ${sNum}`,
      subtitle: firstAirYear
        ? `${firstAirYear} • ${epsInSeason.length} Eps`
        : `${epsInSeason.length} Eps`,
      episodeCount: epsInSeason.length,
      seriesId: `tvmaze-${numericId}`,
      seasonParam: sNum,
      isCurrent: sNum === activeSeason,
    };
  });

  let canon = 0;
  let filler = 0;
  let mixed = 0;
  let recap = 0;

  const episodes: EpisodeItem[] = currentSeasonItems.map(({ ep, globalNum }, idx) => {
    const lowerTitle = (ep.name || '').toLowerCase();
    const isSpecial =
      ep.type === 'insignificant_special' ||
      ep.type === 'significant_special' ||
      lowerTitle.includes('recap') ||
      lowerTitle.includes('making of');
    const classification: EpisodeClassification = isSpecial ? 'recap' : 'canon';
    if (isSpecial) recap += 1;
    else canon += 1;

    const epNum = ep.number ?? idx + 1;
    const summary = stripHtml(ep.summary);
    return {
      id: `tvmaze-${numericId}-ep-${ep.id}`,
      code: `S${String(ep.season).padStart(2, '0')} E${String(epNum).padStart(2, '0')}`,
      episodeNumber: globalNum,
      title: ep.name || `Episode ${epNum}`,
      classification,
      runtime: ep.runtime ? `${ep.runtime}m` : '45m',
      skipRecommended: isSpecial,
      notes:
        summary ||
        (isSpecial
          ? 'Special / recap episode.'
          : `Season ${ep.season} episode.${ep.airdate ? ` Aired ${ep.airdate}.` : ''}`),
      watched: false,
    };
  });

  const poster = show.image?.medium || show.image?.original || '';
  const backdrop = show.image?.original || poster;
  const totalSeasons = Math.max(seasonNumbers.length, 1);

  const series: SeriesItem = {
    id: `tvmaze-${numericId}`,
    title: show.name,
    mediaType: 'series',
    formatLabel: 'TV Show',
    seasonLabel: `${totalSeasons} ${totalSeasons === 1 ? 'Season' : 'Seasons'}`,
    seasonFullLabel: `TV Series • ${totalSeasons} ${totalSeasons === 1 ? 'Season' : 'Seasons'} • Season ${activeSeason}`,
    rating: Number(((show.rating?.average ?? 8.0) / 2).toFixed(1)),
    overallRating: Number((show.rating?.average ?? 8.0).toFixed(1)),
    status: 'watching',
    totalEpisodes: Math.max(allRaw.length, 1),
    watchedEpisodes: 0,
    posterUrl: poster,
    backdropUrl: backdrop,
    nextCueLabel: recap > 0 ? `${canon} Canon • ${recap} Special` : 'All Canon',
    counts: { canon, filler, mixed, recap },
    episodes,
    updatedAt: Date.now(),
  };

  return {
    series,
    page: activeSeason,
    hasNextPage: false,
    lastVisiblePage: 1,
    seasons,
    activeSeason,
    source: 'tvmaze',
  };
}

/* ============================
   IMDB MOVIES (Zero API Key) + OPTIONAL TMDB UPGRADE
   ============================ */

interface ImdbSuggestion {
  id: string;
  l: string;
  q?: string;
  qid?: string;
  y?: number;
  s?: string;
  i?: { imageUrl?: string };
}

function mapImdbToSearchItem(item: ImdbSuggestion): CatalogSearchItem {
  const year = item.y ? String(item.y) : '';
  const poster = item.i?.imageUrl || '';
  return {
    id: `imdb-${item.id}`,
    source: 'imdb',
    title: item.l,
    mediaType: 'movie',
    year,
    runtimeOrEps: 'Feature Film',
    genres: [],
    rating: 8.0,
    posterUrl: poster,
    backdropUrl: poster,
    hasPlotGuide: false,
    subtitle: year ? `Movie • ${year}` : 'Movie',
  };
}

export async function searchImdbMovies(query: string): Promise<CatalogSearchItem[]> {
  const normalized = query.trim().toLowerCase().replace(/[^a-z0-9 ]+/g, '');
  if (!normalized) return [];
  const data = await fetchJson<{ d?: ImdbSuggestion[] }>(
    `${IMDB_SUGGEST_BASE}/${encodeURIComponent(normalized)}.json`,
  );
  return (data?.d ?? [])
    .filter(
      (item) =>
        item.id.startsWith('tt') &&
        (item.qid === 'movie' || item.q === 'feature' || item.qid === 'tvMovie'),
    )
    .slice(0, 10)
    .map(mapImdbToSearchItem);
}

export async function getTrendingImdbMovies(): Promise<CatalogSearchItem[]> {
  const queries = ['dune', 'interstellar', 'oppenheimer', 'spider-man', 'inception'];
  const results = await Promise.all(queries.map((q) => searchImdbMovies(q)));
  const picks: CatalogSearchItem[] = [];
  const seen = new Set<string>();
  for (const bucket of results) {
    const first = bucket.find((b) => b.posterUrl && !seen.has(b.id));
    if (first) {
      seen.add(first.id);
      picks.push(first);
    }
  }
  return picks;
}

export async function getImdbMovieDetail(imdbId: string): Promise<MovieItem | null> {
  const ttId = imdbId.replace(/^imdb-/, '');
  const data = await fetchJson<{
    short?: {
      name?: string;
      image?: string;
      description?: string;
      genre?: string[];
      contentRating?: string;
      datePublished?: string;
      duration?: string;
      aggregateRating?: { ratingValue?: number; ratingCount?: number };
      actor?: { name: string }[];
      director?: { name: string }[];
    };
  }>(`${IMDB_DETAIL_BASE}?tt=${encodeURIComponent(ttId)}`);

  const s = data?.short;
  if (s?.name) {
    const cast: CastMember[] = [
      ...(s.actor ?? []).slice(0, 5).map((a, idx) => ({
        id: `imdb-a-${idx}`,
        name: a.name,
        role: 'Cast',
        avatar: '',
      })),
      ...(s.director ?? []).slice(0, 1).map((d, idx) => ({
        id: `imdb-d-${idx}`,
        name: d.name,
        role: 'Director',
        avatar: '',
      })),
    ];

    const votes = s.aggregateRating?.ratingCount;
    const votesLabel = votes
      ? votes >= 1000
        ? `${Math.round(votes / 1000)}K IMDb votes`
        : `${votes} votes`
      : 'IMDb';

    return {
      id: `imdb-${ttId}`,
      title: stripHtml(s.name),
      mediaType: 'movie',
      releaseDate: s.datePublished || 'Released',
      releaseYear: s.datePublished ? s.datePublished.slice(0, 4) : '',
      runtime: parseIsoDuration(s.duration),
      genres: s.genre?.length ? s.genre : ['Movie'],
      certification: s.contentRating || 'PG-13',
      overallRating: Number((s.aggregateRating?.ratingValue ?? 8.0).toFixed(1)),
      votesLabel,
      status: 'trending',
      posterUrl: s.image || '',
      backdropUrl: s.image || '',
      synopsis: stripHtml(s.description) || 'No synopsis available.',
      cast,
    };
  }

  // Fallback to suggestion lookup by ttId if detail proxy is rate-limited
  const fallback = await fetchJson<{ d?: ImdbSuggestion[] }>(
    `${IMDB_SUGGEST_BASE}/${encodeURIComponent(ttId)}.json`,
  );
  const hit = fallback?.d?.find((d) => d.id === ttId) ?? fallback?.d?.[0];
  if (!hit) return null;

  return {
    id: `imdb-${hit.id}`,
    title: hit.l,
    mediaType: 'movie',
    releaseDate: hit.y ? String(hit.y) : 'Released',
    releaseYear: hit.y ? String(hit.y) : '',
    runtime: 'Feature Film',
    genres: ['Movie'],
    certification: 'PG-13',
    overallRating: 8.0,
    votesLabel: 'IMDb',
    status: 'trending',
    posterUrl: hit.i?.imageUrl || '',
    backdropUrl: hit.i?.imageUrl || '',
    synopsis: hit.s ? `Starring ${hit.s}.` : 'Movie details loaded from IMDb.',
    cast: (hit.s || '')
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name, idx) => ({ id: `s-${idx}`, name, role: 'Cast', avatar: '' })),
  };
}

/* ============================
   OPTIONAL TMDB v3 UPGRADE (when TMDB_API_KEY secret is set)
   ============================ */

interface TmdbMovieResult {
  id: number;
  title?: string;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  runtime?: number;
  genres?: { name: string }[];
  credits?: {
    cast?: { id: number; name: string; character?: string; profile_path?: string | null }[];
  };
}

export async function searchTmdbMovies(
  query: string,
  apiKey: string,
): Promise<CatalogSearchItem[]> {
  const url = `${TMDB_BASE}/search/movie?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(query)}&include_adult=false`;
  const data = await fetchJson<{ results?: TmdbMovieResult[] }>(url);
  return (data?.results ?? []).slice(0, 10).map((m) => {
    const year = m.release_date ? m.release_date.slice(0, 4) : 'Movie';
    return {
      id: `tmdb-${m.id}`,
      source: 'tmdb',
      title: m.title || 'Untitled',
      mediaType: 'movie',
      year,
      runtimeOrEps: year,
      genres: ['Movie'],
      rating: Number((m.vote_average ?? 7.5).toFixed(1)),
      posterUrl: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : '',
      backdropUrl: m.backdrop_path
        ? `${TMDB_IMG}/w1280${m.backdrop_path}`
        : m.poster_path
          ? `${TMDB_IMG}/w500${m.poster_path}`
          : '',
      hasPlotGuide: false,
      subtitle: `Movie • ${year}`,
    };
  });
}

export async function getTrendingTmdbMovies(apiKey: string): Promise<CatalogSearchItem[]> {
  const url = `${TMDB_BASE}/trending/movie/week?api_key=${encodeURIComponent(apiKey)}`;
  const data = await fetchJson<{ results?: TmdbMovieResult[] }>(url);
  return (data?.results ?? []).slice(0, 6).map((m) => {
    const year = m.release_date ? m.release_date.slice(0, 4) : 'Movie';
    return {
      id: `tmdb-${m.id}`,
      source: 'tmdb',
      title: m.title || 'Untitled',
      mediaType: 'movie',
      year,
      runtimeOrEps: year,
      genres: ['Movie'],
      rating: Number((m.vote_average ?? 7.5).toFixed(1)),
      posterUrl: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : '',
      backdropUrl: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : '',
      hasPlotGuide: false,
      subtitle: `Movie • ${year}`,
    };
  });
}

export async function getTmdbMovieDetail(
  tmdbId: string,
  apiKey: string,
): Promise<MovieItem | null> {
  const numericId = tmdbId.replace(/^tmdb-/, '');
  const m = await fetchJson<TmdbMovieResult>(
    `${TMDB_BASE}/movie/${encodeURIComponent(numericId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=credits`,
  );
  if (!m) return null;

  const cast: CastMember[] = (m.credits?.cast ?? []).slice(0, 6).map((c) => ({
    id: `tmdb-c-${c.id}`,
    name: c.name,
    role: c.character || 'Cast',
    avatar: c.profile_path ? `${TMDB_IMG}/w300${c.profile_path}` : '',
  }));

  return {
    id: `tmdb-${m.id}`,
    title: m.title || 'Untitled',
    mediaType: 'movie',
    releaseDate: m.release_date || 'Released',
    releaseYear: m.release_date ? m.release_date.slice(0, 4) : '',
    runtime: formatRuntimeMinutes(m.runtime),
    genres: m.genres?.length ? m.genres.map((g) => g.name) : ['Movie'],
    certification: 'PG-13',
    overallRating: Number((m.vote_average ?? 7.5).toFixed(1)),
    votesLabel: m.vote_count ? `${m.vote_count.toLocaleString()} votes` : 'TMDB',
    status: 'trending',
    posterUrl: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : '',
    backdropUrl: m.backdrop_path
      ? `${TMDB_IMG}/w1280${m.backdrop_path}`
      : m.poster_path
        ? `${TMDB_IMG}/w500${m.poster_path}`
        : '',
    synopsis: m.overview || 'No synopsis available.',
    cast,
  };
}

/* ============================
   UNIFIED CATALOG FACADE
   ============================ */

function normalizeForRank(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCatalogMatch(item: CatalogSearchItem, rawQuery: string): number {
  const q = normalizeForRank(rawQuery);
  const t = normalizeForRank(item.title);
  if (!q || !t) return 0;

  let score = 0;
  if (t === q) {
    score += 1000;
  } else if (t.startsWith(q)) {
    score += 550;
  } else if (t.includes(q)) {
    score += 320;
  } else {
    const qWords = q.split(' ').filter((w) => w.length > 1);
    const tWords = new Set(t.split(' '));
    if (qWords.length > 0) {
      let matched = 0;
      for (const w of qWords) {
        if (tWords.has(w) || t.includes(w)) matched += 1;
      }
      const ratio = matched / qWords.length;
      score += Math.round(ratio * 220);
      if (ratio < 0.4) score -= 120; // Penalize unrelated fuzzy matches
    }
  }

  if (item.posterUrl) score += 35;
  score += Math.min(20, Math.round((item.rating || 0) * 2));
  return score;
}

export async function searchCatalog(
  query: string,
  type: 'all' | 'movie' | 'anime' | 'series',
  tmdbApiKey?: string,
): Promise<CatalogSearchItem[]> {
  const q = query.trim();
  if (!q) return [];

  const tasks: Promise<CatalogSearchItem[]>[] = [];

  if (type === 'all' || type === 'movie') {
    tasks.push(
      tmdbApiKey ? searchTmdbMovies(q, tmdbApiKey) : searchImdbMovies(q),
    );
  }
  if (type === 'all' || type === 'anime') {
    tasks.push(
      searchKitsuAnime(q).then((res) => (res.length > 0 ? res : searchAniListAnime(q))),
    );
  }
  if (type === 'all' || type === 'series') {
    tasks.push(searchTvMazeShows(q));
  }

  const buckets = await Promise.all(tasks);
  const all = buckets.flat();

  // Deduplicate by normalized title + mediaType, keeping highest-scored item
  const deduped = new Map<string, { item: CatalogSearchItem; score: number }>();
  for (const item of all) {
    const s = scoreCatalogMatch(item, q);
    const key = `${item.mediaType}:${normalizeForRank(item.title)}`;
    const prev = deduped.get(key);
    if (!prev || s > prev.score) {
      deduped.set(key, { item, score: s });
    }
  }

  return Array.from(deduped.values())
    .filter(({ score }) => score > 30)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item)
    .slice(0, 18);
}

export async function getTrendingCatalog(
  tmdbApiKey?: string,
): Promise<CatalogSearchItem[]> {
  const [anime, movies, tv] = await Promise.all([
    getTrendingKitsuAnime().then((res) =>
      res.length > 0 ? res : getTrendingAniListAnime(),
    ),
    tmdbApiKey ? getTrendingTmdbMovies(tmdbApiKey) : getTrendingImdbMovies(),
    getTrendingTvMazeShows(),
  ]);

  const merged: CatalogSearchItem[] = [];
  const maxLen = Math.max(anime.length, movies.length, tv.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (anime[i]) merged.push(anime[i]);
    if (movies[i]) merged.push(movies[i]);
    if (tv[i]) merged.push(tv[i]);
  }
  return merged.slice(0, 12);
}

const VIBE_QUERIES: Record<
  WatcherType,
  { query: string; type: 'movie' | 'anime' | 'series'; kicker: string; tagline: string }[]
> = {
  horror: [
    {
      query: 'Get Out',
      type: 'movie',
      kicker: 'Psychological Horror • Movie',
      tagline: 'Razor-sharp tension & unforgettable slow-burn dread.',
    },
    {
      query: 'Hereditary',
      type: 'movie',
      kicker: 'Supernatural Horror • Movie',
      tagline: 'Unsettling family mystery with haunting atmosphere.',
    },
    {
      query: 'Parasyte',
      type: 'anime',
      kicker: 'Sci-Fi Horror • Anime',
      tagline: 'Tight canon thriller with zero wasted episodes.',
    },
  ],
  chill: [
    {
      query: 'Spirited Away',
      type: 'movie',
      kicker: 'Cozy Fantasy • Film',
      tagline: 'Dreamlike bathhouse wonder & soothing Studio Ghibli magic.',
    },
    {
      query: 'Frieren',
      type: 'anime',
      kicker: 'Cozy Adventure • Anime',
      tagline: 'Reflective journeys, warm friendships & serene pacing.',
    },
    {
      query: 'Spy x Family',
      type: 'anime',
      kicker: 'Slice-of-Life Comedy • Anime',
      tagline: 'Wholesome found-family chaos for easy night watches.',
    },
  ],
  plot: [
    {
      query: 'Attack on Titan',
      type: 'anime',
      kicker: '100% Plot Canon • Anime',
      tagline: 'Relentless twists & zero filler from start to finish.',
    },
    {
      query: 'Breaking Bad',
      type: 'series',
      kicker: 'Prestige Drama • TV Series',
      tagline: 'Masterclass serialized storytelling across 5 tight seasons.',
    },
    {
      query: 'Fullmetal Alchemist: Brotherhood',
      type: 'anime',
      kicker: 'Manga-Faithful • Anime',
      tagline: 'Cohesive alchemy epic where every episode matters.',
    },
  ],
  scifi: [
    {
      query: 'Interstellar',
      type: 'movie',
      kicker: 'Space Epic • Movie',
      tagline: 'Wormholes, time dilation & thunderous IMAX spectacle.',
    },
    {
      query: 'Dune',
      type: 'movie',
      kicker: 'Sci-Fi Worldbuilding • Movie',
      tagline: 'Monumental desert visuals & deep political intrigue.',
    },
    {
      query: 'Severance',
      type: 'series',
      kicker: 'Sci-Fi Mystery • TV Series',
      tagline: 'Mind-bending workplace thriller with razor-sharp clues.',
    },
  ],
  binge: [
    {
      query: 'One Piece',
      type: 'anime',
      kicker: 'Grand Adventure • Anime',
      tagline: 'Massive worldbuilding—use Salista to skip filler arcs.',
    },
    {
      query: 'Naruto: Shippuden',
      type: 'anime',
      kicker: 'Shonen Marathon • Anime',
      tagline: '500 episodes with full canon vs. filler episode guide.',
    },
    {
      query: 'Stranger Things',
      type: 'series',
      kicker: 'Bingeable Sci-Fi • TV Series',
      tagline: 'Nostalgic mystery made for late-night season marathons.',
    },
  ],
};

export async function getVibeSuggestions(
  vibe: WatcherType,
  tmdbApiKey?: string,
): Promise<(CatalogSearchItem & { kicker: string; tagline: string })[]> {
  const specs = VIBE_QUERIES[vibe] ?? VIBE_QUERIES.plot;
  const resolved = await Promise.all(
    specs.map(async (spec) => {
      const hits = await searchCatalog(spec.query, spec.type, tmdbApiKey);
      const top = hits[0];
      if (!top) return null;
      return {
        ...top,
        kicker: spec.kicker,
        tagline: spec.tagline,
      };
    }),
  );
  return resolved.filter(
    (item): item is CatalogSearchItem & { kicker: string; tagline: string } =>
      item !== null,
  );
}
