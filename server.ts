import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

type MediaType = 'movie' | 'series';

interface ImdbSuggestionItem {
  id?: string;
  l?: string;
  q?: string;
  qid?: string;
  rank?: number;
  s?: string;
  tl?: string;
  y?: number;
  yr?: string;
  i?: {
    height?: number;
    width?: number;
    imageUrl?: string;
  };
}

interface ImdbSearchResult {
  imdbId: string;
  title: string;
  mediaType: MediaType;
  formatLabel: string;
  year: number | null;
  yearRange: string;
  cast: string;
  imdbRank: number | null;
  posterUrl: string | null;
  imdbUrl: string;
}

interface SeriesEpisode {
  key: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  airdate: string | null;
  runtimeMinutes: number | null;
  rating: number | null;
  summary: string | null;
}

interface SeriesSeason {
  seasonNumber: number;
  name: string | null;
  summary: string | null;
  posterUrl: string | null;
  networkOrChannel: string | null;
  episodeCount: number;
  premiereDate: string | null;
  endDate: string | null;
  episodes: SeriesEpisode[];
}

interface ImdbTitleDetails extends ImdbSearchResult {
  director: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  plot: string | null;
  externalRating: number | null;
  networkOrStudio: string | null;
  seriesStatus: string | null;
  totalSeasons: number | null;
  totalEpisodes: number | null;
  seasons: SeriesSeason[];
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const searchCache = new Map<string, CacheEntry<ImdbSearchResult[]>>();
const detailCache = new Map<string, CacheEntry<ImdbTitleDetails>>();

const SEARCH_TTL_MS = 15 * 60 * 1000;
const DETAIL_TTL_MS = 60 * 60 * 1000;

const ALLOWED_QIDS = new Set([
  'movie',
  'tvSeries',
  'tvMiniSeries',
  'tvMovie',
  'tvSpecial',
  'short',
  'video',
]);

const SERIES_QIDS = new Set(['tvSeries', 'tvMiniSeries']);

function getFormatLabel(qid?: string, q?: string): string {
  switch (qid) {
    case 'movie':
      return 'Feature Film';
    case 'tvSeries':
      return 'TV Series';
    case 'tvMiniSeries':
      return 'Mini-Series';
    case 'tvMovie':
      return 'TV Movie';
    case 'tvSpecial':
      return 'TV Special';
    case 'short':
      return 'Short Film';
    default:
      return q ? q.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Title';
  }
}

function resizeAmazonPoster(url?: string): string | null {
  if (!url || !url.startsWith('https://')) return null;
  // Use Amazon's dynamic resize suffix for crisp 500px-wide posters
  const resized = url.replace(/\._V1_.*\.(jpg|jpeg|png)$/i, '._V1_UX500_.$1');
  return `/api/imdb/poster?url=${encodeURIComponent(resized)}`;
}

function proxySeasonPoster(url?: string | null): string | null {
  if (!url || !url.startsWith('https://static.tvmaze.com/uploads/images/')) return null;
  return `/api/imdb/poster?url=${encodeURIComponent(url)}`;
}

function mapSuggestionToResult(item: ImdbSuggestionItem): ImdbSearchResult | null {
  if (!item.id || !item.id.startsWith('tt') || !item.l) return null;
  if (item.qid && !ALLOWED_QIDS.has(item.qid)) return null;

  const isSeries = item.qid ? SERIES_QIDS.has(item.qid) : Boolean(item.yr);
  const yearRange = item.yr
    ? item.yr.replace('-', '–')
    : item.y
      ? String(item.y)
      : '';

  return {
    imdbId: item.id,
    title: item.l,
    mediaType: isSeries ? 'series' : 'movie',
    formatLabel: getFormatLabel(item.qid, item.q),
    year: typeof item.y === 'number' ? item.y : null,
    yearRange,
    cast: item.s ?? '',
    imdbRank: typeof item.rank === 'number' ? item.rank : null,
    posterUrl: resizeAmazonPoster(item.i?.imageUrl),
    imdbUrl: `https://www.imdb.com/title/${item.id}/`,
  };
}

async function fetchImdbSuggestions(query: string): Promise<ImdbSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const normalized = trimmed
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .trim()
    .replace(/\s+/g, '_');

  const slug = normalized || encodeURIComponent(trimmed.toLowerCase());
  const firstCharMatch = slug.match(/^[a-z0-9]/);
  const firstChar = firstCharMatch ? firstCharMatch[0] : 'x';

  const url = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`;

  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CineTrackr/1.0)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`IMDb suggestion API returned ${response.status}`);
  }

  const data = (await response.json()) as { d?: ImdbSuggestionItem[] };
  const results = (data.d ?? [])
    .map(mapSuggestionToResult)
    .filter((item): item is ImdbSearchResult => item !== null);

  searchCache.set(cacheKey, {
    value: results,
    expiresAt: Date.now() + SEARCH_TTL_MS,
  });

  return results;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface TvMazeSeasonRaw {
  number?: number;
  name?: string;
  episodeOrder?: number | null;
  premiereDate?: string | null;
  endDate?: string | null;
  summary?: string | null;
  image?: { medium?: string; original?: string } | null;
  network?: { name?: string } | null;
  webChannel?: { name?: string } | null;
}

interface TvMazeEpisodeRaw {
  season?: number;
  number?: number | null;
  name?: string;
  airdate?: string | null;
  runtime?: number | null;
  rating?: { average?: number | null };
  summary?: string | null;
}

async function fetchTvMazeDetails(imdbId: string): Promise<Partial<ImdbTitleDetails> | null> {
  try {
    const res = await fetch(`https://api.tvmaze.com/lookup/shows?imdb=${imdbId}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: number;
      genres?: string[];
      averageRuntime?: number;
      runtime?: number;
      summary?: string;
      status?: string;
      rating?: { average?: number | null };
      network?: { name?: string };
      webChannel?: { name?: string };
    };

    const showNetwork = data.network?.name ?? data.webChannel?.name ?? null;
    let seasons: SeriesSeason[] = [];
    let totalSeasons: number | null = null;
    let totalEpisodes: number | null = null;

    if (typeof data.id === 'number') {
      try {
        const fullRes = await fetch(
          `https://api.tvmaze.com/shows/${data.id}?embed[]=seasons&embed[]=episodes`,
          { signal: AbortSignal.timeout(5500) },
        );
        if (fullRes.ok) {
          const fullJson = (await fullRes.json()) as {
            _embedded?: {
              seasons?: TvMazeSeasonRaw[];
              episodes?: TvMazeEpisodeRaw[];
            };
          };
          const rawSeasons = fullJson._embedded?.seasons ?? [];
          const rawEpisodes = fullJson._embedded?.episodes ?? [];

          const seasonMap = new Map<number, SeriesSeason>();
          for (const s of rawSeasons) {
            if (typeof s.number !== 'number' || s.number < 1) continue;
            const rawImage = s.image?.medium || s.image?.original || null;
            seasonMap.set(s.number, {
              seasonNumber: s.number,
              name: s.name?.trim() || null,
              summary: s.summary ? stripHtml(s.summary) : null,
              posterUrl: proxySeasonPoster(rawImage),
              networkOrChannel: s.network?.name ?? s.webChannel?.name ?? showNetwork,
              episodeCount: typeof s.episodeOrder === 'number' ? s.episodeOrder : 0,
              premiereDate: s.premiereDate || null,
              endDate: s.endDate || null,
              episodes: [],
            });
          }

          for (const ep of rawEpisodes) {
            if (typeof ep.season !== 'number' || ep.season < 1) continue;
            if (typeof ep.number !== 'number' || ep.number < 1) continue;

            let targetSeason = seasonMap.get(ep.season);
            if (!targetSeason) {
              targetSeason = {
                seasonNumber: ep.season,
                name: null,
                summary: null,
                posterUrl: null,
                networkOrChannel: showNetwork,
                episodeCount: 0,
                premiereDate: null,
                endDate: null,
                episodes: [],
              };
              seasonMap.set(ep.season, targetSeason);
            }

            targetSeason.episodes.push({
              key: `S${ep.season}E${ep.number}`,
              seasonNumber: ep.season,
              episodeNumber: ep.number,
              title: ep.name?.trim() || `Episode ${ep.number}`,
              airdate: ep.airdate || null,
              runtimeMinutes: typeof ep.runtime === 'number' ? ep.runtime : null,
              rating: typeof ep.rating?.average === 'number' ? ep.rating.average : null,
              summary: ep.summary ? stripHtml(ep.summary) : null,
            });
          }

          seasons = Array.from(seasonMap.values())
            .sort((a, b) => a.seasonNumber - b.seasonNumber)
            .map((season) => {
              const sortedEpisodes = [...season.episodes].sort(
                (a, b) => a.episodeNumber - b.episodeNumber,
              );
              const episodeDates = sortedEpisodes
                .map((ep) => ep.airdate)
                .filter((d): d is string => Boolean(d));
              return {
                ...season,
                premiereDate: season.premiereDate || episodeDates[0] || null,
                endDate: season.endDate || episodeDates[episodeDates.length - 1] || null,
                episodeCount:
                  sortedEpisodes.length > 0 ? sortedEpisodes.length : season.episodeCount,
                episodes: sortedEpisodes,
              };
            })
            .filter((season) => season.episodes.length > 0 || season.episodeCount > 0);

          if (seasons.length > 0) {
            totalSeasons = seasons.length;
            const countedEpisodes = seasons.reduce(
              (sum, s) => sum + (s.episodes.length || s.episodeCount),
              0,
            );
            totalEpisodes = countedEpisodes > 0 ? countedEpisodes : null;
          }
        }
      } catch {
        // Keep base TVmaze show metadata if embedded fetch fails
      }
    }

    return {
      genres: Array.isArray(data.genres) ? data.genres.slice(0, 4) : [],
      runtimeMinutes: data.averageRuntime ?? data.runtime ?? null,
      plot: data.summary ? stripHtml(data.summary) : null,
      externalRating: typeof data.rating?.average === 'number' ? data.rating.average : null,
      networkOrStudio: data.network?.name ?? data.webChannel?.name ?? null,
      seriesStatus: data.status ?? null,
      totalSeasons,
      totalEpisodes,
      seasons,
    };
  } catch {
    return null;
  }
}

async function fetchWikidataAndWikiSummary(imdbId: string): Promise<Partial<ImdbTitleDetails> | null> {
  try {
    const sparql = `
      SELECT ?duration (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres) (SAMPLE(?dirLabel) AS ?director) ?article WHERE {
        ?item wdt:P345 "${imdbId}".
        OPTIONAL { ?item wdt:P2047 ?duration. }
        OPTIONAL {
          ?item wdt:P136 ?genre.
          ?genre rdfs:label ?genreLabel.
          FILTER(LANG(?genreLabel) = "en")
        }
        OPTIONAL {
          ?item wdt:P57 ?dir.
          ?dir rdfs:label ?dirLabel.
          FILTER(LANG(?dirLabel) = "en")
        }
        OPTIONAL {
          ?article schema:about ?item;
                   schema:isPartOf <https://en.wikipedia.org/>.
        }
      }
      GROUP BY ?duration ?article
      LIMIT 1
    `;

    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        headers: {
          'User-Agent': 'CineTrackrApp/1.0 (https://localhost)',
          Accept: 'application/sparql-results+json',
        },
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: {
        bindings?: Array<{
          duration?: { value?: string };
          genres?: { value?: string };
          director?: { value?: string };
          article?: { value?: string };
        }>;
      };
    };

    const binding = json.results?.bindings?.[0];
    if (!binding) return null;

    const durationRaw = binding.duration?.value ? Number(binding.duration.value) : null;
    const genres = binding.genres?.value
      ? binding.genres.value
          .split('|')
          .map((g) => g.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];
    const director = binding.director?.value?.trim() || null;

    let plot: string | null = null;
    const articleUrl = binding.article?.value;
    if (articleUrl) {
      const slug = articleUrl.split('/wiki/')[1];
      if (slug) {
        try {
          const wikiRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
            {
              headers: { 'User-Agent': 'CineTrackrApp/1.0' },
              signal: AbortSignal.timeout(3500),
            },
          );
          if (wikiRes.ok) {
            const wikiJson = (await wikiRes.json()) as { extract?: string };
            if (wikiJson.extract) {
              plot = wikiJson.extract;
            }
          }
        } catch {
          // Ignore Wikipedia summary timeout
        }
      }
    }

    return {
      runtimeMinutes: durationRaw && !Number.isNaN(durationRaw) ? Math.round(durationRaw) : null,
      genres,
      director,
      plot,
    };
  } catch {
    return null;
  }
}

async function fetchImdbTitleDetails(imdbId: string): Promise<ImdbTitleDetails | null> {
  const cached = detailCache.get(imdbId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const suggestions = await fetchImdbSuggestions(imdbId);
  const base = suggestions.find((s) => s.imdbId === imdbId) ?? suggestions[0];
  if (!base) return null;

  const [tvMaze, wikidata] = await Promise.all([
    base.mediaType === 'series' ? fetchTvMazeDetails(imdbId) : Promise.resolve(null),
    fetchWikidataAndWikiSummary(imdbId),
  ]);

  const details: ImdbTitleDetails = {
    ...base,
    director: wikidata?.director ?? null,
    genres:
      tvMaze?.genres && tvMaze.genres.length > 0
        ? tvMaze.genres
        : wikidata?.genres ?? [],
    runtimeMinutes: tvMaze?.runtimeMinutes ?? wikidata?.runtimeMinutes ?? null,
    plot: tvMaze?.plot ?? wikidata?.plot ?? null,
    externalRating: tvMaze?.externalRating ?? null,
    networkOrStudio: tvMaze?.networkOrStudio ?? null,
    seriesStatus: tvMaze?.seriesStatus ?? null,
    totalSeasons: tvMaze?.totalSeasons ?? null,
    totalEpisodes: tvMaze?.totalEpisodes ?? null,
    seasons: tvMaze?.seasons ?? [],
  };

  detailCache.set(imdbId, {
    value: details,
    expiresAt: Date.now() + DETAIL_TTL_MS,
  });

  return details;
}

const FEATURED_QUERIES = [
  'tt1375666', // Inception
  'tt15239678', // Dune: Part Two
  'tt11280740', // Severance
  'tt0903747', // Breaking Bad
  'tt6751668', // Parasite
  'tt14452776', // The Bear
];

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  // Live IMDb Search API
  app.get('/api/imdb/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';

    if (!rawQuery || rawQuery.length > 100) {
      res.status(400).json({ error: 'Provide a search query between 1 and 100 characters.' });
      return;
    }

    try {
      let results = await fetchImdbSuggestions(rawQuery);
      if (typeFilter === 'movie' || typeFilter === 'series') {
        results = results.filter((item) => item.mediaType === typeFilter);
      }
      res.json({ results });
    } catch (error) {
      console.error('IMDb search failed:', error);
      res.status(502).json({ error: 'Unable to reach IMDb catalog right now.' });
    }
  });

  // Live IMDb Featured/Popular Picks
  app.get('/api/imdb/featured', async (_req: Request, res: Response) => {
    try {
      const lists = await Promise.all(
        FEATURED_QUERIES.map((id) => fetchImdbSuggestions(id).catch(() => [])),
      );
      const results = lists
        .map((list, idx) => list.find((item) => item.imdbId === FEATURED_QUERIES[idx]) ?? list[0])
        .filter((item): item is ImdbSearchResult => Boolean(item));
      res.json({ results });
    } catch (error) {
      console.error('IMDb featured failed:', error);
      res.status(502).json({ error: 'Unable to load featured IMDb titles.' });
    }
  });

  // Enriched IMDb Title Details
  app.get('/api/imdb/title/:imdbId', async (req: Request, res: Response) => {
    const imdbId = String(req.params.imdbId ?? '').trim();
    if (!/^tt\d{5,12}$/.test(imdbId)) {
      res.status(400).json({ error: 'Invalid IMDb title ID.' });
      return;
    }

    try {
      const details = await fetchImdbTitleDetails(imdbId);
      if (!details) {
        res.status(404).json({ error: 'Title not found in IMDb catalog.' });
        return;
      }
      res.json({ title: details });
    } catch (error) {
      console.error('IMDb title detail failed:', error);
      res.status(502).json({ error: 'Unable to fetch IMDb title metadata.' });
    }
  });

  // Strict allowlisted Poster Image Proxy (IMDb & TVmaze season posters)
  app.get('/api/imdb/poster', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const isAllowedHost =
      rawUrl.startsWith('https://m.media-amazon.com/images/') ||
      rawUrl.startsWith('https://ia.media-imdb.com/images/') ||
      rawUrl.startsWith('https://static.tvmaze.com/uploads/images/');

    if (!isAllowedHost) {
      res.status(400).send('Invalid poster URL.');
      return;
    }

    try {
      const upstream = await fetch(rawUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Poster unavailable.');
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(502).send('Failed to load poster.');
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CineTrackr server running at http://0.0.0.0:${PORT}`);
  });
}

createApp();
