import { Disc3, Mic2, Music2, Sparkles } from 'lucide-react';
import type { VocalFilter } from '../../types/music';
import { cn } from '../../utils/format';

interface VocalFilterBarProps {
  value: VocalFilter;
  onChange: (next: VocalFilter) => void;
  counts?: {
    all: number;
    vocal: number;
    lyrical: number;
    choral: number;
    instrumental: number;
  };
  compact?: boolean;
}

export function VocalFilterBar({
  value,
  onChange,
  counts,
  compact = false,
}: VocalFilterBarProps) {
  const isVocalGroupActive = value === 'vocal' || value === 'lyrical' || value === 'choral';

  return (
    <div className="flex flex-col gap-2">
      {/* Primary 2-category split + All */}
      <div
        role="group"
        aria-label="Phân loại nhạc Có lời và Không lời"
        className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0E101E] border border-white/10 w-fit"
      >
        <button
          type="button"
          aria-pressed={value === 'all'}
          onClick={() => onChange('all')}
          className={cn(
            'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all',
            value === 'all'
              ? 'bg-[#E8C97E] text-[#0A0B14] shadow-sm'
              : 'text-[#A6AEC4] hover:text-white hover:bg-white/5'
          )}
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tất cả</span>
          {counts && !compact && (
            <span className="font-mono-num text-xs opacity-75">({counts.all})</span>
          )}
        </button>

        <button
          type="button"
          aria-pressed={isVocalGroupActive}
          onClick={() => onChange(isVocalGroupActive ? value : 'vocal')}
          className={cn(
            'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all',
            isVocalGroupActive
              ? 'bg-[#E8C97E] text-[#0A0B14] shadow-sm'
              : 'text-[#A6AEC4] hover:text-white hover:bg-white/5'
          )}
        >
          <Mic2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nhạc có lời</span>
          {counts && !compact && (
            <span className="font-mono-num text-xs opacity-75">({counts.vocal})</span>
          )}
        </button>

        <button
          type="button"
          aria-pressed={value === 'instrumental'}
          onClick={() => onChange('instrumental')}
          className={cn(
            'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all',
            value === 'instrumental'
              ? 'bg-[#E8C97E] text-[#0A0B14] shadow-sm'
              : 'text-[#A6AEC4] hover:text-white hover:bg-white/5'
          )}
        >
          <Music2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nhạc không lời</span>
          {counts && !compact && (
            <span className="font-mono-num text-xs opacity-75">({counts.instrumental})</span>
          )}
        </button>
      </div>

      {/* Sub-filter pills when Có lời is selected */}
      {isVocalGroupActive && (
        <div
          role="group"
          aria-label="Lọc chi tiết nhạc có lời"
          className="inline-flex flex-wrap items-center gap-2 pl-1"
        >
          <span className="text-xs text-[#707894] mr-1">Nhánh có lời:</span>
          <button
            type="button"
            aria-pressed={value === 'vocal'}
            onClick={() => onChange('vocal')}
            className={cn(
              'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
              value === 'vocal'
                ? 'bg-[#E8C97E]/20 text-[#F4DB9A] border-[#E8C97E]/50'
                : 'bg-white/5 text-[#A6AEC4] border-white/10 hover:text-white hover:bg-white/10'
            )}
          >
            Cả hai loại {counts ? `(${counts.vocal})` : ''}
          </button>

          <button
            type="button"
            aria-pressed={value === 'lyrical'}
            onClick={() => onChange('lyrical')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
              value === 'lyrical'
                ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                : 'bg-white/5 text-[#A6AEC4] border-white/10 hover:text-white hover:bg-white/10'
            )}
          >
            <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ca khúc hát lời {counts ? `(${counts.lyrical})` : ''}</span>
          </button>

          <button
            type="button"
            aria-pressed={value === 'choral'}
            onClick={() => onChange('choral')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
              value === 'choral'
                ? 'bg-violet-400/20 text-violet-200 border-violet-400/50'
                : 'bg-white/5 text-[#A6AEC4] border-white/10 hover:text-white hover:bg-white/10'
            )}
          >
            <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hợp xướng / Opera {counts ? `(${counts.choral})` : ''}</span>
          </button>
        </div>
      )}
    </div>
  );
}
