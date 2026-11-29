import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Play } from 'lucide-react';
import { MOOD_MAP, REGION_ACCENT_COLORS } from '../../engine/moods';
import { scoreTrack } from '../../engine/recommender';
import { useAppStore } from '../../store/useAppStore';
import type { Album, GeneratedPlaylist, ShelfMode, Track } from '../../types/music';
import { cn, formatDuration, VOCAL_TYPE_META } from '../../utils/format';

interface ShelfTapeItem {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  color: string;
  stripeColor: string;
  vocalBadge: string;
  durationLabel: string;
  isCurrent: boolean;
  onInsert: () => void;
  dragPayload: { kind: 'track'; id: string } | { kind: 'mix'; id: string } | { kind: 'album'; id: string };
}

const TAPE_JACKET_PALETTES = [
  { bg: '#2B5B9E', stripe: '#F5B841' },
  { bg: '#C74641', stripe: '#F4E8C1' },
  { bg: '#2D8A70', stripe: '#9CEAC8' },
  { bg: '#7348A8', stripe: '#E4C2FF' },
  { bg: '#C98524', stripe: '#FFF1C9' },
  { bg: '#30475E', stripe: '#56B4F5' },
  { bg: '#3B6E4C', stripe: '#D8F3A4' },
];

function hashIndex(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

const SHELF_MODES: Array<{ id: ShelfMode; label: string }> = [
  { id: 'queue', label: 'Hàng đợi' },
  { id: 'mixes', label: '5 Mix' },
  { id: 'vocal', label: 'Có lời' },
  { id: 'instrumental', label: 'Không lời' },
  { id: 'albums', label: 'Album' },
];

export function VhsTapeShelf() {
  const shelfMode = useAppStore((s) => s.shelfMode);
  const setShelfMode = useAppStore((s) => s.setShelfMode);
  const tracks = useAppStore((s) => s.tracks);
  const albums = useAppStore((s) => s.albums);
  const queue = useAppStore((s) => s.queue);
  const autoMixes = useAppStore((s) => s.autoMixes);
  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const activeMood = useAppStore((s) => s.settings.activeMood);
  const discoveryDial = useAppStore((s) => s.settings.discoveryDial);
  const tasteProfile = useAppStore((s) => s.tasteProfile);

  const insertTapeAndPlayTrack = useAppStore((s) => s.insertTapeAndPlayTrack);
  const insertTapeAndPlayList = useAppStore((s) => s.insertTapeAndPlayList);
  const generateAndPlayMood = useAppStore((s) => s.generateAndPlayMood);

  const [page, setPage] = useState(0);
  const [hoveredTape, setHoveredTape] = useState<ShelfTapeItem | null>(null);

  const items: ShelfTapeItem[] = useMemo(() => {
    const mapTrackToTape = (t: Track, idx: number, onPlay: () => void): ShelfTapeItem => {
      const pal = TAPE_JACKET_PALETTES[hashIndex(t.albumId) % TAPE_JACKET_PALETTES.length];
      const regColor = REGION_ACCENT_COLORS[t.region] ?? pal.stripe;
      return {
        id: `${t.id}-${idx}`,
        title: t.title,
        subtitle: `${t.region} • ${t.album}`,
        code: `VHS-${String((idx + 1) % 99 || 1).padStart(2, '0')}`,
        color: pal.bg,
        stripeColor: regColor,
        vocalBadge: VOCAL_TYPE_META[t.vocalType].shortLabel,
        durationLabel: formatDuration(t.durationSec),
        isCurrent: currentTrack?.id === t.id,
        onInsert: onPlay,
        dragPayload: { kind: 'track', id: t.id },
      };
    };

    if (shelfMode === 'queue') {
      return queue.map((st, idx) =>
        mapTrackToTape(st.track, idx, () =>
          insertTapeAndPlayList(queue, idx, currentTrack?.title ?? st.track.title)
        )
      );
    }

    if (shelfMode === 'mixes') {
      return autoMixes.map((mix: GeneratedPlaylist, idx: number) => {
        const moodDef = MOOD_MAP[mix.moodId];
        return {
          id: mix.id,
          title: mix.title,
          subtitle: `${mix.tracks.length} bài • ${moodDef.name}`,
          code: `MIX-0${idx + 1}`,
          color: TAPE_JACKET_PALETTES[idx % TAPE_JACKET_PALETTES.length].bg,
          stripeColor: moodDef.accentHex,
          vocalBadge: mix.vocalFilter === 'vocal' ? 'Có lời' : mix.vocalFilter === 'instrumental' ? 'Không lời' : 'Mix',
          durationLabel: `${mix.tracks.length}b`,
          isCurrent: false,
          onInsert: () => insertTapeAndPlayList(mix.tracks, 0, mix.title),
          dragPayload: { kind: 'mix', id: mix.id },
        };
      });
    }

    if (shelfMode === 'vocal') {
      const vocalTracks = tracks.filter((t) => Boolean(t.youtubeId) && t.hasVocals);
      return vocalTracks.slice(0, 72).map((t, idx) =>
        mapTrackToTape(t, idx, () => insertTapeAndPlayTrack(t))
      );
    }

    if (shelfMode === 'instrumental') {
      const instTracks = tracks.filter((t) => Boolean(t.youtubeId) && !t.hasVocals);
      return instTracks.slice(0, 72).map((t, idx) =>
        mapTrackToTape(t, idx, () => insertTapeAndPlayTrack(t))
      );
    }

    return albums.slice(0, 53).map((alb: Album, idx: number) => {
      const pal = TAPE_JACKET_PALETTES[idx % TAPE_JACKET_PALETTES.length];
      return {
        id: alb.id,
        title: alb.title,
        subtitle: `${alb.primaryRegion} • ${alb.trackCount} bài`,
        code: `OST-${String(idx + 1).padStart(2, '0')}`,
        color: pal.bg,
        stripeColor: REGION_ACCENT_COLORS[alb.primaryRegion] ?? pal.stripe,
        vocalBadge: `${alb.vocalCount} vocal`,
        durationLabel: `${alb.trackCount}b`,
        isCurrent: currentTrack?.albumId === alb.id,
        onInsert: () => {
          const albTracks = tracks
            .filter((t) => t.albumId === alb.id && Boolean(t.youtubeId))
            .sort((a, b) => a.disc - b.disc || a.trackNumber - b.trackNumber);
          if (!albTracks.length) return;
          const scored = albTracks.map((t) =>
            scoreTrack(t, { moodId: activeMood, discoveryDial }, tasteProfile)
          );
          insertTapeAndPlayList(scored, 0, alb.title);
        },
        dragPayload: { kind: 'album', id: alb.id },
      };
    });
  }, [
    shelfMode,
    queue,
    autoMixes,
    tracks,
    albums,
    currentTrack?.id,
    currentTrack?.albumId,
    currentTrack?.title,
    activeMood,
    discoveryDial,
    tasteProfile,
    insertTapeAndPlayList,
    insertTapeAndPlayTrack,
  ]);

  const perPage = 24; // 3 shelves x 8 tapes per shelf
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = items.slice(safePage * perPage, (safePage + 1) * perPage);
  const rows = [pageItems.slice(0, 8), pageItems.slice(8, 16), pageItems.slice(16, 24)];

  return (
    <aside
      aria-label="Kệ băng đĩa VHS Genshin Impact"
      className="flex flex-col justify-between gap-4 select-none"
    >
      {/* Top Rack Controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="font-display text-xs font-bold tracking-wider uppercase text-[#E6EAF0]">
            KỆ BĂNG ĐĨA ({items.length})
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
                aria-label="Trang kệ băng trước"
                className="p-1 rounded bg-[#1A212D] hover:bg-[#253042] text-[#A6B2C6] hover:text-white border border-white/10"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-[10px] text-[#A6B2C6] px-1">
                {safePage + 1}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => (p + 1) % totalPages)}
                aria-label="Trang kệ băng sau"
                className="p-1 rounded bg-[#1A212D] hover:bg-[#253042] text-[#A6B2C6] hover:text-white border border-white/10"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Stamped Shelf Filter Tabs */}
        <div className="flex flex-wrap gap-1 px-0.5">
          {SHELF_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={shelfMode === m.id}
              onClick={() => {
                setShelfMode(m.id);
                setPage(0);
              }}
              className={cn(
                'px-2 py-1 rounded text-[10px] font-display font-semibold uppercase tracking-wide border transition-colors',
                shelfMode === m.id
                  ? 'bg-[#F5B841] text-[#10151E] border-[#F5B841]'
                  : 'bg-[#171D28]/90 text-[#A6B2C6] border-white/10 hover:text-white'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Physical VHS Shelves */}
      <div className="space-y-4">
        {rows.map((rowTapes, rowIdx) => (
          <div key={rowIdx} className="relative">
            {/* Tapes sitting vertically on the shelf */}
            <div className="flex items-end gap-1.5 min-h-[104px] px-2 overflow-x-auto crt-scroll lg:overflow-visible">
              {rowTapes.length === 0 ? (
                <div className="text-[11px] text-[#6C788E] pb-3 pl-1">
                  {rowIdx === 0 ? 'Chưa có băng trong mục này' : ''}
                </div>
              ) : (
                rowTapes.map((tape, tIdx) => {
                  const tilt = rowIdx === 0 && tIdx === rowTapes.length - 1 ? 'rotate-[-5deg] ml-1' : '';
                  return (
                    <button
                      key={tape.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/json', JSON.stringify(tape.dragPayload));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onMouseEnter={() => setHoveredTape(tape)}
                      onMouseLeave={() => setHoveredTape((cur) => (cur?.id === tape.id ? null : cur))}
                      onFocus={() => setHoveredTape(tape)}
                      onClick={tape.onInsert}
                      title={`Bấm hoặc kéo để đút băng: ${tape.title}`}
                      className={cn(
                        'group relative w-7 sm:w-8 h-[96px] rounded-t-sm border border-black/60 shadow-[2px_0_6px_rgba(0,0,0,0.65)] transition-transform duration-200 flex flex-col items-center justify-between py-1.5 shrink-0',
                        'hover:-translate-y-2.5 focus-visible:-translate-y-2.5',
                        tape.isCurrent && '-translate-y-2 ring-2 ring-[#F5B841]',
                        tilt
                      )}
                      style={{ backgroundColor: tape.color }}
                    >
                      {/* Top color stripe */}
                      <span
                        className="w-full h-2 block border-y border-black/30"
                        style={{ backgroundColor: tape.stripeColor }}
                        aria-hidden="true"
                      />
                      {/* Vertical title on spine */}
                      <span
                        className="flex-1 px-0.5 text-[9px] font-display font-bold text-white/95 leading-none overflow-hidden text-ellipsis whitespace-nowrap py-1"
                        style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
                      >
                        {tape.title}
                      </span>
                      {/* Bottom serial badge */}
                      <span className="w-4 h-4 rounded-sm bg-black/45 text-[7px] font-mono-num text-[#E6EAF0] flex items-center justify-center">
                        {tape.code.slice(-2)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Dark Steel Shelf Plank */}
            <div
              className="h-3 rounded-sm bg-gradient-to-b from-[#2A313E] via-[#1C212A] to-[#0E1218] border-t border-white/15 shadow-[0_8px_16px_rgba(0,0,0,0.75)]"
              aria-hidden="true"
            />
          </div>
        ))}
      </div>

      {/* Hover / Active Tape Sticker Preview Card */}
      <div className="min-h-[64px] p-2.5 rounded-lg bg-[#141A24]/95 border border-white/12 shadow-lg">
        {hoveredTape ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: hoveredTape.stripeColor }}
                />
                <span className="text-xs font-semibold text-white truncate">
                  {hoveredTape.title}
                </span>
              </div>
              <div className="text-[10px] text-[#A6B2C6] truncate mt-0.5">
                {hoveredTape.vocalBadge} • {hoveredTape.subtitle}
              </div>
            </div>
            <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-[#F5B841]/20 text-[#F5B841] shrink-0">
              Đút băng
            </span>
          </div>
        ) : (
          <div className="text-[11px] text-[#A6B2C6] leading-snug">
            <span className="text-[#F5B841] font-semibold">Mẹo:</span> Bấm hoặc{' '}
            <strong className="text-white">kéo cuộn băng</strong> thả vào khe đầu máy VCR để phát ngay!
          </div>
        )}
      </div>

      {/* Bottom-left Studio Monitor Speaker with Resting Tape (Desktop) */}
      <div className="hidden lg:block relative pt-3">
        {/* Resting VHS cassette sitting on top of the left speaker */}
        <button
          type="button"
          onClick={() => generateAndPlayMood()}
          title="Đút cuộn băng Mix Hôm Nay vào đầu máy VCR"
          className="ml-4 -mb-1 relative z-10 w-36 h-4 rounded-t-sm bg-gradient-to-r from-[#C98524] via-[#E5A93B] to-[#9E6418] border border-black/60 shadow-md hover:-translate-y-0.5 transition-transform flex items-center justify-between px-2"
        >
          <span className="text-[8px] font-display font-bold text-[#141A24] uppercase tracking-wider truncate">
            MIX HÔM NAY
          </span>
          <Play className="w-2.5 h-2.5 text-[#141A24] fill-current shrink-0" />
        </button>

        {/* Dual-Cone Matte Black Monitor Speaker */}
        <div className="h-24 rounded-lg bg-gradient-to-b from-[#2A2F38] to-[#171A20] border border-white/12 p-2.5 shadow-2xl flex items-center justify-around gap-2">
          {[0, 1].map((cone) => (
            <div
              key={cone}
              className={cn(
                'w-16 h-16 rounded-full bg-[#111419] border-2 border-[#39404D] flex items-center justify-center shadow-inner',
                isPlaying && 'animate-woofer-beat'
              )}
            >
              <div className="w-11 h-11 rounded-full bg-[#1C212A] border border-white/10 flex items-center justify-center">
                <Disc3 className="w-5 h-5 text-[#49A5E8]/40" aria-hidden="true" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
