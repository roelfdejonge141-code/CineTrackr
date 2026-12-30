import { Film, Tv } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MediaType } from '../types/cinema';

interface PosterImageProps {
  src: string | null;
  title: string;
  yearRange?: string;
  mediaType: MediaType;
  className?: string;
  compact?: boolean;
}

export function PosterImage({
  src,
  title,
  yearRange,
  mediaType,
  className = '',
  compact = false,
}: PosterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col justify-between bg-gradient-to-br from-[#F0F0F2] via-[#E8E8EC] to-[#DEDEE4] dark:from-[#323237] dark:via-[#2A2A2F] dark:to-[#222226] text-[var(--gnome-fg)] overflow-hidden select-none ${
          compact ? 'p-1.5 items-center justify-center' : 'p-4'
        } ${className}`}
        aria-label={`${title} poster placeholder`}
      >
        {!compact && (
          <div className="flex items-center justify-between text-[var(--gnome-fg-muted)]">
            {mediaType === 'series' ? (
              <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Film className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            {yearRange && (
              <span className="font-mono text-[11px] tabular-nums">{yearRange}</span>
            )}
          </div>
        )}
        {compact ? (
          mediaType === 'series' ? (
            <Tv className="w-4 h-4 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
          ) : (
            <Film className="w-4 h-4 text-[var(--gnome-fg-muted)]" aria-hidden="true" />
          )
        ) : (
          <div className="mt-auto">
            <p className="font-display text-sm font-semibold leading-snug line-clamp-3 text-[var(--gnome-fg)]">
              {title}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title} poster`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover bg-[var(--gnome-surface-subtle)] ${className}`}
    />
  );
}
