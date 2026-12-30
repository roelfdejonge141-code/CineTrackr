import { Bookmark, Check, Heart, Star, Trash2 } from 'lucide-react';
import type { LibraryEntry } from '../types/cinema';
import { PosterImage } from './PosterImage';

interface LibraryGridProps {
  entries: LibraryEntry[];
  showRank?: boolean;
  showStatus?: boolean;
  onSelectEntry: (entry: LibraryEntry) => void;
  onMarkWatched: (entry: LibraryEntry) => void;
  onRemoveEntry: (imdbId: string) => void;
}

export function LibraryGrid({
  entries,
  showRank = false,
  showStatus = false,
  onSelectEntry,
  onMarkWatched,
  onRemoveEntry,
}: LibraryGridProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-8">
      {entries.map((entry) => {
        const watchedEpCount = entry.watchedEpisodeKeys?.length ?? 0;
        const totalEpCount = entry.totalEpisodes ?? null;
        const totalSeasons = entry.totalSeasons ?? null;

        return (
          <article key={entry.imdbId} className="group flex flex-col">
            {/* Adwaita Poster Tile */}
            <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[var(--gnome-surface-subtle)] shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.4)] ring-1 ring-black/[0.08] dark:ring-white/[0.08]">
              <button
                type="button"
                onClick={() => onSelectEntry(entry)}
                className="w-full h-full block text-left cursor-pointer"
                aria-label={`Open details for ${entry.title}`}
              >
                <PosterImage
                  src={entry.posterUrl}
                  title={entry.title}
                  yearRange={entry.yearRange}
                  mediaType={entry.mediaType}
                  className="w-full h-full transition-transform duration-200 group-hover:scale-[1.02]"
                />
              </button>

              {/* Hover Action Controls */}
              <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-between gap-1.5 pointer-events-none group-hover:pointer-events-auto focus-within:pointer-events-auto">
                {entry.status === 'watchlist' ? (
                  <button
                    type="button"
                    onClick={() => onMarkWatched(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-lg shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Watched
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="px-2.5 py-1.5 text-xs font-medium bg-white text-[#241F31] hover:bg-[#F3F4F6] rounded-lg shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {entry.review ? 'Edit Review' : 'Rate & Review'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onRemoveEntry(entry.imdbId)}
                  className="p-1.5 bg-black/65 hover:bg-[var(--gnome-destructive-bg)] text-white rounded-lg transition-colors cursor-pointer"
                  aria-label={`Remove ${entry.title}`}
                  title="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Minimal Unboxed Caption Below Poster */}
            <div className="mt-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectEntry(entry)}
                  className="text-left min-w-0 flex-1 rounded cursor-pointer"
                >
                  <h3 className="text-[15px] font-semibold text-[var(--gnome-fg)] leading-snug line-clamp-1 group-hover:underline">
                    {entry.title}
                  </h3>
                </button>
                {entry.favorite && (
                  <Heart
                    className="w-3.5 h-3.5 fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D] shrink-0"
                    aria-label="Favorite"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--gnome-fg-muted)] mt-0.5">
                {showStatus && (
                  <>
                    {entry.status === 'watched' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--gnome-success-text)]">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Watched
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--gnome-fg-muted)]">
                        <Bookmark className="w-3 h-3" aria-hidden="true" />
                        Watchlist
                      </span>
                    )}
                    {(entry.yearRange ||
                      (entry.mediaType === 'series' && totalEpCount !== null) ||
                      (entry.status === 'watched' && entry.userRating !== null) ||
                      (entry.status === 'watchlist' && entry.priority === 'high') ||
                      (showRank && entry.imdbRank !== null)) && (
                      <span aria-hidden="true">·</span>
                    )}
                  </>
                )}
                {entry.yearRange && (
                  <span className="font-mono tabular-nums">{entry.yearRange}</span>
                )}
                {entry.mediaType === 'series' && totalEpCount !== null && (
                  <>
                    {entry.yearRange && <span aria-hidden="true">·</span>}
                    <span className="font-mono tabular-nums">
                      {watchedEpCount > 0
                        ? `${watchedEpCount}/${totalEpCount} ep`
                        : totalSeasons !== null
                          ? `${totalSeasons}S · ${totalEpCount}E`
                          : `${totalEpCount} ep`}
                    </span>
                  </>
                )}
                {entry.status === 'watched' && entry.userRating !== null && (
                  <>
                    {(entry.yearRange || (entry.mediaType === 'series' && totalEpCount !== null)) && (
                      <span aria-hidden="true">·</span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--gnome-warning-text)] font-medium">
                      <Star
                        className="w-3 h-3 fill-[#E5A50A] dark:fill-[#F6D32D] text-[#E5A50A] dark:text-[#F6D32D]"
                        aria-hidden="true"
                      />
                      {entry.userRating}/10
                    </span>
                  </>
                )}
                {entry.status === 'watchlist' && entry.priority === 'high' && (
                  <>
                    {(entry.yearRange || (entry.mediaType === 'series' && totalEpCount !== null)) && (
                      <span aria-hidden="true">·</span>
                    )}
                    <span className="text-[var(--gnome-warning-text)] font-medium">
                      High priority
                    </span>
                  </>
                )}
                {showRank && entry.imdbRank !== null && (
                  <>
                    {(entry.yearRange ||
                      (entry.mediaType === 'series' && totalEpCount !== null) ||
                      (entry.status === 'watched' && entry.userRating !== null) ||
                      (entry.status === 'watchlist' && entry.priority === 'high')) && (
                      <span aria-hidden="true">·</span>
                    )}
                    <span
                      className="font-mono tabular-nums font-medium text-[var(--gnome-accent-text)]"
                      title="IMDb Rank"
                    >
                      #{entry.imdbRank}
                    </span>
                  </>
                )}
              </div>

              {entry.status === 'watched' && entry.review && (
                <p className="text-xs text-[var(--gnome-fg-muted)] mt-1 line-clamp-1">
                  &ldquo;{entry.review}&rdquo;
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
