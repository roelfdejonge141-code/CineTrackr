import { BookmarkPlus, Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ImdbSearchResult, LibraryEntry, MediaType } from '../types/cinema';
import { PosterImage } from './PosterImage';

interface SimilarTitlesProps {
  imdbId: string;
  mediaType: MediaType;
  entriesById: Map<string, LibraryEntry>;
  onAddWatchlist: (item: ImdbSearchResult) => void;
  onOpenEntry: (entry: LibraryEntry) => void;
}

export function SimilarTitles({
  imdbId,
  mediaType,
  entriesById,
  onAddWatchlist,
  onOpenEntry,
}: SimilarTitlesProps) {
  const [items, setItems] = useState<ImdbSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 45000);
    setItems([]);
    setFailed(false);
    setLoading(true);
    // Small delay: avoids hitting Wikidata together with the details lookup and
    // skips the request entirely if the window is closed right away.
    const startTimer = window.setTimeout(() => {
      fetch(`/api/imdb/similar/${encodeURIComponent(imdbId)}?type=${mediaType}`, {
        signal: controller.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data: { results?: ImdbSearchResult[] } | null) => {
          if (!cancelled) setItems(data?.results ?? []);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        })
        .finally(() => {
          window.clearTimeout(timer);
          if (!cancelled) setLoading(false);
        });
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [imdbId, mediaType]);

  return (
    <section
      className="mt-6 pt-5 border-t border-[var(--gnome-border)]"
      aria-label="More like this"
    >
      <div className="flex items-center gap-2 mb-3">
        <h3 className="text-sm font-semibold text-[var(--gnome-fg)]">More like this</h3>
        {loading && (
          <Loader2
            className="w-3.5 h-3.5 animate-spin text-[var(--gnome-fg-muted)]"
            aria-hidden="true"
          />
        )}
      </div>

      {!loading && items.length === 0 && (
        <p className="text-xs text-[var(--gnome-fg-muted)]">
          {failed
            ? 'Suggestions are temporarily unavailable (the data source is busy). Try again in a minute.'
            : 'No similar titles found for this one.'}
        </p>
      )}

      {items.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {items.map((item) => {
            const inLibrary = entriesById.get(item.imdbId);
            return (
              <div key={item.imdbId} className="w-28 shrink-0">
                <button
                  type="button"
                  onClick={() => (inLibrary ? onOpenEntry(inLibrary) : undefined)}
                  disabled={!inLibrary}
                  className="block w-full aspect-[2/3] rounded-lg overflow-hidden border border-[var(--gnome-border)] disabled:cursor-default cursor-pointer"
                  aria-label={item.title}
                >
                  <PosterImage
                    src={item.posterUrl}
                    title={item.title}
                    yearRange={item.yearRange}
                    mediaType={item.mediaType}
                    className="w-full h-full"
                  />
                </button>
                <p
                  className="mt-1.5 text-xs font-medium text-[var(--gnome-fg)] leading-snug line-clamp-2"
                  title={item.title}
                >
                  {item.title}
                </p>
                <p className="text-[11px] font-mono text-[var(--gnome-fg-dim)] tabular-nums">
                  {item.yearRange || item.year || ''}
                </p>
                {inLibrary ? (
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--gnome-fg-muted)]">
                    <Check className="w-3 h-3" aria-hidden="true" />
                    In library
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddWatchlist(item)}
                    className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-md transition-colors cursor-pointer"
                  >
                    <BookmarkPlus className="w-3 h-3" aria-hidden="true" />
                    Watchlist
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
