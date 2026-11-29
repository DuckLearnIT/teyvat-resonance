import { Heart, ListPlus, Pause, Play, Radio, ThumbsDown } from 'lucide-react';
import { REGION_ACCENT_COLORS } from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import type { ScoredTrack, Track } from '../../types/music';
import { cn, formatDuration, VOCAL_TYPE_META } from '../../utils/format';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: Track;
  scored?: ScoredTrack;
  index?: number;
  onPlay: () => void;
  showAlbum?: boolean;
  showReasons?: boolean;
  compact?: boolean;
}

export function TrackRow({
  track,
  scored,
  index,
  onPlay,
  showAlbum = true,
  showReasons = false,
  compact = false,
}: TrackRowProps) {
  const currentTrackId = useAppStore((s) => s.currentTrack?.id);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const trackStat = useAppStore((s) => s.tasteProfile.trackStats[track.id]);
  const togglePlayPause = useAppStore((s) => s.togglePlayPause);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const dislikeTrack = useAppStore((s) => s.dislikeTrack);
  const addToQueue = useAppStore((s) => s.addToQueue);
  const startTrackRadio = useAppStore((s) => s.startTrackRadio);

  const isCurrent = currentTrackId === track.id;
  const isPlayable = Boolean(track.youtubeId);
  const vocalMeta = VOCAL_TYPE_META[track.vocalType];
  const regionColor = REGION_ACCENT_COLORS[track.region] ?? '#E8C97E';

  return (
    <div
      className={cn(
        'group flex items-center gap-3 px-3 rounded-xl border transition-colors',
        compact ? 'py-2' : 'py-2.5',
        isCurrent
          ? 'bg-[#E8C97E]/12 border-[#E8C97E]/35'
          : 'bg-transparent border-transparent hover:bg-white/[0.04] hover:border-white/[0.06]',
        !isPlayable && 'opacity-55'
      )}
    >
      {/* Index / Play button */}
      <div className="w-8 flex items-center justify-center shrink-0">
        <button
          type="button"
          onClick={() => {
            if (isCurrent) togglePlayPause();
            else onPlay();
          }}
          disabled={!isPlayable}
          aria-label={
            isCurrent && isPlaying ? `Tạm dừng ${track.title}` : `Phát ${track.title}`
          }
          className={cn(
            'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
            isCurrent
              ? 'bg-[#E8C97E] text-[#0A0B14]'
              : 'text-[#A6AEC4] hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed'
          )}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : isCurrent ? (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          ) : (
            <>
              <span className="font-mono-num text-xs group-hover:hidden">
                {typeof index === 'number' ? index + 1 : '•'}
              </span>
              <Play className="w-4 h-4 fill-current ml-0.5 hidden group-hover:block" />
            </>
          )}
        </button>
      </div>

      {/* Cover Art */}
      <Artwork src={track.coverUrl} alt={track.title} region={track.region} size="sm" />

      {/* Title & Metadata */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (isCurrent ? togglePlayPause() : onPlay())}
            disabled={!isPlayable}
            className={cn(
              'text-left font-medium text-sm truncate hover:underline disabled:no-underline',
              isCurrent ? 'text-[#F4DB9A]' : 'text-[#F4F5F9]'
            )}
          >
            {track.title}
          </button>
          {track.altTitle && !compact && (
            <span className="hidden md:inline text-xs text-[#707894] truncate shrink-0">
              {track.altTitle}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-xs text-[#A6AEC4]">
          <span
            className={cn(
              'inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] font-medium',
              vocalMeta.badgeClass
            )}
          >
            {vocalMeta.shortLabel}
          </span>
          <span
            className="inline-flex items-center gap-1 text-[11px]"
            style={{ color: regionColor }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: regionColor }}
              aria-hidden="true"
            />
            {track.region}
          </span>
          {showAlbum && (
            <span className="truncate max-w-[220px] text-[#707894] hidden sm:inline">
              • {track.album}
            </span>
          )}
          {track.vocalists.length > 0 && !compact && (
            <span className="truncate max-w-[180px] text-[#A6AEC4] hidden lg:inline">
              • {track.vocalists[0]}
            </span>
          )}
          {!isPlayable && (
            <span className="text-[11px] text-amber-300/80">• Chưa có YouTube ID</span>
          )}
        </div>

        {showReasons && scored && scored.reasons.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-[#E8C97E]/15 text-[#F4DB9A] border border-[#E8C97E]/30">
              {scored.matchPercent}% hợp gu
            </span>
            {scored.reasons.slice(0, 2).map((reason) => (
              <span
                key={reason}
                className="text-[11px] px-2 py-0.5 rounded bg-white/5 text-[#A6AEC4]"
              >
                {reason}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons & Duration */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => toggleLike(track)}
          aria-pressed={Boolean(trackStat?.liked)}
          aria-label={trackStat?.liked ? `Bỏ thích ${track.title}` : `Thích ${track.title}`}
          className={cn(
            'p-2 rounded-lg transition-colors',
            trackStat?.liked
              ? 'text-rose-400 bg-rose-500/12'
              : 'text-[#707894] hover:text-rose-300 hover:bg-white/10 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100'
          )}
        >
          <Heart className={cn('w-4 h-4', trackStat?.liked && 'fill-current')} />
        </button>

        {!compact && (
          <>
            <button
              type="button"
              onClick={() => dislikeTrack(track)}
              aria-label={`Không hợp mood: ${track.title}`}
              title="Không hợp mood này (huấn luyện thuật toán)"
              className="p-2 rounded-lg text-[#707894] hover:text-amber-300 hover:bg-white/10 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
            >
              <ThumbsDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => addToQueue(track)}
              disabled={!isPlayable}
              aria-label={`Thêm ${track.title} vào hàng đợi`}
              title="Phát tiếp theo"
              className="p-2 rounded-lg text-[#707894] hover:text-white hover:bg-white/10 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 disabled:opacity-30"
            >
              <ListPlus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => startTrackRadio(track)}
              disabled={!isPlayable}
              aria-label={`Tạo Radio từ ${track.title}`}
              title="Tạo Radio từ bài này"
              className="p-2 rounded-lg text-[#707894] hover:text-[#E8C97E] hover:bg-white/10 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 disabled:opacity-30"
            >
              <Radio className="w-4 h-4" />
            </button>
          </>
        )}

        <span className="font-mono-num text-xs text-[#707894] w-11 text-right">
          {formatDuration(track.durationSec)}
        </span>
      </div>
    </div>
  );
}
