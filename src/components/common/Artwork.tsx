import { useState } from 'react';
import { REGION_ACCENT_COLORS } from '../../engine/moods';
import { cn } from '../../utils/format';

interface ArtworkProps {
  src?: string;
  alt: string;
  region?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Artwork({ src, alt, region, className, size = 'md' }: ArtworkProps) {
  const [failed, setFailed] = useState(false);
  const accent = (region && REGION_ACCENT_COLORS[region]) || '#E8C97E';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn(
          'object-cover shrink-0 bg-[#1A1D33] select-none',
          size === 'sm' && 'w-10 h-10 rounded-lg',
          size === 'md' && 'w-12 h-12 rounded-xl',
          size === 'lg' && 'w-16 h-16 rounded-xl',
          size === 'xl' && 'w-full aspect-square rounded-2xl',
          className
        )}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className={cn(
        'shrink-0 flex items-center justify-center relative overflow-hidden border border-white/10',
        size === 'sm' && 'w-10 h-10 rounded-lg',
        size === 'md' && 'w-12 h-12 rounded-xl',
        size === 'lg' && 'w-16 h-16 rounded-xl',
        size === 'xl' && 'w-full aspect-square rounded-2xl',
        className
      )}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${accent}40, #14172B 70%)`,
      }}
    >
      {/* Celestial 4-point star emblem (SVG) */}
      <svg
        viewBox="0 0 32 32"
        className="w-1/2 h-1/2 opacity-80"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M16 3L18.8 13.2L29 16L18.8 18.8L16 29L13.2 18.8L3 16L13.2 13.2L16 3Z"
          stroke={accent}
          strokeWidth="1.5"
          fill={`${accent}26`}
        />
        <circle cx="16" cy="16" r="2.2" fill={accent} />
      </svg>
    </div>
  );
}
