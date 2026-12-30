import { ChevronRight, Download, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LibraryEntry } from '../types/cinema';

interface BackupModalProps {
  open: boolean;
  onClose: () => void;
  entries: LibraryEntry[];
  onImportEntries: (entries: LibraryEntry[]) => void;
  onClearAll: () => void;
}

export function BackupModal({
  open,
  onClose,
  entries,
  onImportEntries,
  onClearAll,
}: BackupModalProps) {
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setImportError(null);
    setConfirmClear(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleExport = () => {
    const payload = JSON.stringify(entries, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cinetrackr-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        throw new Error('Backup file must contain a JSON array of titles.');
      }
      const valid = parsed.filter(
        (item): item is LibraryEntry =>
          Boolean(item) &&
          typeof item.imdbId === 'string' &&
          typeof item.title === 'string' &&
          (item.status === 'watchlist' || item.status === 'watched'),
      );
      if (valid.length === 0 && parsed.length > 0) {
        throw new Error('No valid CineTrackr entries found in that file.');
      }
      onImportEntries(valid);
      onClose();
    } catch (err) {
      setImportError((err as Error).message || 'Unable to parse backup JSON file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-md bg-[var(--gnome-window-bg)] border border-[var(--gnome-border-strong)] rounded-2xl shadow-2xl overflow-hidden">
        {/* AdwDialog HeaderBar (centered title, subtle circular close button) */}
        <div className="relative flex items-center justify-center px-5 h-12 border-b border-[var(--gnome-border)] bg-[var(--gnome-header-bg)]">
          <h2
            id="backup-modal-title"
            className="font-display text-sm font-bold text-[var(--gnome-fg)]"
          >
            Library Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 w-7 h-7 rounded-full flex items-center justify-center bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] transition-colors cursor-pointer"
            aria-label="Close backup dialog"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <p className="text-xs text-[var(--gnome-fg-muted)] leading-relaxed">
            Your watchlist, watched history, ratings, and reviews are stored locally on this
            device. Export a JSON copy anytime or restore from a previous backup.
          </p>

          {/* GNOME Boxed List (AdwPreferencesGroup + ActionRows) */}
          <div className="bg-[var(--gnome-card-bg)] border border-[var(--gnome-border)] rounded-xl overflow-hidden divide-y divide-[var(--gnome-border)]">
            <button
              type="button"
              onClick={handleExport}
              disabled={entries.length === 0}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--gnome-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Download className="w-4 h-4 text-[var(--gnome-fg-muted)] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--gnome-fg)]">Export Library JSON</p>
                  <p className="text-xs text-[var(--gnome-fg-muted)] font-mono tabular-nums">
                    {entries.length} title{entries.length === 1 ? '' : 's'} ready to save
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--gnome-fg-dim)] shrink-0" aria-hidden="true" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Upload className="w-4 h-4 text-[var(--gnome-fg-muted)] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--gnome-fg)]">Import Library JSON</p>
                  <p className="text-xs text-[var(--gnome-fg-muted)]">
                    Restore titles from a saved file
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--gnome-fg-dim)] shrink-0" aria-hidden="true" />
            </button>
          </div>

          {importError && (
            <p className="text-xs text-[var(--gnome-destructive-text)]">{importError}</p>
          )}

          {entries.length > 0 && (
            <div className="bg-[var(--gnome-card-bg)] border border-[var(--gnome-border)] rounded-xl overflow-hidden">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-[var(--gnome-destructive-text)] hover:bg-[var(--gnome-surface-hover)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Clear Entire Library
                  </span>
                </button>
              ) : (
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[var(--gnome-destructive-text)]">
                    Delete all {entries.length} titles?
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-3 py-1.5 text-xs font-medium bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg)] rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAll();
                        onClose();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-[var(--gnome-destructive-bg)] hover:bg-[var(--gnome-destructive-hover)] text-white rounded-lg transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
