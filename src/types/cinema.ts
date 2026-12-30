export type MediaType = 'movie' | 'series';

export type WatchStatus = 'watchlist' | 'watched';

export type WatchlistPriority = 'high' | 'normal' | 'low';

export interface SeriesEpisode {
  key: string; // e.g. "S1E1"
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  airdate: string | null;
  runtimeMinutes: number | null;
  rating: number | null;
  summary: string | null;
}

export interface SeriesSeason {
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

export interface ImdbSearchResult {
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

export interface ImdbTitleDetails extends ImdbSearchResult {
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

export interface LibraryEntry {
  imdbId: string;
  title: string;
  mediaType: MediaType;
  formatLabel: string;
  year: number | null;
  yearRange: string;
  cast: string;
  posterUrl: string | null;
  imdbUrl: string;
  imdbRank: number | null;
  director: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  plot: string | null;
  externalRating: number | null;
  status: WatchStatus;
  userRating: number | null; // 1 to 10
  review: string;
  watchedAt: string | null; // ISO date string YYYY-MM-DD
  addedAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  priority: WatchlistPriority;
  favorite: boolean;
  seasonsWatched: number | null;
  totalSeasons?: number | null;
  totalEpisodes?: number | null;
  watchedEpisodeKeys?: string[];
}
