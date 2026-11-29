import { useState } from 'react';
import {
  Disc3,
  Heart,
  Pause,
  Play,
  Power,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn, formatDuration, VOCAL_TYPE_META } from '../../utils/format';

export function VcrDeck() {
  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const tvPower = useAppStore((s) => s.tvPower);
  const currentTime = useAppStore((s) => s.currentTime);
  const duration = useAppStore((s) => s.duration);
  const settings = useAppStore((s) => s.settings);
  const tracks = useAppStore((s) => s.tracks);
  const autoMixes = useAppStore((s) => s.autoMixes);
  const albums = useAppStore((s) => s.albums);
  const trackStat = useAppStore((s) =>
    currentTrack ? s.tasteProfile.trackStats[currentTrack.id] : undefined
  );

  const toggleTvPower = useAppStore((s) => s.toggleTvPower);
  const togglePlayPause = useAppStore((s) => s.togglePlayPause);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const prevTrack = useAppStore((s) => s.prevTrack);
  const ejectTape = useAppStore((s) => s.ejectTape);
  const requestSeek = useAppStore((s) => s.requestSeek);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const dislikeTrack = useAppStore((s) => s.dislikeTrack);
  const toggleShuffle = useAppStore((s) => s.toggleShuffle);
  const cycleRepeatMode = useAppStore((s) => s.cycleRepeatMode);
  const insertTapeAndPlayTrack = useAppStore((s) => s.insertTapeAndPlayTrack);
  const insertTapeAndPlayList = useAppStore((s) => s.insertTapeAndPlayList);

  const [dragOver, setDragOver] = useState(false);

  const effectiveDuration = Math.max(duration, currentTrack?.durationSec ?? 1, 1);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const raw = e.dataTransfer.getData('application/json');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as { kind: string; id: string };
      if (payload.kind === 'track') {
        const t = tracks.find((x) => x.id === payload.id);
        if (t) insertTapeAndPlayTrack(t);
      } else if (payload.kind === 'mix') {
        const m = autoMixes.find((x) => x.id === payload.id);
        if (m) insertTapeAndPlayList(m.tracks, 0, m.title);
      } else if (payload.kind === 'album') {
        const alb = albums.find((x) => x.id === payload.id);
        const albTracks = tracks.filter((t) => t.albumId === payload.id && Boolean(t.youtubeId));
        if (alb && albTracks.length) {
          useAppStore.getState().playTrackList(albTracks, 0);
        }
      }
    } catch {
      // Ignore invalid drop payload
    }
  };

  return (
    <section
      aria-label="Đầu phát băng VHS VCR"
      className="vcr-chassis-shell rounded-xl px-3 sm:px-4 py-3 border border-white/12 flex flex-col gap-2.5"
    >
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Left: Green Power Button */}
        <div className="flex items-center justify-between md:justify-start gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTvPower}
            aria-pressed={tvPower}
            aria-label={tvPower ? 'Tắt nguồn TV' : 'Bật nguồn TV'}
            className={cn(
              'w-10 h-10 rounded-lg border flex items-center justify-center transition-all',
              tvPower
                ? 'bg-[#11241B] border-[#58F29C]/50 text-[#58F29C] shadow-[0_0_12px_rgba(88,242,156,0.28)]'
                : 'bg-[#12151B] border-white/10 text-[#6C788E]'
            )}
          >
            <Power className="w-4.5 h-4.5" />
          </button>

          <div className="md:hidden font-mono-num text-[11px] text-[#58F29C]">
            {currentTrack ? formatDuration(currentTime) : 'NO TAPE'}
          </div>
        </div>

        {/* Center: Motorized VHS Cassette Slot (Drop Target + VFD Display) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'flex-1 rounded-lg bg-[#090C11] border px-3 py-2 flex flex-col gap-1.5 transition-all min-w-0',
            dragOver
              ? 'border-[#F5B841] ring-2 ring-[#F5B841]/45 bg-[#151E2E]'
              : 'border-white/15 shadow-[inset_0_3px_10px_rgba(0,0,0,0.95)]'
          )}
        >
          {/* Cassette Slot Header */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'w-5 h-5 rounded-full border border-white/15 flex items-center justify-center shrink-0',
                  isPlaying ? 'text-[#58F29C]' : 'text-[#6C788E]'
                )}
                aria-hidden="true"
              >
                <Disc3 className={cn('w-3.5 h-3.5', isPlaying && 'animate-reel-spin')} />
              </span>

              {dragOver ? (
                <span className="font-display text-xs font-bold text-[#F5B841] animate-pulse">
                  THẢ CUỘN BĂNG VÀO ĐÂY ĐỂ PHÁT...
                </span>
              ) : currentTrack ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#58F29C] truncate">
                    {currentTrack.title}
                  </span>
                  <span className="hidden sm:inline font-mono-num text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-[#E6EAF0] shrink-0">
                    {VOCAL_TYPE_META[currentTrack.vocalType].shortLabel}
                  </span>
                </div>
              ) : (
                <span className="font-mono-num text-[11px] text-[#6C788E] truncate">
                  [ KHE ĐĨA TRỐNG — BẤM HOẶC KÉO BĂNG TỪ KỆ ĐỂ ĐÚT VÀO ]
                </span>
              )}
            </div>

            <span className="hidden sm:inline font-mono-num text-[11px] text-[#F5B841] shrink-0">
              {formatDuration(currentTime)} / {formatDuration(effectiveDuration)}
            </span>
          </div>

          {/* Scrubber Bar */}
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              disabled={!currentTrack}
              onChange={(e) => requestSeek(parseFloat(e.target.value))}
              aria-label="Thanh tua băng VHS"
              className="w-full retro-slider"
            />
          </div>
        </div>

        {/* Right: Chunky Tactile Transport Buttons */}
        <div className="flex flex-wrap items-center justify-between md:justify-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevTrack}
              disabled={!currentTrack}
              aria-label="Bài trước"
              className="w-9 h-9 rounded-lg bg-[#14181F] hover:bg-[#1F2631] border border-white/10 text-[#E6EAF0] flex items-center justify-center disabled:opacity-40"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
              className="w-12 h-9 rounded-lg bg-[#F5B841] hover:bg-[#FFC95C] text-[#10151E] border border-[#FFE099] flex items-center justify-center shadow-md active:scale-95 transition-transform"
            >
              {isPlaying ? (
                <Pause className="w-4.5 h-4.5 fill-current" />
              ) : (
                <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => nextTrack('manual')}
              disabled={!currentTrack}
              aria-label="Bài tiếp theo"
              className="w-9 h-9 rounded-lg bg-[#14181F] hover:bg-[#1F2631] border border-white/10 text-[#E6EAF0] flex items-center justify-center disabled:opacity-40"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={ejectTape}
              disabled={!currentTrack}
              aria-label="Nhả băng khỏi đầu máy"
              title="Eject (Nhả băng)"
              className="w-9 h-9 rounded-lg bg-[#14181F] hover:bg-[#1F2631] border border-white/10 text-[#A6B2C6] hover:text-white flex items-center justify-center disabled:opacity-40"
            >
              <Upload className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 pl-1 border-l border-white/10">
            <button
              type="button"
              onClick={() => currentTrack && toggleLike(currentTrack)}
              disabled={!currentTrack}
              aria-pressed={Boolean(trackStat?.liked)}
              aria-label="Thích bài đang phát"
              className={cn(
                'w-8 h-9 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-40',
                trackStat?.liked
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                  : 'bg-[#14181F] border-white/10 text-[#A6B2C6] hover:text-rose-300'
              )}
            >
              <Heart className={cn('w-3.5 h-3.5', trackStat?.liked && 'fill-current')} />
            </button>

            <button
              type="button"
              onClick={() => currentTrack && dislikeTrack(currentTrack)}
              disabled={!currentTrack}
              aria-label="Không hợp mood"
              title="Không hợp mood này"
              className="w-8 h-9 rounded-lg bg-[#14181F] border border-white/10 text-[#A6B2C6] hover:text-amber-300 flex items-center justify-center disabled:opacity-40"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleShuffle}
              aria-pressed={settings.shuffle}
              aria-label="Ngẫu nhiên"
              className={cn(
                'w-8 h-9 rounded-lg border flex items-center justify-center',
                settings.shuffle
                  ? 'bg-[#49A5E8]/20 border-[#49A5E8] text-[#49A5E8]'
                  : 'bg-[#14181F] border-white/10 text-[#6C788E] hover:text-white'
              )}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={cycleRepeatMode}
              aria-label={`Lặp lại: ${settings.repeatMode}`}
              className={cn(
                'w-8 h-9 rounded-lg border flex items-center justify-center',
                settings.repeatMode !== 'off'
                  ? 'bg-[#58F29C]/15 border-[#58F29C]/60 text-[#58F29C]'
                  : 'bg-[#14181F] border-white/10 text-[#6C788E] hover:text-white'
              )}
            >
              {settings.repeatMode === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
