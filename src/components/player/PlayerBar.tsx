import {
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { REGION_ACCENT_COLORS } from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import { cn, formatDuration, VOCAL_TYPE_META } from '../../utils/format';
import { Artwork } from '../common/Artwork';

export function PlayerBar() {
  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const currentTime = useAppStore((s) => s.currentTime);
  const duration = useAppStore((s) => s.duration);
  const settings = useAppStore((s) => s.settings);
  const queueLength = useAppStore((s) => s.queue.length);
  const queueDrawerOpen = useAppStore((s) => s.queueDrawerOpen);
  const videoPeekOpen = useAppStore((s) => s.videoPeekOpen);
  const trackStat = useAppStore((s) =>
    currentTrack ? s.tasteProfile.trackStats[currentTrack.id] : undefined
  );

  const togglePlayPause = useAppStore((s) => s.togglePlayPause);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const prevTrack = useAppStore((s) => s.prevTrack);
  const requestSeek = useAppStore((s) => s.requestSeek);
  const setVolume = useAppStore((s) => s.setVolume);
  const toggleMute = useAppStore((s) => s.toggleMute);
  const toggleShuffle = useAppStore((s) => s.toggleShuffle);
  const cycleRepeatMode = useAppStore((s) => s.cycleRepeatMode);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const dislikeTrack = useAppStore((s) => s.dislikeTrack);
  const setQueueDrawerOpen = useAppStore((s) => s.setQueueDrawerOpen);
  const setVideoPeekOpen = useAppStore((s) => s.setVideoPeekOpen);

  const effectiveDuration = Math.max(duration, currentTrack?.durationSec ?? 1, 1);
  const vocalMeta = currentTrack ? VOCAL_TYPE_META[currentTrack.vocalType] : null;
  const regionColor =
    (currentTrack && REGION_ACCENT_COLORS[currentTrack.region]) || '#E8C97E';

  return (
    <footer
      aria-label="Trình phát nhạc"
      className="fixed bottom-0 inset-x-0 z-30 bg-[#0C0E1B]/95 backdrop-blur-2xl border-t border-white/12 px-3 sm:px-6 py-2.5 shadow-[0_-12px_36px_rgba(0,0,0,0.65)]"
    >
      <div className="max-w-[1600px] mx-auto flex flex-col lg:grid lg:grid-cols-12 items-center gap-2 lg:gap-4">
        {/* Left: Current Track Info */}
        <div className="w-full lg:col-span-4 flex items-center justify-between lg:justify-start gap-3 min-w-0">
          {currentTrack ? (
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Artwork
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                region={currentTrack.region}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setQueueDrawerOpen(!queueDrawerOpen)}
                  className="text-left font-semibold text-sm text-white hover:text-[#F4DB9A] truncate block w-full"
                >
                  {currentTrack.title}
                </button>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] truncate">
                  {vocalMeta && (
                    <span
                      className={cn(
                        'px-1.5 py-0.2 rounded border text-[10px] font-medium shrink-0',
                        vocalMeta.badgeClass
                      )}
                    >
                      {vocalMeta.shortLabel}
                    </span>
                  )}
                  <span style={{ color: regionColor }} className="shrink-0">
                    {currentTrack.region}
                  </span>
                  <span className="text-[#707894] truncate hidden sm:inline">
                    • {currentTrack.album}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#707894]">
              Chọn một Mood hoặc bài hát để bắt đầu nghe nhạc Genshin Impact
            </div>
          )}

          {currentTrack && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-pressed={Boolean(trackStat?.liked)}
                aria-label={trackStat?.liked ? 'Bỏ thích bài này' : 'Thích bài này'}
                className={cn(
                  'p-2 rounded-lg transition-colors',
                  trackStat?.liked
                    ? 'text-rose-400 bg-rose-500/15'
                    : 'text-[#A6AEC4] hover:text-rose-300 hover:bg-white/10'
                )}
              >
                <Heart className={cn('w-4 h-4', trackStat?.liked && 'fill-current')} />
              </button>
              <button
                type="button"
                onClick={() => dislikeTrack(currentTrack)}
                aria-label="Không hợp mood này"
                title="Không hợp mood này"
                className="p-2 rounded-lg text-[#A6AEC4] hover:text-amber-300 hover:bg-white/10 transition-colors"
              >
                <ThumbsDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Center: Playback Controls & Progress */}
        <div className="w-full lg:col-span-5 flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-pressed={settings.shuffle}
              aria-label="Phát ngẫu nhiên"
              className={cn(
                'p-2 rounded-lg transition-colors',
                settings.shuffle
                  ? 'text-[#E8C97E] bg-[#E8C97E]/15'
                  : 'text-[#A6AEC4] hover:text-white hover:bg-white/10'
              )}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={prevTrack}
              disabled={!currentTrack}
              aria-label="Bài trước"
              className="p-2 rounded-lg text-[#F4F5F9] hover:bg-white/10 disabled:opacity-40"
            >
              <SkipBack className="w-4.5 h-4.5 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              disabled={!currentTrack}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
              className="w-10 h-10 rounded-full bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] flex items-center justify-center shadow-md transition-transform active:scale-95 disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => nextTrack('manual')}
              disabled={!currentTrack}
              aria-label="Bài tiếp theo"
              className="p-2 rounded-lg text-[#F4F5F9] hover:bg-white/10 disabled:opacity-40"
            >
              <SkipForward className="w-4.5 h-4.5 fill-current" />
            </button>

            <button
              type="button"
              onClick={cycleRepeatMode}
              aria-label={`Chế độ lặp: ${settings.repeatMode}`}
              title={
                settings.repeatMode === 'one'
                  ? 'Lặp lại 1 bài'
                  : settings.repeatMode === 'all'
                    ? 'Lặp toàn bộ hàng đợi'
                    : 'Không lặp'
              }
              className={cn(
                'p-2 rounded-lg transition-colors',
                settings.repeatMode !== 'off'
                  ? 'text-[#E8C97E] bg-[#E8C97E]/15'
                  : 'text-[#A6AEC4] hover:text-white hover:bg-white/10'
              )}
            >
              {settings.repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="font-mono-num text-[11px] text-[#A6AEC4] w-10 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              disabled={!currentTrack}
              onChange={(e) => requestSeek(parseFloat(e.target.value))}
              aria-label="Thanh tiến trình phát nhạc"
              className="flex-1 celestial-slider"
            />
            <span className="font-mono-num text-[11px] text-[#A6AEC4] w-10">
              {formatDuration(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Right: Volume, Video Peek, Queue */}
        <div className="hidden lg:flex lg:col-span-3 items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setVideoPeekOpen(!videoPeekOpen)}
            aria-pressed={videoPeekOpen}
            aria-label="Bật/tắt xem video YouTube gốc"
            title="Xem khung video YouTube Official"
            className={cn(
              'p-2 rounded-lg transition-colors',
              videoPeekOpen
                ? 'text-[#E8C97E] bg-[#E8C97E]/15'
                : 'text-[#A6AEC4] hover:text-white hover:bg-white/10'
            )}
          >
            <Tv className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={settings.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="p-2 rounded-lg text-[#A6AEC4] hover:text-white hover:bg-white/10"
          >
            {settings.muted || settings.volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={settings.muted ? 0 : settings.volume}
            onChange={(e) => setVolume(parseInt(e.target.value, 10))}
            aria-label="Âm lượng"
            className="w-24 celestial-slider"
          />

          <button
            type="button"
            onClick={() => setQueueDrawerOpen(!queueDrawerOpen)}
            aria-pressed={queueDrawerOpen}
            aria-label="Mở hàng đợi và chi tiết bài hát"
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ml-1',
              queueDrawerOpen
                ? 'bg-[#E8C97E] text-[#0A0B14] border-[#E8C97E]'
                : 'bg-white/5 text-[#F4F5F9] border-white/10 hover:bg-white/10'
            )}
          >
            <ListMusic className="w-4 h-4" aria-hidden="true" />
            <span className="font-mono-num">{queueLength}</span>
          </button>
        </div>

        {/* Mobile Queue & Video buttons */}
        <div className="flex lg:hidden w-full items-center justify-end gap-2 border-t border-white/[0.06] pt-1.5">
          <button
            type="button"
            onClick={() => setVideoPeekOpen(!videoPeekOpen)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border',
              videoPeekOpen
                ? 'border-[#E8C97E]/50 text-[#E8C97E] bg-[#E8C97E]/15'
                : 'border-white/10 text-[#A6AEC4]'
            )}
          >
            <Tv className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Video</span>
          </button>
          <button
            type="button"
            onClick={() => setQueueDrawerOpen(!queueDrawerOpen)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border',
              queueDrawerOpen
                ? 'border-[#E8C97E] bg-[#E8C97E] text-[#0A0B14] font-semibold'
                : 'border-white/10 text-[#F4F5F9]'
            )}
          >
            <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hàng đợi ({queueLength})</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
