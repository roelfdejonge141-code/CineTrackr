import {
  Check,
  ChevronDown,
  ExternalLink,
  Heart,
  Loader2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ImdbSearchResult,
  ImdbTitleDetails,
  LibraryEntry,
  SeriesEpisode,
  WatchlistPriority,
  WatchStatus,
} from '../types/cinema';
import { PosterImage } from './PosterImage';
import { SimilarTitles } from './SimilarTitles';

interface TitleDetailModalProps {
  entry: LibraryEntry | null;
  onClose: () => void;
  onSave: (imdbId: string, patch: Partial<LibraryEntry>) => void;
  onDelete: (imdbId: string) => void;
  entriesById: Map<string, LibraryEntry>;
  onAddWatchlist: (item: ImdbSearchResult) => void;
  onOpenEntry: (entry: LibraryEntry) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Unwatchable',
  2: 'Poor',
  3: 'Weak',
  4: 'Subpar',
  5: 'Average',
  6: 'Fine',
  7: 'Good',
  8: 'Great',
  9: 'Outstanding',
  10: 'Masterpiece',
};

function formatIsoDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function TitleDetailModal({
  entry,
  onClose,
  onSave,
  onDelete,
  entriesById,
  onAddWatchlist,
  onOpenEntry,
}: TitleDetailModalProps) {
  const [status, setStatus] = useState<WatchStatus>('watchlist');
  const [userRating, setUserRating] = useState<number | null>(null);
  const [review, setReview] = useState('');
  const [watchedAt, setWatchedAt] = useState('');
  const [priority, setPriority] = useState<WatchlistPriority>('normal');
  const [favorite, setFavorite] = useState(false);
  const [seasonsWatched, setSeasonsWatched] = useState('');
  const [watchedEpisodeKeys, setWatchedEpisodeKeys] = useState<string[]>([]);
  const [activeSeasonNumber, setActiveSeasonNumber] = useState<number>(1);
  const [expandedEpisodeKey, setExpandedEpisodeKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [liveDetails, setLiveDetails] = useState<ImdbTitleDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setStatus(entry.status);
    setUserRating(entry.userRating);
    setReview(entry.review);
    setWatchedAt(entry.watchedAt ?? new Date().toISOString().slice(0, 10));
    setPriority(entry.priority);
    setFavorite(entry.favorite);
    setSeasonsWatched(entry.seasonsWatched !== null ? String(entry.seasonsWatched) : '');
    setWatchedEpisodeKeys(entry.watchedEpisodeKeys ?? []);
    setActiveSeasonNumber(1);
    setExpandedEpisodeKey(null);
    setConfirmDelete(false);
    setLiveDetails(null);

    let cancelled = false;
    setLoadingDetails(true);
    fetch(`/api/imdb/title/${encodeURIComponent(entry.imdbId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { title?: ImdbTitleDetails } | null) => {
        if (!cancelled && data?.title) {
          setLiveDetails(data.title);
          if (data.title.seasons.length > 0) {
            setActiveSeasonNumber(data.title.seasons[0].seasonNumber);
          }
        }
      })
      .catch(() => {
        // Ignore enrichment errors
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entry]);

  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entry, onClose]);

  const watchedKeySet = useMemo(
    () => new Set(watchedEpisodeKeys),
    [watchedEpisodeKeys],
  );

  const seasons = useMemo(() => liveDetails?.seasons ?? [], [liveDetails]);
  const activeSeason = useMemo(
    () =>
      seasons.find((s) => s.seasonNumber === activeSeasonNumber) ??
      seasons[0] ??
      null,
    [seasons, activeSeasonNumber],
  );

  const seriesRuntime = liveDetails?.runtimeMinutes ?? entry?.runtimeMinutes ?? null;
  const entryYearRange = entry?.yearRange ?? '';

  const activeSeasonYearLabel = useMemo(() => {
    if (!activeSeason?.premiereDate) return entryYearRange;
    const startYear = activeSeason.premiereDate.slice(0, 4);
    const endYear = activeSeason.endDate?.slice(0, 4);
    if (endYear && endYear !== startYear) return `${startYear}–${endYear}`;
    return startYear;
  }, [activeSeason, entryYearRange]);

  const activeSeasonRuntime = useMemo(() => {
    if (!activeSeason) return seriesRuntime;
    const runtimes = activeSeason.episodes
      .map((ep) => ep.runtimeMinutes)
      .filter((r): r is number => typeof r === 'number' && r > 0);
    if (runtimes.length === 0) return seriesRuntime;
    const avg = runtimes.reduce((sum, r) => sum + r, 0) / runtimes.length;
    return Math.round(avg);
  }, [activeSeason, seriesRuntime]);

  const activeSeasonEpisodeRating = useMemo(() => {
    if (!activeSeason) return null;
    const ratings = activeSeason.episodes
      .map((ep) => ep.rating)
      .filter((r): r is number => typeof r === 'number' && r > 0);
    if (ratings.length === 0) return null;
    return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
  }, [activeSeason]);

  const activeAirSpan = useMemo(() => {
    if (!activeSeason?.premiereDate) return null;
    const start = formatIsoDate(activeSeason.premiereDate);
    const end = formatIsoDate(activeSeason.endDate);
    if (start && end && activeSeason.endDate !== activeSeason.premiereDate) {
      return `${start} – ${end}`;
    }
    return start;
  }, [activeSeason]);

  if (!entry) return null;

  const displayDirector = liveDetails?.director ?? entry.director;
  const displayGenres =
    liveDetails?.genres && liveDetails.genres.length > 0 ? liveDetails.genres : entry.genres;
  const seriesPlot = liveDetails?.plot ?? entry.plot;
  const seriesExternalRating = liveDetails?.externalRating ?? entry.externalRating;
  const seriesPoster = liveDetails?.posterUrl ?? entry.posterUrl;
  const displayCast = liveDetails?.cast || entry.cast;
  const displayTotalSeasons = liveDetails?.totalSeasons ?? entry.totalSeasons ?? null;
  const displayTotalEpisodes = liveDetails?.totalEpisodes ?? entry.totalEpisodes ?? null;

  const activePoster =
    entry.mediaType === 'series' && activeSeason?.posterUrl
      ? activeSeason.posterUrl
      : seriesPoster;
  const activePlot =
    entry.mediaType === 'series' && activeSeason?.summary
      ? activeSeason.summary
      : seriesPlot;
  const activeNetwork =
    entry.mediaType === 'series' && activeSeason?.networkOrChannel
      ? activeSeason.networkOrChannel
      : liveDetails?.networkOrStudio ?? null;
  const activeSeasonEpisodeCount = activeSeason
    ? activeSeason.episodes.length || activeSeason.episodeCount
    : null;
  const activeDisplayRating =
    entry.mediaType === 'series' && activeSeasonEpisodeRating !== null
      ? activeSeasonEpisodeRating
      : seriesExternalRating;

  const totalLoadedEpisodes = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
  const totalWatchedEpisodes = watchedEpisodeKeys.length;
  const progressPercent =
    totalLoadedEpisodes > 0
      ? Math.min(100, Math.round((totalWatchedEpisodes / totalLoadedEpisodes) * 100))
      : 0;

  const syncSeasonsWatchedFromKeys = (nextKeys: Set<string>) => {
    if (seasons.length === 0) return;
    const completedSeasons = seasons.filter(
      (s) => s.episodes.length > 0 && s.episodes.every((ep) => nextKeys.has(ep.key)),
    ).length;
    setSeasonsWatched(String(completedSeasons));
  };

  const toggleEpisode = (episode: SeriesEpisode) => {
    const nextSet = new Set(watchedKeySet);
    if (nextSet.has(episode.key)) {
      nextSet.delete(episode.key);
    } else {
      nextSet.add(episode.key);
    }
    const nextList = Array.from(nextSet);
    setWatchedEpisodeKeys(nextList);
    syncSeasonsWatchedFromKeys(nextSet);
  };

  const toggleWholeSeason = (seasonEpisodes: SeriesEpisode[], allWatched: boolean) => {
    const nextSet = new Set(watchedKeySet);
    for (const ep of seasonEpisodes) {
      if (allWatched) {
        nextSet.delete(ep.key);
      } else {
        nextSet.add(ep.key);
      }
    }
    const nextList = Array.from(nextSet);
    setWatchedEpisodeKeys(nextList);
    syncSeasonsWatchedFromKeys(nextSet);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSeasons =
      entry.mediaType === 'series' && seasonsWatched.trim() !== ''
        ? Math.max(0, Math.min(99, Number(seasonsWatched)))
        : null;

    onSave(entry.imdbId, {
      status,
      userRating: status === 'watched' ? userRating : null,
      review: review.trim(),
      watchedAt: status === 'watched' ? watchedAt || new Date().toISOString().slice(0, 10) : null,
      priority,
      favorite: status === 'watched' ? favorite : false,
      seasonsWatched:
        parsedSeasons !== null && !Number.isNaN(parsedSeasons) ? parsedSeasons : null,
      totalSeasons: displayTotalSeasons,
      totalEpisodes: displayTotalEpisodes,
      watchedEpisodeKeys: entry.mediaType === 'series' ? watchedEpisodeKeys : [],
      director: displayDirector,
      genres: displayGenres,
      runtimeMinutes: seriesRuntime,
      plot: seriesPlot,
      externalRating: seriesExternalRating,
      posterUrl: seriesPoster,
      cast: displayCast,
    });
    onClose();
  };

  const activeSeasonAllWatched =
    Boolean(activeSeason) &&
    activeSeason!.episodes.length > 0 &&
    activeSeason!.episodes.every((ep) => watchedKeySet.has(ep.key));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
    >
      <div className="w-full max-w-[1728px] bg-[var(--gnome-window-bg)] border border-[var(--gnome-border-strong)] rounded-2xl shadow-2xl overflow-hidden my-auto lg:h-[min(1020px,94vh)] max-h-[94vh] flex flex-col">
        {/* AdwDialog HeaderBar */}
        <div className="relative flex items-center justify-between gap-4 px-5 h-12 border-b border-[var(--gnome-border)] bg-[var(--gnome-header-bg)] shrink-0">
          <div className="flex items-center gap-2 text-xs text-[var(--gnome-fg-muted)]">
            <span className="font-mono text-[var(--gnome-fg)] font-medium">
              {entry.imdbId}
            </span>
            <span aria-hidden="true">·</span>
            <span>{entry.formatLabel}</span>
            {loadingDetails && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--gnome-fg-muted)]">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  Syncing info
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] transition-colors cursor-pointer"
            aria-label="Close title details"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body + Pinned ActionBar Footer */}
        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 p-5 overflow-y-auto">
            <div
              className={
                entry.mediaType === 'series'
                  ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-full min-h-0'
                  : 'lg:h-full min-h-0 flex flex-col'
              }
            >
              {/* Left / Main Column: Fixed-size Poster + Fixed-height Info Block + Collection Tracking */}
              <div
                className={
                  entry.mediaType === 'series'
                    ? 'lg:col-span-7 lg:h-full min-h-0 flex flex-col gap-3.5'
                    : 'lg:h-full min-h-0 flex flex-col gap-4'
                }
              >
                {/* Title Metadata Header (fixed-size poster + fixed-height info block with scrollable season info) */}
                <div className="flex flex-col sm:flex-row gap-5 items-start shrink-0">
                  <div className="w-36 h-54 sm:w-44 sm:h-66 shrink-0 rounded-xl overflow-hidden border border-[var(--gnome-border)] shadow-sm bg-[var(--gnome-surface-subtle)]">
                    <PosterImage
                      src={activePoster}
                      title={
                        entry.mediaType === 'series' && activeSeason
                          ? `${entry.title} Season ${activeSeason.seasonNumber}`
                          : entry.title
                      }
                      yearRange={
                        entry.mediaType === 'series' && activeSeason
                          ? activeSeasonYearLabel
                          : entry.yearRange
                      }
                      mediaType={entry.mediaType}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="flex-1 min-w-0 w-full sm:h-66 flex flex-col gap-2">
                    <div className="shrink-0">
                      <h2
                        id="detail-modal-title"
                        className="font-display text-xl sm:text-2xl font-bold text-[var(--gnome-fg)] leading-tight truncate"
                        title={entry.title}
                      >
                        {entry.title}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--gnome-fg-muted)] mt-1">
                        {entry.mediaType === 'series' && activeSeason ? (
                          <>
                            <span className="font-semibold text-[var(--gnome-fg)]">
                              Season {activeSeason.seasonNumber}
                              {activeSeason.name ? ` (${activeSeason.name})` : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            {activeSeasonYearLabel && (
                              <>
                                <span className="font-mono tabular-nums">
                                  {activeSeasonYearLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {activeSeasonEpisodeCount !== null && (
                              <>
                                <span className="font-mono tabular-nums">
                                  {activeSeasonEpisodeCount} Episode
                                  {activeSeasonEpisodeCount === 1 ? '' : 's'}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {activeSeasonRuntime && (
                              <>
                                <span className="font-mono tabular-nums">
                                  ~{activeSeasonRuntime} min
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {entry.yearRange && (
                              <>
                                <span className="font-mono tabular-nums">{entry.yearRange}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {displayTotalSeasons !== null && (
                              <>
                                <span className="font-mono tabular-nums">
                                  {displayTotalSeasons} Season{displayTotalSeasons === 1 ? '' : 's'}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {displayTotalEpisodes !== null && (
                              <>
                                <span className="font-mono tabular-nums">
                                  {displayTotalEpisodes} Episode
                                  {displayTotalEpisodes === 1 ? '' : 's'}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {seriesRuntime && (
                              <>
                                <span className="font-mono tabular-nums">{seriesRuntime} min</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                          </>
                        )}
                        {displayGenres.length > 0 && (
                          <>
                            <span>{displayGenres.join(' / ')}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <a
                          href={entry.imdbUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--gnome-accent-text)] font-medium hover:underline"
                        >
                          IMDb Page
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>

                    {activePlot && (
                      <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 space-y-0.5">
                        {entry.mediaType === 'series' && activeSeason && (
                          <p className="text-[11px] font-semibold text-[var(--gnome-fg-dim)]">
                            {activeSeason.summary
                              ? `Season ${activeSeason.seasonNumber} Synopsis`
                              : 'Series Overview'}
                          </p>
                        )}
                        <p className="text-sm text-[var(--gnome-fg-muted)] leading-relaxed">
                          {activePlot}
                        </p>
                      </div>
                    )}

                    <div className="shrink-0 space-y-0.5 text-xs text-[var(--gnome-fg-muted)] mt-auto">
                      {entry.mediaType === 'series' &&
                        activeSeason &&
                        (activeAirSpan || activeNetwork) && (
                          <p className="truncate">
                            <span>Season {activeSeason.seasonNumber} run:</span>{' '}
                            <span className="text-[var(--gnome-fg)] font-medium tabular-nums">
                              {[activeAirSpan, activeNetwork].filter(Boolean).join(' · ')}
                            </span>
                          </p>
                        )}
                      {displayDirector && (
                        <p className="truncate" title={displayDirector}>
                          <span>Directed by:</span>{' '}
                          <span className="text-[var(--gnome-fg)] font-medium">
                            {displayDirector}
                          </span>
                        </p>
                      )}
                      {displayCast && (
                        <p className="truncate" title={displayCast}>
                          <span>Cast:</span>{' '}
                          <span className="text-[var(--gnome-fg)]">{displayCast}</span>
                        </p>
                      )}
                      {activeDisplayRating !== null && (
                        <p>
                          <span>
                            {entry.mediaType === 'series' &&
                            activeSeason &&
                            activeSeasonEpisodeRating !== null
                              ? `Season ${activeSeason.seasonNumber} score:`
                              : 'Public score:'}
                          </span>{' '}
                          <span className="font-mono tabular-nums text-[var(--gnome-fg)] font-medium">
                            {activeDisplayRating.toFixed(1)} / 10
                          </span>
                          {entry.mediaType === 'series' &&
                            activeSeason &&
                            activeSeasonEpisodeRating !== null &&
                            seriesExternalRating !== null && (
                              <span className="text-[var(--gnome-fg-dim)] font-mono tabular-nums ml-2">
                                (Series: {seriesExternalRating.toFixed(1)})
                              </span>
                            )}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[var(--gnome-border)] pt-4 space-y-3.5 flex-1 min-h-0 flex flex-col">
                  {/* Linked Watch Status Switcher */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 shrink-0">
                    <div>
                      <label className="block text-xs font-medium text-[var(--gnome-fg-muted)] mb-1.5">
                        Collection Status
                      </label>
                      <div
                        className="inline-flex items-center rounded-lg border border-[var(--gnome-border-strong)] bg-[var(--gnome-card-bg)] overflow-hidden divide-x divide-[var(--gnome-border)]"
                        role="group"
                        aria-label="Collection status"
                      >
                        <button
                          type="button"
                          onClick={() => setStatus('watchlist')}
                          aria-pressed={status === 'watchlist'}
                          className={`min-w-[120px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            status === 'watchlist'
                              ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                              : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                          }`}
                        >
                          Want to Watch
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatus('watched')}
                          aria-pressed={status === 'watched'}
                          className={`min-w-[120px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            status === 'watched'
                              ? 'bg-[var(--gnome-accent-bg)] text-white font-semibold'
                              : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                          }`}
                        >
                          Watched
                        </button>
                      </div>
                    </div>

                    {status === 'watched' && (
                      <button
                        type="button"
                        onClick={() => setFavorite((prev) => !prev)}
                        aria-pressed={favorite}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors self-start sm:self-end whitespace-nowrap shrink-0 cursor-pointer ${
                          favorite
                            ? 'bg-[#E5A50A]/15 border-[#E5A50A]/45 text-[var(--gnome-warning-text)] font-semibold'
                            : 'bg-[var(--gnome-card-bg)] border-[var(--gnome-border-strong)] text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            favorite
                              ? 'fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D]'
                              : ''
                          }`}
                          aria-hidden="true"
                        />
                        {favorite ? 'Favorited' : 'Mark Favorite'}
                      </button>
                    )}
                  </div>

                  {status === 'watchlist' ? (
                    <div className="space-y-4 flex-1 min-h-0 flex flex-col">
                      <div className="shrink-0">
                        <label className="block text-xs font-medium text-[var(--gnome-fg-muted)] mb-1.5">
                          Watchlist Priority
                        </label>
                        <div className="inline-flex items-center rounded-lg border border-[var(--gnome-border-strong)] bg-[var(--gnome-card-bg)] overflow-hidden divide-x divide-[var(--gnome-border)]">
                          {(['high', 'normal', 'low'] as const).map((level) => (
                            <button
                              key={level}
                              type="button"
                              onClick={() => setPriority(level)}
                              aria-pressed={priority === level}
                              className={`min-w-[88px] px-3.5 py-1.5 text-xs font-medium transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                                priority === level
                                  ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                              }`}
                            >
                              {level === 'normal' ? 'Standard' : level}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 flex flex-col">
                        <label
                          htmlFor="watchlist-notes"
                          className="block text-xs font-medium text-[var(--gnome-fg-muted)] mb-1.5 shrink-0"
                        >
                          Watchlist Notes
                        </label>
                        <textarea
                          id="watchlist-notes"
                          rows={3}
                          value={review}
                          onChange={(e) => setReview(e.target.value)}
                          maxLength={2000}
                          placeholder="Why it's on your list, where it's streaming, or who recommended it…"
                          className="w-full flex-1 min-h-[84px] resize-none bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--gnome-fg)] placeholder:text-[var(--gnome-fg-dim)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 flex-1 min-h-0 flex flex-col">
                      {/* 1-10 Interactive Rating Picker */}
                      <div className="shrink-0">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-[var(--gnome-fg-muted)]">
                            Your Rating (1–10)
                          </label>
                          <div className="flex items-center gap-3 text-xs">
                            {userRating !== null ? (
                              <>
                                <span className="font-mono tabular-nums text-[var(--gnome-warning-text)] font-medium">
                                  {userRating}/10 · {RATING_LABELS[userRating]}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setUserRating(null)}
                                  className="text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] underline cursor-pointer"
                                >
                                  Clear
                                </button>
                              </>
                            ) : (
                              <span className="text-[var(--gnome-fg-dim)]">Select a score</span>
                            )}
                          </div>
                        </div>

                        <div
                          className="grid grid-cols-5 sm:grid-cols-10 gap-1.5"
                          role="radiogroup"
                          aria-label="Rating out of 10"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                            const active = userRating === score;
                            const filled = userRating !== null && score <= userRating;
                            return (
                              <button
                                key={score}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => setUserRating(score)}
                                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg border font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[var(--gnome-accent-bg)] border-[var(--gnome-accent-bg)] text-white font-semibold'
                                    : filled
                                      ? 'bg-[#E5A50A]/15 border-[#E5A50A]/45 text-[var(--gnome-warning-text)]'
                                      : 'bg-[var(--gnome-card-bg)] border-[var(--gnome-border-strong)] text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                                }`}
                              >
                                <Star
                                  className={`w-3 h-3 ${
                                    active
                                      ? 'fill-white text-white'
                                      : filled
                                        ? 'fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D]'
                                        : ''
                                  }`}
                                  aria-hidden="true"
                                />
                                {score}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Date Watched & Seasons */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
                        <div>
                          <label
                            htmlFor="watched-date"
                            className="block text-xs font-medium text-[var(--gnome-fg-muted)] mb-1.5"
                          >
                            Date Watched
                          </label>
                          <input
                            id="watched-date"
                            type="date"
                            value={watchedAt}
                            onChange={(e) => setWatchedAt(e.target.value)}
                            className="w-full bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-xl px-3.5 py-2 text-sm font-mono text-[var(--gnome-fg)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors dark:[color-scheme:dark]"
                          />
                        </div>

                        {entry.mediaType === 'series' && (
                          <div>
                            <label
                              htmlFor="seasons-watched"
                              className="block text-xs font-medium text-[var(--gnome-fg-muted)] mb-1.5"
                            >
                              Seasons Completed
                            </label>
                            <input
                              id="seasons-watched"
                              type="number"
                              min={0}
                              max={99}
                              value={seasonsWatched}
                              onChange={(e) => setSeasonsWatched(e.target.value)}
                              placeholder={
                                displayTotalSeasons ? `Out of ${displayTotalSeasons}` : 'e.g. 5'
                              }
                              className="w-full bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-xl px-3.5 py-2 text-sm font-mono tabular-nums text-[var(--gnome-fg)] placeholder:text-[var(--gnome-fg-dim)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors"
                            />
                          </div>
                        )}
                      </div>

                      {/* Review Editor */}
                      <div className="flex-1 min-h-0 flex flex-col">
                        <div className="flex items-center justify-between mb-1.5 shrink-0">
                          <label
                            htmlFor="personal-review"
                            className="text-xs font-medium text-[var(--gnome-fg-muted)]"
                          >
                            Personal Review
                          </label>
                          <span className="font-mono text-[11px] text-[var(--gnome-fg-dim)] tabular-nums">
                            {review.length} / 2000
                          </span>
                        </div>
                        <textarea
                          id="personal-review"
                          rows={3}
                          value={review}
                          onChange={(e) => setReview(e.target.value)}
                          maxLength={2000}
                          placeholder="Write your thoughts, standout performances, cinematography notes, or verdict…"
                          className="w-full flex-1 min-h-[84px] resize-none bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-xl px-3.5 py-2 text-sm text-[var(--gnome-fg)] placeholder:text-[var(--gnome-fg-dim)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors leading-relaxed"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Seasons & Episodes GNOME Boxed List */}
              {entry.mediaType === 'series' && (
                <div className="lg:col-span-5 lg:h-full min-h-0 flex flex-col lg:border-l lg:border-[var(--gnome-border)] lg:pl-6 border-t lg:border-t-0 border-[var(--gnome-border)] pt-5 lg:pt-0 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--gnome-fg)]">
                        Seasons &amp; Episodes
                      </h3>
                      <p className="text-xs text-[var(--gnome-fg-muted)] mt-0.5 tabular-nums">
                        {loadingDetails && seasons.length === 0
                          ? 'Loading episode guide…'
                          : totalLoadedEpisodes > 0
                            ? `${totalWatchedEpisodes} of ${totalLoadedEpisodes} episodes watched (${progressPercent}%)`
                            : 'Episode guide unavailable for this series'}
                      </p>
                    </div>

                    {totalLoadedEpisodes > 0 && (
                      <div className="w-full sm:w-28 h-1.5 bg-[var(--gnome-surface-subtle)] rounded-full overflow-hidden shrink-0">
                        <div
                          className="h-full bg-[var(--gnome-accent-bg)] transition-all duration-200"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {loadingDetails && seasons.length === 0 && (
                    <div className="space-y-2 animate-pulse flex-1 min-h-0">
                      <div className="h-8 w-full bg-[var(--gnome-surface-subtle)] rounded-lg" />
                      <div className="h-48 w-full bg-[var(--gnome-card-bg)] border border-[var(--gnome-border)] rounded-xl" />
                    </div>
                  )}

                  {seasons.length > 0 && activeSeason && (
                    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                      {/* Season Tabs */}
                      <div
                        className="flex flex-wrap items-center gap-1.5 shrink-0 max-h-20 overflow-y-auto pr-1"
                        role="tablist"
                        aria-label="Series seasons"
                      >
                        {seasons.map((season) => {
                          const seasonWatchedCount = season.episodes.filter((ep) =>
                            watchedKeySet.has(ep.key),
                          ).length;
                          const isSelected = season.seasonNumber === activeSeason.seasonNumber;
                          return (
                            <button
                              key={season.seasonNumber}
                              type="button"
                              role="tab"
                              aria-selected={isSelected}
                              onClick={() => {
                                setActiveSeasonNumber(season.seasonNumber);
                                setExpandedEpisodeKey(null);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--gnome-accent-bg)] border-[var(--gnome-accent-bg)] text-white font-semibold'
                                  : 'bg-[var(--gnome-card-bg)] border-[var(--gnome-border-strong)] text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                              }`}
                            >
                              <span>S{season.seasonNumber}</span>
                              {season.episodes.length > 0 && (
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    isSelected ? 'text-white/85' : 'text-[var(--gnome-fg-dim)]'
                                  }`}
                                >
                                  {seasonWatchedCount}/{season.episodes.length}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Season Boxed List */}
                      <div className="flex-1 min-h-0 flex flex-col border border-[var(--gnome-border)] rounded-xl overflow-hidden bg-[var(--gnome-card-bg)]">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--gnome-border)] bg-[var(--gnome-header-bg)] shrink-0">
                          <div className="text-xs text-[var(--gnome-fg-muted)]">
                            <span className="font-semibold text-[var(--gnome-fg)]">
                              Season {activeSeason.seasonNumber}
                              {activeSeason.name ? ` · ${activeSeason.name}` : ''}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono tabular-nums">
                              {activeSeason.episodes.length} ep
                            </span>
                          </div>

                          {activeSeason.episodes.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                toggleWholeSeason(activeSeason.episodes, activeSeasonAllWatched)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              {activeSeasonAllWatched ? 'Unmark Season' : 'Mark Season'}
                            </button>
                          )}
                        </div>

                        {activeSeason.episodes.length === 0 ? (
                          <div className="px-4 py-6 text-center text-xs text-[var(--gnome-fg-muted)]">
                            No episode breakdown listed for Season {activeSeason.seasonNumber} yet.
                          </div>
                        ) : (
                          <div className="flex-1 min-h-0 max-h-72 lg:max-h-none overflow-y-auto divide-y divide-[var(--gnome-border)]">
                            {activeSeason.episodes.map((ep) => {
                              const isChecked = watchedKeySet.has(ep.key);
                              const isExpanded = expandedEpisodeKey === ep.key;
                              return (
                                <div
                                  key={ep.key}
                                  className="px-3.5 py-2 hover:bg-[var(--gnome-surface-hover)] transition-colors"
                                >
                                  <div className="flex items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={isChecked}
                                        aria-label={`Mark ${ep.key} ${ep.title} as watched`}
                                        onClick={() => toggleEpisode(ep)}
                                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                          isChecked
                                            ? 'bg-[var(--gnome-accent-bg)] border-[var(--gnome-accent-bg)] text-white'
                                            : 'bg-[var(--gnome-window-bg)] border-[var(--gnome-border-strong)] hover:border-[var(--gnome-accent-bg)]'
                                        }`}
                                      >
                                        {isChecked && <Check className="w-3 h-3" aria-hidden="true" />}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          ep.summary
                                            ? setExpandedEpisodeKey(isExpanded ? null : ep.key)
                                            : toggleEpisode(ep)
                                        }
                                        className="text-left min-w-0 flex-1 cursor-pointer"
                                      >
                                        <span className="font-mono text-[11px] text-[var(--gnome-fg-dim)] tabular-nums mr-1.5">
                                          E{String(ep.episodeNumber).padStart(2, '0')}
                                        </span>
                                        <span
                                          className={`text-xs font-medium ${
                                            isChecked
                                              ? 'text-[var(--gnome-fg-dim)] line-through'
                                              : 'text-[var(--gnome-fg)]'
                                          }`}
                                        >
                                          {ep.title}
                                        </span>
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--gnome-fg-muted)] shrink-0">
                                      {ep.rating !== null && (
                                        <span className="font-mono tabular-nums text-[var(--gnome-warning-text)]">
                                          ★ {ep.rating.toFixed(1)}
                                        </span>
                                      )}
                                      {ep.summary && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedEpisodeKey(isExpanded ? null : ep.key)
                                          }
                                          className="p-0.5 rounded hover:bg-[var(--gnome-surface-hover)] cursor-pointer"
                                          aria-label={`Toggle summary for ${ep.title}`}
                                        >
                                          <ChevronDown
                                            className={`w-3.5 h-3.5 transition-transform ${
                                              isExpanded ? 'rotate-180' : ''
                                            }`}
                                            aria-hidden="true"
                                          />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {isExpanded && ep.summary && (
                                    <p className="mt-1.5 ml-6.5 text-xs text-[var(--gnome-fg-muted)] leading-relaxed">
                                      {ep.summary}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <SimilarTitles
              imdbId={entry.imdbId}
              mediaType={entry.mediaType}
              entriesById={entriesById}
              onAddWatchlist={onAddWatchlist}
              onOpenEntry={onOpenEntry}
            />
          </div>

          {/* Modal Footer ActionBar (Destructive Left, Cancel + Suggested Action Right) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[var(--gnome-border)] bg-[var(--gnome-header-bg)] shrink-0">
            <div>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--gnome-destructive-text)] hover:bg-[var(--gnome-surface-hover)] rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Remove
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(entry.imdbId);
                      onClose();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold bg-[var(--gnome-destructive-bg)] hover:bg-[var(--gnome-destructive-hover)] text-white rounded-lg transition-colors cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 text-xs font-medium text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-w-[96px] px-4 py-2 text-xs font-medium text-[var(--gnome-fg)] bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-w-[112px] px-4 py-2 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-lg transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
