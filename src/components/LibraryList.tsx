import { Check, Heart, Star, Trash2 } from 'lucide-react';
import type { LibraryEntry } from '../types/cinema';
import { PosterImage } from './PosterImage';

interface LibraryListProps {
  entries: LibraryEntry[];
  showRank?: boolean;
  onSelectEntry: (entry: LibraryEntry) => void;
  onMarkWatched: (entry: LibraryEntry) => void;
  onRemoveEntry: (imdbId: string) => void;
}

const PRIORITY_LABEL: Record<LibraryEntry['priority'], string> = {
  high: 'High priority',
  normal: 'Standard',
  low: 'Low priority',
};

export function LibraryList({
  entries,
  showRank = false,
  onSelectEntry,
  onMarkWatched,
  onRemoveEntry,
}: LibraryListProps) {
  return (
    <div className="bg-[var(--gnome-card-bg)] border border-[var(--gnome-border)] rounded-xl overflow-hidden divide-y divide-[var(--gnome-border)] shadow-xs">
      {entries.map((entry) => {
        const watchedEpCount = entry.watchedEpisodeKeys?.length ?? 0;
        const totalEpCount = entry.totalEpisodes ?? null;
        const totalSeasons = entry.totalSeasons ?? null;

        return (
          <div
            key={entry.imdbId}
            className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-4 sm:px-5 py-3 hover:bg-[var(--gnome-surface-hover)] transition-colors"
          >
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onSelectEntry(entry)}
                className="shrink-0 rounded-lg overflow-hidden border border-[var(--gnome-border)] cursor-pointer"
                aria-label={`Open ${entry.title}`}
              >
                <PosterImage
                  src={entry.posterUrl}
                  title={entry.title}
                  yearRange={entry.yearRange}
                  mediaType={entry.mediaType}
                  className="w-11 h-16"
                  compact
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="text-sm sm:text-[15px] font-semibold text-[var(--gnome-fg)] hover:underline truncate text-left cursor-pointer"
                  >
                    {entry.title}
                  </button>
                  {entry.favorite && (
                    <Heart
                      className="w-3.5 h-3.5 fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D] shrink-0"
                      aria-label="Favorite"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--gnome-fg-muted)] mt-0.5">
                  {entry.yearRange && (
                    <>
                      <span className="font-mono tabular-nums">{entry.yearRange}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{entry.formatLabel}</span>
                  {entry.mediaType === 'series' && totalSeasons !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {totalSeasons}S
                        {totalEpCount !== null
                          ? watchedEpCount > 0
                            ? ` · ${watchedEpCount}/${totalEpCount} ep`
                            : ` · ${totalEpCount} ep`
                          : ''}
                      </span>
                    </>
                  )}
                  {entry.runtimeMinutes && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{entry.runtimeMinutes}m</span>
                    </>
                  )}
                  {entry.genres.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{entry.genres.slice(0, 2).join(', ')}</span>
                    </>
                  )}
                  {showRank && entry.imdbRank !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className="font-mono tabular-nums font-medium text-[var(--gnome-accent-text)]"
                        title="IMDb Rank"
                      >
                        IMDb #{entry.imdbRank}
                      </span>
                    </>
                  )}
                </div>

                {entry.review && (
                  <p className="text-xs text-[var(--gnome-fg-muted)] mt-1 line-clamp-1">
                    &ldquo;{entry.review}&rdquo;
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
              {entry.status === 'watched' ? (
                <div className="flex items-center gap-3.5">
                  {entry.watchedAt && (
                    <span className="text-xs text-[var(--gnome-fg-dim)] font-mono tabular-nums hidden sm:inline">
                      {entry.watchedAt}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 min-w-[72px] justify-end font-mono text-sm tabular-nums">
                    {entry.userRating !== null ? (
                      <>
                        <Star
                          className="w-3.5 h-3.5 fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D]"
                          aria-hidden="true"
                        />
                        <span className="text-[var(--gnome-fg)] font-medium">
                          {entry.userRating}/10
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-[var(--gnome-fg-dim)]">Unrated</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="min-w-[88px] px-3 py-1.5 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {entry.review ? 'Edit' : 'Review'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3.5">
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      entry.priority === 'high'
                        ? 'text-[var(--gnome-warning-text)]'
                        : entry.priority === 'low'
                          ? 'text-[var(--gnome-fg-dim)]'
                          : 'text-[var(--gnome-fg-muted)]'
                    }`}
                  >
                    {PRIORITY_LABEL[entry.priority]}
                  </span>
                  <button
                    type="button"
                    onClick={() => onMarkWatched(entry)}
                    className="inline-flex items-center justify-center gap-1.5 min-w-[116px] px-3 py-1.5 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Mark Watched
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onRemoveEntry(entry.imdbId)}
                className="p-2 text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-destructive-text)] hover:bg-[var(--gnome-surface-hover)] rounded-lg transition-colors cursor-pointer"
                aria-label={`Remove ${entry.title}`}
                title="Remove"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
