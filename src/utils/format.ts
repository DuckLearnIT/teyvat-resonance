import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { GameId, TrackContext, VocalType } from '../types/music';

export const GAME_META: Record<
  GameId,
  { id: GameId; label: string; shortLabel: string; cassetteBrand: string; accentHex: string }
> = {
  genshin: {
    id: 'genshin',
    label: 'Genshin Impact',
    shortLabel: 'Genshin',
    cassetteBrand: 'HOYO-MiX • GENSHIN IMPACT VHS',
    accentHex: '#56B4F5',
  },
  hsr: {
    id: 'hsr',
    label: 'Honkai: Star Rail',
    shortLabel: 'Star Rail',
    cassetteBrand: 'HOYO-MiX • ASTRAL EXPRESS VHS',
    accentHex: '#E8B858',
  },
  hi3: {
    id: 'hi3',
    label: 'Honkai Impact 3rd',
    shortLabel: 'Honkai 3rd',
    cassetteBrand: 'HOYO-MiX • HYPERION HI3 VHS',
    accentHex: '#F26B9E',
  },
  minecraft: {
    id: 'minecraft',
    label: 'Minecraft',
    shortLabel: 'Minecraft',
    cassetteBrand: 'C418 / MOJANG • MINECRAFT VHS',
    accentHex: '#6BD867',
  },
};

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const VOCAL_TYPE_META: Record<
  VocalType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  lyrical: {
    label: 'Ca khúc hát lời',
    shortLabel: 'Ca khúc',
    badgeClass: 'bg-amber-400/15 text-amber-200 border-amber-400/30',
  },
  choral: {
    label: 'Hợp xướng / Opera',
    shortLabel: 'Hợp xướng',
    badgeClass: 'bg-violet-400/15 text-violet-200 border-violet-400/30',
  },
  instrumental: {
    label: 'Nhạc không lời',
    shortLabel: 'Không lời',
    badgeClass: 'bg-sky-400/12 text-sky-200/90 border-sky-400/25',
  },
};

export const CONTEXT_LABELS_VI: Record<TrackContext, string> = {
  overworld: 'Thế giới mở',
  town: 'Thành phố / Cảng',
  combat: 'Chiến đấu',
  boss: 'Boss / Tuần chiến',
  domain: 'Bí cảnh',
  story: 'Cốt truyện',
  character: 'Nhân vật',
  special: 'Đặc biệt / Trailer',
};
