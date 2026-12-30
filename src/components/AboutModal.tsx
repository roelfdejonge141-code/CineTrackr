import { X } from 'lucide-react';
import { useEffect } from 'react';
import { CineTrackrLogo } from './CineTrackrLogo';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
    >
      <div className="w-full max-w-sm bg-[var(--gnome-window-bg)] border border-[var(--gnome-border-strong)] rounded-2xl shadow-2xl overflow-hidden">
        <div className="relative flex items-center justify-center px-5 h-12 border-b border-[var(--gnome-border)] bg-[var(--gnome-header-bg)]">
          <h2 id="about-modal-title" className="font-display text-sm font-bold text-[var(--gnome-fg)]">
            About
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 w-7 h-7 rounded-full flex items-center justify-center bg-[var(--gnome-surface-subtle)] hover:bg-[var(--gnome-surface-active)] text-[var(--gnome-fg-muted)] hover:text-[var(--gnome-fg)] transition-colors cursor-pointer"
            aria-label="Close about dialog"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-3">
          <CineTrackrLogo className="w-20 h-20" />
          <div>
            <p className="font-display text-xl font-bold text-[var(--gnome-fg)]">CineTrackr</p>
            <p className="text-xs text-[var(--gnome-fg-muted)] mt-1 tabular-nums">
              Version {__APP_VERSION__}
            </p>
          </div>
          <p className="text-xs text-[var(--gnome-fg-muted)] leading-relaxed">
            Keep track of the movies and TV series you want to watch and the ones you have
            watched, with ratings, reviews and episode tracking.
          </p>
          <div className="w-full bg-[var(--gnome-card-bg)] border border-[var(--gnome-border)] rounded-xl divide-y divide-[var(--gnome-border)] text-left text-xs">
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-[var(--gnome-fg-muted)]">License</span>
              <span className="text-[var(--gnome-fg)]">Apache-2.0</span>
            </div>
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-[var(--gnome-fg-muted)]">App ID</span>
              <span className="text-[var(--gnome-fg)]">com.cinetrackr.App</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
