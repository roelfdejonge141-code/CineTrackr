import { useCallback, useEffect, useState } from 'react';
import type {
  ImdbSearchResult,
  ImdbTitleDetails,
  LibraryEntry,
  WatchlistPriority,
  WatchStatus,
} from '../types/cinema';

const STORAGE_KEY = 'cinetrackr_library_v1';
const LEGACY_STORAGE_KEY = 'cineledger_library_v1';

function loadStoredEntries(): LibraryEntry[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LibraryEntry =>
        Boolean(item) &&
        typeof item.imdbId === 'string' &&
        typeof item.title === 'string' &&
        (item.status === 'watchlist' || item.status === 'watched'),
    );
  } catch {
    return [];
  }
}

export function buildEntryFromImdb(
  item: ImdbSearchResult | ImdbTitleDetails,
  status: WatchStatus,
  overrides?: Partial<LibraryEntry>,
): LibraryEntry {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const details = item as Partial<ImdbTitleDetails>;

  return {
    imdbId: item.imdbId,
    title: item.title,
    mediaType: item.mediaType,
    formatLabel: item.formatLabel,
    year: item.year,
    yearRange: item.yearRange,
    cast: item.cast,
    posterUrl: item.posterUrl,
    imdbUrl: item.imdbUrl,
    imdbRank: item.imdbRank,
    director: details.director ?? null,
    genres: Array.isArray(details.genres) ? details.genres : [],
    runtimeMinutes: details.runtimeMinutes ?? null,
    plot: details.plot ?? null,
    externalRating: details.externalRating ?? null,
    status,
    userRating: null,
    review: '',
    watchedAt: status === 'watched' ? today : null,
    addedAt: now,
    updatedAt: now,
    priority: 'normal',
    favorite: false,
    seasonsWatched: null,
    totalSeasons: details.totalSeasons ?? null,
    totalEpisodes: details.totalEpisodes ?? null,
    watchedEpisodeKeys: [],
    ...overrides,
  };
}

export function useCinemaLibrary() {
  const [entries, setEntries] = useState<LibraryEntry[]>(() => loadStoredEntries());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (error) {
      console.error('Failed to persist library to localStorage:', error);
    }
  }, [entries]);

  const enrichEntryFromImdb = useCallback(async (imdbId: string) => {
    try {
      const res = await fetch(`/api/imdb/title/${encodeURIComponent(imdbId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { title?: ImdbTitleDetails };
      const enriched = data.title;
      if (!enriched) return;

      setEntries((prev) =>
        prev.map((entry) => {
          if (entry.imdbId !== imdbId) return entry;
          return {
            ...entry,
            posterUrl: enriched.posterUrl ?? entry.posterUrl,
            imdbRank: enriched.imdbRank ?? entry.imdbRank,
            director: enriched.director ?? entry.director,
            genres: enriched.genres.length > 0 ? enriched.genres : entry.genres,
            runtimeMinutes: enriched.runtimeMinutes ?? entry.runtimeMinutes,
            plot: enriched.plot ?? entry.plot,
            externalRating: enriched.externalRating ?? entry.externalRating,
            cast: enriched.cast || entry.cast,
            totalSeasons: enriched.totalSeasons ?? entry.totalSeasons ?? null,
            totalEpisodes: enriched.totalEpisodes ?? entry.totalEpisodes ?? null,
          };
        }),
      );
    } catch {
      // Background enrichment is best-effort
    }
  }, []);

  const addOrUpdateFromImdb = useCallback(
    (
      item: ImdbSearchResult | ImdbTitleDetails,
      status: WatchStatus,
      overrides?: {
        userRating?: number | null;
        review?: string;
        watchedAt?: string | null;
        priority?: WatchlistPriority;
        favorite?: boolean;
        seasonsWatched?: number | null;
      },
    ): LibraryEntry => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      let savedEntry: LibraryEntry | null = null;

      setEntries((prev) => {
        const existingIndex = prev.findIndex((e) => e.imdbId === item.imdbId);
        if (existingIndex >= 0) {
          const current = prev[existingIndex];
          const updated: LibraryEntry = {
            ...current,
            status,
            userRating:
              overrides?.userRating !== undefined ? overrides.userRating : current.userRating,
            review: overrides?.review !== undefined ? overrides.review : current.review,
            watchedAt:
              overrides?.watchedAt !== undefined
                ? overrides.watchedAt
                : status === 'watched'
                  ? current.watchedAt ?? today
                  : null,
            priority: overrides?.priority ?? current.priority,
            favorite: overrides?.favorite ?? current.favorite,
            seasonsWatched:
              overrides?.seasonsWatched !== undefined
                ? overrides.seasonsWatched
                : current.seasonsWatched,
            updatedAt: now,
          };
          savedEntry = updated;
          const next = [...prev];
          next[existingIndex] = updated;
          return next;
        }

        const created = buildEntryFromImdb(item, status, overrides);
        savedEntry = created;
        return [created, ...prev];
      });

      void enrichEntryFromImdb(item.imdbId);
      return savedEntry ?? buildEntryFromImdb(item, status, overrides);
    },
    [enrichEntryFromImdb],
  );

  const updateEntry = useCallback((imdbId: string, patch: Partial<LibraryEntry>) => {
    const now = new Date().toISOString();
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.imdbId !== imdbId) return entry;
        const nextStatus = patch.status ?? entry.status;
        return {
          ...entry,
          ...patch,
          watchedAt:
            patch.watchedAt !== undefined
              ? patch.watchedAt
              : nextStatus === 'watched' && !entry.watchedAt
                ? now.slice(0, 10)
                : entry.watchedAt,
          updatedAt: now,
        };
      }),
    );
  }, []);

  const removeEntry = useCallback((imdbId: string) => {
    setEntries((prev) => prev.filter((entry) => entry.imdbId !== imdbId));
  }, []);

  const restoreEntry = useCallback((entry: LibraryEntry) => {
    setEntries((prev) => {
      if (prev.some((item) => item.imdbId === entry.imdbId)) return prev;
      return [entry, ...prev];
    });
  }, []);

  const replaceEntries = useCallback((nextEntries: LibraryEntry[]) => {
    setEntries(nextEntries);
  }, []);

  const clearLibrary = useCallback(() => {
    setEntries([]);
  }, []);

  const getEntryById = useCallback(
    (imdbId: string) => entries.find((entry) => entry.imdbId === imdbId) ?? null,
    [entries],
  );

  return {
    entries,
    addOrUpdateFromImdb,
    updateEntry,
    removeEntry,
    restoreEntry,
    enrichEntryFromImdb,
    replaceEntries,
    clearLibrary,
    getEntryById,
  };
}
