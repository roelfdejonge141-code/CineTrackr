import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Check,
  Clapperboard,
  Download,
  Film,
  Info,
  LayoutGrid,
  Library,
  List,
  Menu,
  Plus,
  Search,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AboutModal } from './components/AboutModal';
import { BackupModal } from './components/BackupModal';
import { CineTrackrLogo } from './components/CineTrackrLogo';
import { ImdbSearchModal } from './components/ImdbSearchModal';
import { LibraryGrid } from './components/LibraryGrid';
import { LibraryList } from './components/LibraryList';
import { TitleDetailModal } from './components/TitleDetailModal';
import { useCinemaLibrary } from './hooks/useCinemaLibrary';
import type { ImdbSearchResult, LibraryEntry, MediaType, WatchStatus } from './types/cinema';

type LibraryTab = 'all' | WatchStatus;
type SortOption = 'recent' | 'ranking' | 'imdbRank' | 'priority' | 'year' | 'title';
type SortDirection = 'desc' | 'asc';
type ViewMode = 'grid' | 'list';
type ThemeMode = 'light' | 'dark';

interface ToastState {
  id: number;
  message: string;
  undoEntry?: LibraryEntry;
}


const PRIORITY_WEIGHT: Record<LibraryEntry['priority'], number> = {
  high: 3,
  normal: 2,
  low: 1,
};

// The theme is not configurable in the app: it always follows the system (GNOME) setting.
declare global {
  interface Window {
    __systemDark?: boolean;
    __applySystemTheme?: (dark: boolean) => void;
  }
}

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  // Native (Rust) shell reads GNOME's preference and tells the page directly.
  if (typeof window.__systemDark === 'boolean') return window.__systemDark ? 'dark' : 'light';
  if (!window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const {
    entries,
    addOrUpdateFromImdb,
    updateEntry,
    removeEntry,
    restoreEntry,
    replaceEntries,
    clearLibrary,
  } = useCinemaLibrary();

  const [theme, setTheme] = useState<ThemeMode>(getSystemTheme);
  const [activeTab, setActiveTab] = useState<LibraryTab>('watchlist');
  const [mediaFilter, setMediaFilter] = useState<'all' | MediaType>('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [rankingDirection, setRankingDirection] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [searchOpen, setSearchOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedImdbId, setSelectedImdbId] = useState<string | null>(null);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const toastIdRef = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    window.__applySystemTheme = (dark: boolean) => setTheme(dark ? 'dark' : 'light');
    if (typeof window.__systemDark === 'boolean') {
      setTheme(window.__systemDark ? 'dark' : 'light');
      return () => {
        window.__applySystemTheme = undefined;
      };
    }
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setTheme(query.matches ? 'dark' : 'light');
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const showToast = (message: string, undoEntry?: LibraryEntry) => {
    const id = ++toastIdRef.current;
    setToast({ id, message, undoEntry });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, undoEntry ? 5000 : 3200);
  };

  const entriesById = useMemo(() => {
    const map = new Map<string, LibraryEntry>();
    for (const entry of entries) {
      map.set(entry.imdbId, entry);
    }
    return map;
  }, [entries]);

  const selectedEntry = useMemo(
    () => (selectedImdbId ? entriesById.get(selectedImdbId) ?? null : null),
    [selectedImdbId, entriesById],
  );

  const stats = useMemo(() => {
    const watchlist = entries.filter((e) => e.status === 'watchlist');
    const watched = entries.filter((e) => e.status === 'watched');
    const rated = watched.filter((e) => e.userRating !== null);
    const avgRating =
      rated.length > 0
        ? rated.reduce((sum, e) => sum + (e.userRating ?? 0), 0) / rated.length
        : null;

    return {
      watchlistCount: watchlist.length,
      watchedCount: watched.length,
      avgRating,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const needle = searchFilter.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (activeTab !== 'all' && entry.status !== activeTab) return false;
      if (mediaFilter !== 'all' && entry.mediaType !== mediaFilter) return false;
      if (!needle) return true;
      return (
        entry.title.toLowerCase().includes(needle) ||
        entry.cast.toLowerCase().includes(needle) ||
        entry.genres.some((g) => g.toLowerCase().includes(needle)) ||
        entry.review.toLowerCase().includes(needle)
      );
    });

    const compareImdbRank = (a: LibraryEntry, b: LibraryEntry, dir: SortDirection): number => {
      const aHas = a.imdbRank !== null && a.imdbRank > 0;
      const bHas = b.imdbRank !== null && b.imdbRank > 0;
      if (aHas && bHas) {
        return dir === 'desc'
          ? (a.imdbRank as number) - (b.imdbRank as number)
          : (b.imdbRank as number) - (a.imdbRank as number);
      }
      if (aHas !== bHas) return aHas ? -1 : 1;
      return 0;
    };

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'year') return (b.year ?? 0) - (a.year ?? 0);
      if (sortBy === 'priority') return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (sortBy === 'imdbRank') {
        const rankDiff = compareImdbRank(a, b, 'desc');
        if (rankDiff !== 0) return rankDiff;
        const extDiff = (b.externalRating ?? -1) - (a.externalRating ?? -1);
        if (extDiff !== 0) return extDiff;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      if (sortBy === 'ranking') {
        if (activeTab !== 'watchlist') {
          const aRated = a.userRating !== null;
          const bRated = b.userRating !== null;
          if (aRated && bRated) {
            const diff =
              rankingDirection === 'desc'
                ? (b.userRating as number) - (a.userRating as number)
                : (a.userRating as number) - (b.userRating as number);
            if (diff !== 0) return diff;
          } else if (aRated !== bRated) {
            return aRated ? -1 : 1;
          }
        }
        const rankDiff = compareImdbRank(a, b, rankingDirection);
        if (rankDiff !== 0) return rankDiff;
        const extA = a.externalRating ?? -1;
        const extB = b.externalRating ?? -1;
        if (extA !== extB) {
          return rankingDirection === 'desc' ? extB - extA : extA - extB;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return sorted;
  }, [entries, activeTab, mediaFilter, searchFilter, sortBy, rankingDirection]);

  const handleTabChange = (nextTab: LibraryTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'watched' && sortBy === 'priority') {
      setSortBy('recent');
    }
  };

  const handleToggleRankingSort = () => {
    if (sortBy !== 'ranking') {
      setSortBy('ranking');
      setRankingDirection('desc');
    } else {
      setRankingDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    }
  };

  const handleRemoveWithUndo = (imdbId: string) => {
    const target = entriesById.get(imdbId);
    removeEntry(imdbId);
    if (target) {
      showToast(`Removed “${target.title}”`, target);
    }
  };

  const handleAddWatchlist = (item: ImdbSearchResult) => {
    addOrUpdateFromImdb(item, 'watchlist');
    showToast(`Added “${item.title}” to Watchlist`);
  };

  const handleLogWatchedFromImdb = (item: ImdbSearchResult) => {
    addOrUpdateFromImdb(item, 'watched');
    setSearchOpen(false);
    setActiveTab('watched');
    setSelectedImdbId(item.imdbId);
    showToast(`Logged “${item.title}” as Watched`);
  };

  const handleMarkWatchedFromList = (entry: LibraryEntry) => {
    updateEntry(entry.imdbId, {
      status: 'watched',
      watchedAt: entry.watchedAt ?? new Date().toISOString().slice(0, 10),
    });
    setSelectedImdbId(entry.imdbId);
    showToast(`Moved “${entry.title}” to Watched`);
  };

  const handleLoadSampleTitles = async () => {
    setLoadingSamples(true);
    try {
      const res = await fetch('/api/imdb/featured');
      if (!res.ok) throw new Error('Failed to load sample IMDb titles');
      const data = (await res.json()) as { results?: ImdbSearchResult[] };
      const items = data.results ?? [];
      items.forEach((item, index) => {
        if (index < 3) {
          addOrUpdateFromImdb(item, 'watched', {
            userRating: index === 0 ? 9 : index === 1 ? 8 : 10,
            review:
              index === 0
                ? 'Crisp pacing, unforgettable score, and a finale that rewards close attention.'
                : index === 1
                  ? 'Monumental scale and tactile sound design from start to finish.'
                  : 'Razor-sharp writing with eerie corporate atmosphere and brilliant performances.',
            favorite: index === 2,
          });
        } else {
          addOrUpdateFromImdb(item, 'watchlist', {
            priority: index === 3 ? 'high' : 'normal',
          });
        }
      });
      showToast(`Loaded ${items.length} IMDb titles`);
    } catch {
      showToast('Could not load sample IMDb titles right now');
    } finally {
      setLoadingSamples(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--gnome-window-bg)] text-[var(--gnome-fg)]">
      {/* GNOME Adwaita HeaderBar with Start Actions, Centered ViewSwitcher, and End Menu */}
      <header className="sticky top-0 z-30 bg-[var(--gnome-header-bg)]/95 backdrop-blur-md border-b border-[var(--gnome-border)]">
        <div className="max-w-[2400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Start: Brand + Flat Add Button (Adwaita HeaderBar style) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2.5 pr-1.5 py-1 rounded-lg whitespace-nowrap shrink-0"
            >
              <CineTrackrLogo className="w-8 h-8 shrink-0" />
              <span className="hidden sm:inline font-display text-[17px] font-bold tracking-tight text-[var(--gnome-fg)] whitespace-nowrap">
                CineTrackr
              </span>
            </a>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] active:bg-[var(--gnome-surface-active)] transition-colors cursor-pointer"
              aria-label="Add movie or series from IMDb"
              title="Add Title from IMDb"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Center: AdwViewSwitcher (All / Watchlist / Watched) */}
          <nav
            className="inline-flex items-center gap-1"
            role="tablist"
            aria-label="Primary library views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => handleTabChange('all')}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 text-[13px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)] font-medium'
              }`}
            >
              <Library className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All</span>
              <span className="font-mono text-[11px] text-[var(--gnome-fg-dim)] tabular-nums">
                {entries.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'watchlist'}
              onClick={() => handleTabChange('watchlist')}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 text-[13px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'watchlist'
                  ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)] font-medium'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Watchlist</span>
              <span className="font-mono text-[11px] text-[var(--gnome-fg-dim)] tabular-nums">
                {stats.watchlistCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'watched'}
              onClick={() => handleTabChange('watched')}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 text-[13px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'watched'
                  ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)] font-medium'
              }`}
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Watched</span>
              <span className="font-mono text-[11px] text-[var(--gnome-fg-dim)] tabular-nums">
                {stats.watchedCount}
              </span>
            </button>
          </nav>

          {/* End: Flat HeaderBar View Switch, Theme Toggle & Primary Menu */}
          <div className="flex items-center gap-1 shrink-0 relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === 'grid' ? 'list' : 'grid'))}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] active:bg-[var(--gnome-surface-active)] transition-colors cursor-pointer"
              aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
              title={viewMode === 'grid' ? 'List View' : 'Poster Grid View'}
            >
              {viewMode === 'grid' ? (
                <List className="w-4 h-4" aria-hidden="true" />
              ) : (
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${
                menuOpen
                  ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--gnome-fg)]'
                  : 'text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)]'
              }`}
              aria-label="Primary Menu"
              aria-expanded={menuOpen}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* GtkPopover Primary Menu */}
            {menuOpen && (
              <div className="absolute right-0 top-11 w-56 bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-xl shadow-xl py-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
                  Add from IMDb…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode(viewMode === 'grid' ? 'list' : 'grid');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
                >
                  {viewMode === 'grid' ? (
                    <List className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
                  ) : (
                    <LayoutGrid className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
                  )}
                  {viewMode === 'grid' ? 'List View' : 'Poster Grid View'}
                </button>
                <div className="my-1.5 border-t border-[var(--gnome-border)]" />

                <button
                  type="button"
                  onClick={() => {
                    setBackupOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
                  Backup &amp; Restore…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAboutOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
                  About CineTrackr
                </button>
              </div>
            )}
          </div>
        </div>
        {/* Second header row: media filter, search and sort (always visible while scrolling) */}
        <div className="border-t border-[var(--gnome-border)]">
        <div className="max-w-[2400px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-center gap-2.5">
          {/* GNOME Linked Button Group: All / Movies / TV Series */}
          <div
            className="inline-flex items-center rounded-lg border border-[var(--gnome-border-strong)] bg-[var(--gnome-card-bg)] overflow-hidden divide-x divide-[var(--gnome-border)]"
            role="group"
            aria-label="Media format filter"
          >
            <button
              type="button"
              onClick={() => setMediaFilter('all')}
              aria-pressed={mediaFilter === 'all'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mediaFilter === 'all'
                  ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setMediaFilter('movie')}
              aria-pressed={mediaFilter === 'movie'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mediaFilter === 'movie'
                  ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
              }`}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              Movies
            </button>
            <button
              type="button"
              onClick={() => setMediaFilter('series')}
              aria-pressed={mediaFilter === 'series'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mediaFilter === 'series'
                  ? 'bg-[var(--gnome-surface-subtle)] text-[var(--gnome-fg)] font-semibold'
                  : 'text-[var(--gnome-fg-muted)] hover:bg-[var(--gnome-surface-hover)] hover:text-[var(--gnome-fg)]'
              }`}
            >
              <Tv className="w-3.5 h-3.5" aria-hidden="true" />
              TV Series
            </button>
          </div>

          {entries.length > 0 && (
            <>
              {/* Adwaita SearchEntry */}
              <div className="relative w-44 sm:w-52">
                <Search
                  className="w-3.5 h-3.5 text-[var(--gnome-fg-dim)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter titles…"
                  aria-label="Filter library titles"
                  className="w-full bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] rounded-lg pl-8 pr-7 py-1.5 text-xs text-[var(--gnome-fg)] placeholder:text-[var(--gnome-fg-dim)] focus:outline-none focus:border-[var(--gnome-accent-bg)] transition-colors"
                />
                {searchFilter && (
                  <button
                    type="button"
                    onClick={() => setSearchFilter('')}
                    aria-label="Clear filter"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--gnome-fg-dim)] hover:text-[var(--gnome-fg)] hover:bg-[var(--gnome-surface-hover)]"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Sort by Ranking Toggle Button */}
              <button
                type="button"
                onClick={handleToggleRankingSort}
                aria-pressed={sortBy === 'ranking'}
                title={
                  sortBy === 'ranking'
                    ? rankingDirection === 'desc'
                      ? 'Sorted by highest ranking (click to reverse)'
                      : 'Sorted by lowest ranking (click for highest first)'
                    : activeTab === 'watchlist'
                      ? 'Sort by IMDb ranking'
                      : 'Sort by personal rating & IMDb ranking'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortBy === 'ranking'
                    ? 'bg-[var(--gnome-accent-bg)] border-[var(--gnome-accent-bg)] text-white font-semibold'
                    : 'bg-[var(--gnome-card-bg)] border-[var(--gnome-border-strong)] hover:bg-[var(--gnome-surface-hover)] text-[var(--gnome-fg)]'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ranking</span>
                {sortBy === 'ranking' &&
                  (rankingDirection === 'desc' ? (
                    <ArrowDown className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ArrowUp className="w-3 h-3" aria-hidden="true" />
                  ))}
              </button>

              {/* Sort ComboBox */}
              <div className="relative inline-flex items-center">
                <ArrowUpDown
                  className="w-3.5 h-3.5 text-[var(--gnome-fg-muted)] absolute left-2.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  value={sortBy}
                  onChange={(e) => {
                    const next = e.target.value as SortOption;
                    setSortBy(next);
                    if (next === 'ranking') {
                      setRankingDirection('desc');
                    }
                  }}
                  aria-label="Sort titles"
                  className="appearance-none bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] hover:bg-[var(--gnome-surface-hover)] rounded-lg pl-7 pr-6 py-1.5 text-xs font-medium text-[var(--gnome-fg)] focus:outline-none focus:border-[var(--gnome-accent-bg)] cursor-pointer transition-colors"
                >
                  <option value="recent">Recent</option>
                  <option value="ranking">Ranking</option>
                  <option value="imdbRank">IMDb Rank</option>
                  {activeTab !== 'watched' && <option value="priority">Priority</option>}
                  <option value="year">Year</option>
                  <option value="title">A–Z</option>
                </select>
              </div>
            </>
          )}
        </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-[2400px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* View Title + Adwaita Linked Filter Bar & Search Toolbar */}
        <section className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="flex items-baseline gap-3">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--gnome-fg)]">
                {activeTab === 'all'
                  ? 'All Titles'
                  : activeTab === 'watchlist'
                    ? 'Watchlist'
                    : 'Watched'}
              </h1>
              {activeTab !== 'watchlist' && stats.avgRating !== null && (
                <span className="text-xs text-[var(--gnome-fg-muted)] tabular-nums">
                  Average{' '}
                  <span className="font-mono font-semibold text-[var(--gnome-fg)]">
                    {stats.avgRating.toFixed(1)}/10
                  </span>
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Gallery / Boxed List / AdwStatusPage Empty States */}
        <section aria-label="Movie and series collection">
          {entries.length === 0 ? (
            <div className="px-6 py-20 text-center max-w-lg mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-[var(--gnome-surface-subtle)] flex items-center justify-center mx-auto text-[var(--gnome-fg-muted)]">
                <Film className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="font-display text-xl font-bold text-[var(--gnome-fg)] mt-5">
                Your Watchlist Is Empty
              </h2>
              <p className="text-sm text-[var(--gnome-fg-muted)] mt-2 leading-relaxed">
                Add movies and TV series from IMDb to keep track of what to watch next, log watched
                episodes, and write reviews.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add from IMDb
                </button>
                <button
                  type="button"
                  onClick={handleLoadSampleTitles}
                  disabled={loadingSamples}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[var(--gnome-card-bg)] hover:bg-[var(--gnome-surface-hover)] border border-[var(--gnome-border-strong)] text-[var(--gnome-fg)] rounded-xl transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Clapperboard className="w-4 h-4" aria-hidden="true" />
                  {loadingSamples ? 'Loading…' : 'Load 6 IMDb Picks'}
                </button>
              </div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="px-6 py-16 text-center max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[var(--gnome-surface-subtle)] flex items-center justify-center mx-auto text-[var(--gnome-fg-muted)]">
                <Search className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display text-lg font-bold text-[var(--gnome-fg)] mt-4">
                {searchFilter.trim() || mediaFilter !== 'all'
                  ? 'No Matching Titles'
                  : activeTab === 'watchlist'
                    ? 'Nothing in Watchlist'
                    : 'No Watched Titles Yet'}
              </h2>
              <p className="text-sm text-[var(--gnome-fg-muted)] mt-1.5 leading-relaxed">
                {searchFilter.trim() || mediaFilter !== 'all'
                  ? 'Try clearing your filter or switching between Movies and TV Series.'
                  : activeTab === 'watchlist'
                    ? 'Add movies or series from IMDb to queue up what to watch next.'
                    : 'Mark any title as watched to score it and write a review.'}
              </p>
              <div className="flex items-center justify-center gap-3 mt-5">
                {(searchFilter.trim() || mediaFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFilter('');
                      setMediaFilter('all');
                    }}
                    className="px-4 py-2 text-xs font-medium bg-[var(--gnome-card-bg)] border border-[var(--gnome-border-strong)] hover:bg-[var(--gnome-surface-hover)] text-[var(--gnome-fg)] rounded-xl transition-colors cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--gnome-accent-bg)] hover:bg-[var(--gnome-accent-hover)] text-white rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add from IMDb
                </button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <LibraryGrid
              entries={filteredEntries}
              showRank={sortBy === 'ranking' || sortBy === 'imdbRank'}
              showStatus={activeTab === 'all'}
              onSelectEntry={(entry) => setSelectedImdbId(entry.imdbId)}
              onMarkWatched={handleMarkWatchedFromList}
              onRemoveEntry={handleRemoveWithUndo}
            />
          ) : (
            <LibraryList
              entries={filteredEntries}
              showRank={sortBy === 'ranking' || sortBy === 'imdbRank'}
              onSelectEntry={(entry) => setSelectedImdbId(entry.imdbId)}
              onMarkWatched={handleMarkWatchedFromList}
              onRemoveEntry={handleRemoveWithUndo}
            />
          )}
        </section>
      </main>

      {/* Modals */}
      <ImdbSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        entriesById={entriesById}
        onAddWatchlist={handleAddWatchlist}
        onLogWatched={handleLogWatchedFromImdb}
        onOpenEntry={(entry) => {
          if (activeTab !== 'all') {
            setActiveTab(entry.status);
          }
          setSelectedImdbId(entry.imdbId);
        }}
      />

      <TitleDetailModal
        entry={selectedEntry}
        onClose={() => setSelectedImdbId(null)}
        onSave={(imdbId, patch) => {
          updateEntry(imdbId, patch);
          if (patch.status && activeTab !== 'all' && patch.status !== activeTab) {
            setActiveTab(patch.status);
          }
          showToast('Saved changes');
        }}
        onDelete={handleRemoveWithUndo}
        entriesById={entriesById}
        onAddWatchlist={handleAddWatchlist}
        onOpenEntry={(target) => setSelectedImdbId(target.imdbId)}
      />

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />

      <BackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        entries={entries}
        onImportEntries={(imported) => {
          replaceEntries(imported);
          showToast(`Restored ${imported.length} titles`);
        }}
        onClearAll={() => {
          clearLibrary();
          showToast('Cleared library');
        }}
      />

      {/* GNOME AdwToastOverlay: Bottom-centered toast with Undo support for deletions */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 bg-[var(--gnome-toast-bg)] text-[var(--gnome-toast-fg)] rounded-full shadow-lg text-xs font-medium border border-white/[0.1] whitespace-nowrap"
        >
          <span>{toast.message}</span>
          {toast.undoEntry && (
            <button
              type="button"
              onClick={() => {
                if (toast.undoEntry) {
                  restoreEntry(toast.undoEntry);
                  setToast(null);
                }
              }}
              className="font-semibold text-[#78AEED] hover:text-[#99C1F1] px-1.5 py-0.5 rounded transition-colors cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-0.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
