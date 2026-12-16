import type {
  EpisodeClassification,
  EpisodeItem,
  SeriesItem,
} from '../src/types/media';
import type { Env } from './types';

export interface AiEpisodeVerdict {
  ep: number;
  classification: EpisodeClassification;
  reason: string;
  model: string;
}

const VALID_TYPES = new Set<EpisodeClassification>([
  'canon',
  'filler',
  'mixed',
  'recap',
]);

const CF_PRIMARY_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CF_FALLBACK_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

function normalizeClassification(raw?: string): EpisodeClassification {
  const v = (raw || '').toLowerCase().trim();
  if (VALID_TYPES.has(v as EpisodeClassification)) {
    return v as EpisodeClassification;
  }
  if (v.includes('recap') || v.includes('special') || v.includes('clip')) {
    return 'recap';
  }
  if (v.includes('mix') || v.includes('anime_canon') || v.includes('semi')) {
    return 'mixed';
  }
  if (v.includes('filler') || v.includes('skip') || v.includes('standalone')) {
    return 'filler';
  }
  return 'canon';
}

function extractJsonObject(rawText: string): string | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  return cleaned.slice(start, end + 1);
}

function buildSystemPrompt(mediaType: 'anime' | 'series'): string {
  if (mediaType === 'anime') {
    return [
      'You are an expert anime canon & filler guide editor (like AnimeFillerList and MyAnimeList).',
      'Classify each anime episode strictly into one of four types:',
      '- "canon": Essential main story plot adapting source manga/light novel or core original storyline.',
      '- "filler": Anime-original non-essential filler episode or filler arc safe to skip without losing main plot.',
      '- "mixed": Mixed canon/filler — combines anime-original filler scenes with essential canon plot moments.',
      '- "recap": Recap, clip-show, summary, or special episode revisiting previous episodes.',
      'Be strictly accurate using your knowledge of the anime series, its filler arcs, and each episode number/title.',
      'Respond ONLY with valid JSON matching: {"episodes":[{"ep":number,"classification":"canon"|"filler"|"mixed"|"recap","reason":"short 8-16 word explanation"}]}',
    ].join('\n');
  }

  return [
    'You are an expert TV series episode guide editor.',
    'Classify each TV episode strictly into one of four types:',
    '- "canon": Essential main story arc episode advancing primary serialized plot, major reveals, or pivotal character turns.',
    '- "filler": Standalone monster-of-the-week, side-quest, or low-impact bottle episode safe to skip if binging only main plot.',
    '- "mixed": Mostly standalone episode that still includes an important B-plot, character arc beat, or cliffhanger relevant to main plot.',
    '- "recap": Recap, clip-show, retrospective, or behind-the-scenes special.',
    'Be strictly accurate using your knowledge of the TV show and each episode code, title, and synopsis.',
    'Respond ONLY with valid JSON matching: {"episodes":[{"ep":number,"classification":"canon"|"filler"|"mixed"|"recap","reason":"short 8-16 word explanation"}]}',
  ].join('\n');
}

function buildUserPrompt(series: SeriesItem, chunk: EpisodeItem[]): string {
  const compact = chunk.map((ep) => ({
    ep: ep.episodeNumber,
    code: ep.code,
    title: ep.title,
    hint:
      ep.notes && !ep.notes.startsWith('Main story plot episode (no filler')
        ? ep.notes.slice(0, 140)
        : undefined,
  }));

  return JSON.stringify({
    series: series.title,
    format: series.formatLabel,
    seasonInfo: series.seasonFullLabel,
    totalEpisodes: series.totalEpisodes,
    episodesToClassify: compact,
  });
}

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ text: string; model: string } | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return text ? { text, model: 'gemini-2.5-flash' } : null;
  } catch {
    return null;
  }
}

async function callWorkersAi(
  ai: Ai,
  model: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ text: string; model: string } | null> {
  try {
    const result = (await ai.run(model as keyof AiModels, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1,
      max_tokens: 2200,
    })) as { response?: string | object };

    const raw = result?.response;
    if (!raw) return null;
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
    return { text, model };
  } catch {
    return null;
  }
}

async function classifyChunk(
  env: Env,
  series: SeriesItem,
  chunk: EpisodeItem[],
): Promise<AiEpisodeVerdict[]> {
  const systemPrompt = buildSystemPrompt(series.mediaType);
  const userPrompt = buildUserPrompt(series, chunk);

  let aiResp: { text: string; model: string } | null = null;

  if (env.GEMINI_API_KEY) {
    aiResp = await callGemini(env.GEMINI_API_KEY, systemPrompt, userPrompt);
  }

  if (!aiResp && env.AI) {
    aiResp = await callWorkersAi(env.AI, CF_PRIMARY_MODEL, systemPrompt, userPrompt);
    if (!aiResp) {
      aiResp = await callWorkersAi(env.AI, CF_FALLBACK_MODEL, systemPrompt, userPrompt);
    }
  }

  if (!aiResp) return [];

  const jsonStr = extractJsonObject(aiResp.text);
  if (!jsonStr) return [];

  try {
    const parsed = JSON.parse(jsonStr) as {
      episodes?: { ep?: number; classification?: string; reason?: string }[];
    };
    const items = parsed.episodes ?? [];
    return items
      .filter((i) => typeof i.ep === 'number' && Number.isFinite(i.ep))
      .map((i) => ({
        ep: Number(i.ep),
        classification: normalizeClassification(i.classification),
        reason: (i.reason || '').trim() || 'Classified by Salista AI.',
        model: aiResp.model,
      }));
  } catch {
    return [];
  }
}

export async function getCachedAiVerdicts(
  db: D1Database,
  seriesId: string,
): Promise<Map<number, AiEpisodeVerdict>> {
  const map = new Map<number, AiEpisodeVerdict>();
  try {
    const res = await db
      .prepare(
        'SELECT episode_number, classification, reason, model FROM ai_episode_cache WHERE series_id = ?',
      )
      .bind(seriesId)
      .all<{
        episode_number: number;
        classification: string;
        reason: string;
        model: string;
      }>();

    for (const row of res.results ?? []) {
      map.set(Number(row.episode_number), {
        ep: Number(row.episode_number),
        classification: normalizeClassification(row.classification),
        reason: String(row.reason),
        model: String(row.model),
      });
    }
  } catch {
    // Table might not exist yet in older local DBs; ignore gracefully
  }
  return map;
}

export async function saveAiVerdicts(
  db: D1Database,
  seriesId: string,
  verdicts: AiEpisodeVerdict[],
): Promise<void> {
  if (verdicts.length === 0) return;
  const now = Date.now();
  const stmts = verdicts.map((v) =>
    db
      .prepare(
        `INSERT INTO ai_episode_cache (series_id, episode_number, classification, reason, model, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(series_id, episode_number) DO UPDATE SET
           classification = excluded.classification,
           reason = excluded.reason,
           model = excluded.model,
           updated_at = excluded.updated_at`,
      )
      .bind(seriesId, v.ep, v.classification, v.reason, v.model, now),
  );
  await db.batch(stmts);
}

export async function classifySeriesEpisodesWithAi(
  env: Env,
  series: SeriesItem,
  forceRefresh = false,
): Promise<{
  series: SeriesItem;
  aiVerified: boolean;
  aiModel: string | null;
}> {
  if (!env.AI && !env.GEMINI_API_KEY) {
    return { series, aiVerified: false, aiModel: null };
  }

  const cached = forceRefresh
    ? new Map<number, AiEpisodeVerdict>()
    : await getCachedAiVerdicts(env.DB, series.id);

  const missing = series.episodes.filter((ep) => !cached.has(ep.episodeNumber));

  let usedModel: string | null =
    cached.size > 0 ? (Array.from(cached.values())[0]?.model ?? null) : null;

  if (missing.length > 0) {
    // Process in chunks of 20 episodes in parallel for accuracy + speed
    const chunkSize = 20;
    const chunks: EpisodeItem[][] = [];
    for (let i = 0; i < missing.length; i += chunkSize) {
      chunks.push(missing.slice(i, i + chunkSize));
    }

    const chunkResults = await Promise.all(
      chunks.map((chunk) => classifyChunk(env, series, chunk)),
    );
    const freshVerdicts = chunkResults.flat();

    if (freshVerdicts.length > 0) {
      usedModel = freshVerdicts[0].model;
      for (const v of freshVerdicts) {
        cached.set(v.ep, v);
      }
      await saveAiVerdicts(env.DB, series.id, freshVerdicts);
    }
  }

  if (cached.size === 0) {
    return { series, aiVerified: false, aiModel: null };
  }

  const mergedSeries = applyAiOverlayToSeries(series, cached);
  return {
    series: mergedSeries,
    aiVerified: true,
    aiModel: usedModel,
  };
}

export function applyAiOverlayToSeries(
  series: SeriesItem,
  verdicts: Map<number, AiEpisodeVerdict>,
): SeriesItem {
  if (verdicts.size === 0) return series;

  const updatedEpisodes = series.episodes.map((ep) => {
    const verdict = verdicts.get(ep.episodeNumber);
    if (!verdict) return ep;
    return {
      ...ep,
      classification: verdict.classification,
      skipRecommended:
        verdict.classification === 'filler' || verdict.classification === 'recap',
      notes: verdict.reason,
    };
  });

  // Recalculate page/series counts cleanly from updated episodes
  let canon = 0;
  let filler = 0;
  let mixed = 0;
  let recap = 0;
  for (const ep of updatedEpisodes) {
    if (ep.classification === 'canon') canon += 1;
    else if (ep.classification === 'filler') filler += 1;
    else if (ep.classification === 'mixed') mixed += 1;
    else recap += 1;
  }

  // If all episodes on this page were classified, update counts accurately
  const counts =
    series.episodes.length >= series.totalEpisodes || verdicts.size >= updatedEpisodes.length
      ? { canon, filler, mixed, recap }
      : series.counts;

  return {
    ...series,
    counts,
    nextCueLabel:
      counts.filler === 0 && counts.mixed === 0 && counts.recap === 0
        ? '100% Plot (AI Verified)'
        : `${counts.canon} Plot • ${counts.filler} Filler`,
    episodes: updatedEpisodes,
  };
}

export async function enrichMovieMetadataWithAi(
  env: Env,
  movie: {
    title: string;
    releaseYear?: string;
    runtime?: string;
    genres?: string[];
    certification?: string;
    overallRating?: number;
    synopsis?: string;
  },
): Promise<{
  runtime: string;
  genres: string[];
  certification: string;
  overallRating: number;
  synopsis: string;
} | null> {
  if (!env.AI && !env.GEMINI_API_KEY) return null;

  const systemPrompt = [
    'You are a precise movie metadata database.',
    'Given a movie title and release year, return ONLY valid JSON with accurate metadata:',
    '{"runtime":"Xh Ym","genres":["Genre1","Genre2","Genre3"],"certification":"PG-13","overallRating":8.0,"synopsis":"2 sentence spoiler-free synopsis."}',
    'Keep genres to 2-4 standard short labels (e.g., Action, Anime, Sci-Fi, Drama, Thriller, Fantasy, Adventure, Comedy, Romance, Horror, Crime, Mystery, Animation).',
  ].join('\n');

  const userPrompt = JSON.stringify({
    title: movie.title,
    releaseYear: movie.releaseYear || '',
  });

  let resp: { text: string; model: string } | null = null;
  if (env.GEMINI_API_KEY) {
    resp = await callGemini(env.GEMINI_API_KEY, systemPrompt, userPrompt);
  }
  if (!resp && env.AI) {
    resp = await callWorkersAi(env.AI, CF_FALLBACK_MODEL, systemPrompt, userPrompt);
  }
  if (!resp) return null;

  const jsonStr = extractJsonObject(resp.text);
  if (!jsonStr) return null;

  try {
    const parsed = JSON.parse(jsonStr) as {
      runtime?: string;
      genres?: string[];
      certification?: string;
      overallRating?: number;
      synopsis?: string;
    };
    const genres = Array.isArray(parsed.genres)
      ? parsed.genres
          .map((g) => String(g).trim())
          .filter((g) => g.length > 0 && g.length <= 20)
          .slice(0, 4)
      : [];
    const ratingNum =
      typeof parsed.overallRating === 'number' &&
      parsed.overallRating > 0 &&
      parsed.overallRating <= 10
        ? Number(parsed.overallRating.toFixed(1))
        : movie.overallRating ?? 8.0;

    return {
      runtime:
        typeof parsed.runtime === 'string' && parsed.runtime.trim()
          ? parsed.runtime.trim()
          : movie.runtime || '2h 00m',
      genres: genres.length > 0 ? genres : movie.genres || ['Drama'],
      certification:
        typeof parsed.certification === 'string' && parsed.certification.trim()
          ? parsed.certification.trim()
          : movie.certification || 'PG-13',
      overallRating: ratingNum,
      synopsis:
        typeof parsed.synopsis === 'string' && parsed.synopsis.trim()
          ? parsed.synopsis.trim()
          : movie.synopsis || '',
    };
  } catch {
    return null;
  }
}
