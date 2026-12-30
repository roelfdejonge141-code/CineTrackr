import { BookmarkPlus, Check, Eye, Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ImdbSearchResult, LibraryEntry, MediaType } from '../types/cinema';
import { PosterImage } from './PosterImage';

interface ImdbSearchModalProps {
  open: boolean;
  onClose: () => void;
  entriesById: Map<string, LibraryEntry>;
  onAddWatchlist: (item: ImdbSearchResult) => void;
  onLogWatched: (item: ImdbSearchResult) => void;
  onOpenEntry: (entry: LibraryEntry) => void;
}

export function ImdbSearchModal({
  open,
  onClose,
  entriesById,
  onAddWatchlist,
  onLogWatched,
  onOpenEntry,
}: ImdbSearchModalProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaType>('all');
  const [results, setResults] = useState<ImdbSearchResult[]>([]);
  const [featured, setFeatured] = useState<ImdbSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingFeatured, setLoadingFeatured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || featured.length > 0) return;
    let cancelled = false;
    setLoadingFeatured(true);
    fetch('/api/imdb/featured')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load'))))
      .then((data: { results?: ImdbSearchResult[] }) => {
        if (!cancelled) {
          setFeatured(data.results ?? []);
        }
      })
      .catch(() => {
        // Silent fallback if featured fails
      })
      .finally(() => {
        if (!cancelled) setLoadingFeatured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, featured.length]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          type: typeFilter,
        });
        const res = await fetch(`/api/imdb/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error || 'Unable to search IMDb.');
        }
        const data = (await res.json()) as { results?: ImdbSearchResult[] };
        setResults(data.results ?? []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Failed to fetch IMDb results.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, typeFilter, open]);

  if (!open) return null;

  const isSearching = query.trim().length > 0;
  const visibleFeatured =
    typeFilter === 'all'
      ? featured
      : featured.filter((item) => item.mediaType === typeFilter);
  const displayedItems = isSearching ? results : visibleFeatured;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4 sm:p-6 pt-10 sm:pt-16 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="imdb-search-modal-title"
    >
      <div className="w-full max-w-3xl bg-[var(--gnome-window-bg)] border border-[var(--gnome-border-strong)] rounded-2xl shadow-2xl overflow-hidden">
        {/* AdwDialog HeaderBar */}
        <div className="relative flex items-center justify-center px-5 h-12 border-b border-[var(--gnome-border)] bg-[var(--gnome-header-bg)]">
          <h2
            id="imdb-search-modal-title"
            className="font-display text-sm font-bold text-[var(--gnome-fg)]"
          >
            Add from IMDb
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 w-7 h-7 rounded-full flex items-center justify-center bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] transition-colors cursor-pointer"
            aria-label="Close IMDb search"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Search Input & Linked Format Filter */}
        <div className="px-5 py-3.5 border-b border-[var(--gnome-border)] space-y-3 bg-[var(--gnome-header-bg)]">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--gnome-fg-dim)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title or IMDb ID (e.g. For All Mankind, Dune, tt1375666)…"
              className="w-full bg-[var(--gnome-window-bg)] border border-[var(--gnome-border-strong)] rounded-xl pl-10 pr-9 py-2 text-sm text-[var(--gnome-fg)] placeholder:text-[var(--gnome-fg-dim)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--gnome-fg-dim)] hover:text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-4">
            <div
              className="inline-flex items-center rounded-lg border border-[var(--gnome-border-strong)] bg-[var(--gnome-card-bg)] overflow-hidden divide-x divide-[var(--gnome-border)]"
              role="group"
              aria-label="Filter IMDb results by format"
            >
              {(['all', 'movie', 'series'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTypeFilter(option)}
                  aria-pressed={typeFilter === option}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === option
                      ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                      : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
                  }`}
                >
                  {option === 'all' ? 'All Formats' : option === 'movie' ? 'Movies' : 'TV Series'}
                </button>
              ))}
            </div>

            <span className="text-xs text-[var(--gnome-fg-muted)] tabular-nums">
              {isSearching
                ? loading
                  ? 'Searching IMDb…'
                  : `${displayedItems.length} result${displayedItems.length === 1 ? '' : 's'}`
                : 'Popular on IMDb'}
            </span>
          </div>
        </div>

        {/* Results Boxed List */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[var(--gnome-border)] bg-[var(--gnome-card-bg)]">
          {(loading || (loadingFeatured && !isSearching)) && (
            <div className="p-5 space-y-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="flex items-center gap-4 animate-pulse">
                  <div className="w-12 h-[72px] rounded-lg bg-[var(--gnome-surface-subtle)] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-48 bg-[var(--gnome-surface-subtle)] rounded" />
                    <div className="h-3 w-36 bg-[var(--gnome-surface-subtle)] rounded opacity-70" />
                    <div className="h-3 w-64 bg-[var(--gnome-surface-subtle)] rounded opacity-50" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="p-8 text-center">
              <p className="text-sm text-[var(--gnome-destructive-text)]">{error}</p>
              <button
                type="button"
                onClick={() => setQuery((q) => q.trim())}
                className="mt-3 px-4 py-2 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-lg transition-colors cursor-pointer"
              >
                Retry Search
              </button>
            </div>
          )}

          {!loading && !error && isSearching && displayedItems.length === 0 && (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-[var(--gnome-fg)]">
                No IMDb titles matched &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="text-xs text-[var(--gnome-fg-muted)] mt-1">
                Check spelling or switch format filter to All Formats.
              </p>
            </div>
          )}

          {!loading &&
            !error &&
            displayedItems.map((item) => {
              const existing = entriesById.get(item.imdbId);
              return (
                <div
                  key={item.imdbId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-3.5 hover:bg-[var(--gnome-surface-hover)] transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <PosterImage
                      src={item.posterUrl}
                      title={item.title}
                      yearRange={item.yearRange}
                      mediaType={item.mediaType}
                      className="w-12 h-[72px] rounded-lg border border-[var(--gnome-border)] shrink-0"
                      compact
                    />
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-[var(--gnome-fg)] truncate">
                        {item.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--gnome-fg-muted)] mt-0.5">
                        {item.yearRange && (
                          <>
                            <span className="font-mono tabular-nums">{item.yearRange}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{item.formatLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[var(--gnome-fg-dim)]">
                          {item.imdbId}
                        </span>
                      </div>
                      {item.cast && (
                        <p className="text-xs text-[var(--gnome-fg-muted)] mt-1.5 line-clamp-1">
                          {item.cast}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {existing ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gnome-fg)] mr-1 whitespace-nowrap">
                          <Check
                            className="w-3.5 h-3.5 text-[var(--gnome-success-text)]"
                            aria-hidden="true"
                          />
                          {existing.status === 'watched'
                            ? existing.userRating
                              ? `Watched · ${existing.userRating}/10`
                              : 'Watched'
                            : 'In Watchlist'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenEntry(existing);
                            onClose();
                          }}
                          className="min-w-[100px] px-3.5 py-2 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Edit Entry
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onAddWatchlist(item)}
                          className="inline-flex items-center justify-center gap-1.5 min-w-[104px] px-3.5 py-2 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          Watchlist
                        </button>
                        <button
                          type="button"
                          onClick={() => onLogWatched(item)}
                          className="inline-flex items-center justify-center gap-1.5 min-w-[104px] px-3.5 py-2 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Watched
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
        </div>

        {/* Dialog Footer */}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-[var(--gnome-border)] bg-[var(--gnome-header-bg)] text-xs text-[var(--gnome-fg-muted)]">
          <span>Live catalog data from IMDb</span>
          <span className="flex items-center gap-1.5">
            {loading && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
            Esc to close
          </span>
        </div>
      </div>
    </div>
  );
}
