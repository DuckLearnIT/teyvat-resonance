import {
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  Play,
  Radio,
  ThumbsDown,
  Tv,
} from 'lucide-react';
import { MOOD_MAP, REGION_ACCENT_COLORS } from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import {
  cn,
  CONTEXT_LABELS_VI,
  formatDuration,
  VOCAL_TYPE_META,
} from '../../utils/format';
import { Artwork } from '../common/Artwork';

export function TvPlayerChannel() {
  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const queue = useAppStore((s) => s.queue);
  const queueIndex = useAppStore((s) => s.queueIndex);
  const playerVisualMode = useAppStore((s) => s.playerVisualMode);
  const lastAdaptationNotice = useAppStore((s) => s.lastAdaptationNotice);
  const trackStat = useAppStore((s) =>
    currentTrack ? s.tasteProfile.trackStats[currentTrack.id] : undefined
  );

  const setPlayerVisualMode = useAppStore((s) => s.setPlayerVisualMode);
  const setTvChannel = useAppStore((s) => s.setTvChannel);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const dislikeTrack = useAppStore((s) => s.dislikeTrack);
  const startTrackRadio = useAppStore((s) => s.startTrackRadio);
  const jumpToQueueIndex = useAppStore((s) => s.jumpToQueueIndex);
  const generateAndPlayMood = useAppStore((s) => s.generateAndPlayMood);

  const activeScored = queue[queueIndex];

  if (!currentTrack) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-[#0C131F] space-y-4">
        <div className="w-14 h-14 rounded-xl bg-[#49A5E8]/15 border border-[#49A5E8]/40 flex items-center justify-center">
          <Disc3 className="w-7 h-7 text-[#49A5E8]" aria-hidden="true" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="font-display text-base font-bold text-white uppercase">
            KHE ĐẦU MÁY VCR ĐANG TRỐNG
          </h2>
          <p className="text-xs text-[#A6B2C6]">
            Hãy bấm hoặc kéo một cuộn băng VHS từ kệ bên trái vào khe máy VCR, hoặc chọn tâm trạng ở Kênh 01 để phát nhạc.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => generateAndPlayMood()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B841] text-[#0E1624] font-display font-bold text-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>ĐÚT BĂNG MIX NGAY</span>
          </button>
          <button
            type="button"
            onClick={() => setTvChannel('mood')}
            className="px-3 py-2 rounded-lg bg-[#1A263A] text-xs font-medium text-[#E6EAF0] border border-white/15"
          >
            Về CH-01 Chọn Mood
          </button>
        </div>
      </div>
    );
  }

  const vocalMeta = VOCAL_TYPE_META[currentTrack.vocalType];
  const regionColor = REGION_ACCENT_COLORS[currentTrack.region] ?? '#F5B841';

  return (
    <div
      className={cn(
        'h-full w-full relative flex flex-col justify-between',
        playerVisualMode === 'video' ? 'pointer-events-none' : 'bg-[#0C131F] overflow-y-auto crt-scroll'
      )}
    >
      {/* Top OSD Mode Switch */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 py-2 bg-gradient-to-b from-black/85 via-black/55 to-transparent pointer-events-auto">
        <div className="flex items-center gap-1.5 font-mono-num text-[11px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#58F29C]/20 text-[#58F29C] border border-[#58F29C]/35 font-bold">
            CH-02
          </span>
          {activeScored && (
            <span className="px-2 py-0.5 rounded bg-[#F5B841]/20 text-[#F5B841] border border-[#F5B841]/35 font-semibold">
              {activeScored.matchPercent}% HỢP GU
            </span>
          )}
        </div>

        <div className="inline-flex p-0.5 rounded-lg bg-black/75 border border-white/15">
          <button
            type="button"
            aria-pressed={playerVisualMode === 'video'}
            onClick={() => setPlayerVisualMode('video')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors',
              playerVisualMode === 'video'
                ? 'bg-[#49A5E8] text-[#0A111B]'
                : 'text-[#A6B2C6] hover:text-white'
            )}
          >
            <Tv className="w-3 h-3" aria-hidden="true" />
            <span>MV YouTube</span>
          </button>
          <button
            type="button"
            aria-pressed={playerVisualMode === 'deck'}
            onClick={() => setPlayerVisualMode('deck')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors',
              playerVisualMode === 'deck'
                ? 'bg-[#F5B841] text-[#0A111B]'
                : 'text-[#A6B2C6] hover:text-white'
            )}
          >
            <ListMusic className="w-3 h-3" aria-hidden="true" />
            <span>Thông tin &amp; Hàng đợi ({queue.length})</span>
          </button>
        </div>
      </div>

      {/* Mode 1: MV Video HUD (Center transparent so YouTube IFrame is fully clickable) */}
      {playerVisualMode === 'video' ? (
        <div className="relative z-20 mt-auto px-3 py-2 bg-gradient-to-t from-black/90 via-black/65 to-transparent pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-semibold text-white truncate">
                {currentTrack.title}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#A6B2C6] truncate">
                <span className={cn('px-1.5 py-0.2 rounded border', vocalMeta.badgeClass)}>
                  {vocalMeta.shortLabel}
                </span>
                <span style={{ color: regionColor }}>{currentTrack.region}</span>
                <span>• {currentTrack.album}</span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-pressed={Boolean(trackStat?.liked)}
                aria-label="Thích bài này"
                className={cn(
                  'p-1.5 rounded-md border transition-colors',
                  trackStat?.liked
                    ? 'bg-rose-500/25 border-rose-400 text-rose-300'
                    : 'bg-black/60 border-white/15 text-[#A6B2C6] hover:text-rose-300'
                )}
              >
                <Heart className={cn('w-3.5 h-3.5', trackStat?.liked && 'fill-current')} />
              </button>
              <button
                type="button"
                onClick={() => dislikeTrack(currentTrack)}
                aria-label="Không hợp mood này"
                title="Không hợp mood này"
                className="p-1.5 rounded-md bg-black/60 border border-white/15 text-[#A6B2C6] hover:text-amber-300"
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => startTrackRadio(currentTrack)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-black/60 border border-white/15 text-[10px] font-medium text-[#F5B841] hover:bg-black/80"
              >
                <Radio className="w-3 h-3" aria-hidden="true" />
                <span>Radio</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Mode 2: Retro Tape Info, AI Reasons & Up-Next Queue */
        <div className="p-3.5 space-y-3.5 flex-1">
          <div className="flex flex-col sm:flex-row items-start gap-3.5 p-3 rounded-xl bg-[#131C2B] border border-white/10">
            <div className="relative shrink-0">
              <Artwork
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                region={currentTrack.region}
                size="lg"
              />
              {isPlaying && (
                <span
                  className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#0E1624] border border-[#F5B841] flex items-center justify-center"
                  aria-hidden="true"
                >
                  <Disc3 className="w-3.5 h-3.5 text-[#F5B841] animate-reel-spin" />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                {currentTrack.title}
              </h2>
              {currentTrack.altTitle && (
                <div className="text-[11px] text-[#6C788E]">{currentTrack.altTitle}</div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className={cn('px-1.5 py-0.5 rounded border font-medium', vocalMeta.badgeClass)}>
                  {vocalMeta.label}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded bg-white/5 font-medium"
                  style={{ color: regionColor }}
                >
                  {currentTrack.region}
                </span>
                <span className="text-[#A6B2C6]">
                  {CONTEXT_LABELS_VI[currentTrack.context]} • {MOOD_MAP[currentTrack.primaryMood].name}
                </span>
              </div>

              {activeScored && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {activeScored.reasons.map((r) => (
                    <span
                      key={r}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#49A5E8]/15 text-[#BEE4FF] border border-[#49A5E8]/30"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] p-3 rounded-xl bg-[#131C2B] border border-white/10">
            <div>
              <span className="text-[#6C788E]">Album: </span>
              <span className="text-white">{currentTrack.album}</span>
            </div>
            <div>
              <span className="text-[#6C788E]">Sáng tác: </span>
              <span className="text-white">{currentTrack.composers.join(', ')}</span>
            </div>
            {currentTrack.vocalists.length > 0 && (
              <div>
                <span className="text-[#6C788E]">Trình bày: </span>
                <span className="text-amber-200">{currentTrack.vocalists.join(', ')}</span>
              </div>
            )}
            {currentTrack.usageSummary && (
              <div className="sm:col-span-2 text-[#A6B2C6]">
                <span className="text-[#6C788E]">Trong game: </span>
                {currentTrack.usageSummary}
              </div>
            )}
            <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => startTrackRadio(currentTrack)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F5B841]/15 text-[#F5B841] border border-[#F5B841]/35 text-[11px] font-medium"
              >
                <Radio className="w-3 h-3" aria-hidden="true" />
                <span>Tạo Radio tương đồng</span>
              </button>
              {currentTrack.youtubeId && (
                <a
                  href={`https://www.youtube.com/watch?v=${currentTrack.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 text-[#A6B2C6] hover:text-white border border-white/10 text-[11px]"
                >
                  <span>Mở YouTube</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {currentTrack.spotifyId && (
                <a
                  href={`https://open.spotify.com/track/${currentTrack.spotifyId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 text-emerald-300 border border-white/10 text-[11px]"
                >
                  <span>Spotify</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {lastAdaptationNotice && (
            <div className="px-3 py-1.5 rounded-lg bg-[#58F29C]/12 border border-[#58F29C]/35 text-[11px] text-[#58F29C]">
              {lastAdaptationNotice}
            </div>
          )}

          {/* Queue list inside CRT */}
          <div className="space-y-1">
            <div className="font-mono-num text-[10px] text-[#6C788E] uppercase">
              TIẾP THEO TRONG BĂNG ({queue.length} BÀI)
            </div>
            <div className="divide-y divide-white/[0.05] rounded-xl bg-[#131C2B] border border-white/10 overflow-hidden">
              {queue.map((item, idx) => {
                const isCur = idx === queueIndex;
                return (
                  <button
                    key={`${item.track.id}-${idx}`}
                    type="button"
                    onClick={() => jumpToQueueIndex(idx)}
                    className={cn(
                      'w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                      isCur ? 'bg-[#49A5E8]/20' : 'hover:bg-white/[0.04]'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-[10px] text-[#6C788E] w-5">
                        {isCur ? '▶' : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={cn(
                            'text-xs font-medium truncate',
                            isCur ? 'text-[#F5B841]' : 'text-white'
                          )}
                        >
                          {item.track.title}
                        </div>
                        <div className="text-[10px] text-[#A6B2C6] truncate">
                          {VOCAL_TYPE_META[item.track.vocalType].shortLabel} • {item.track.region} •{' '}
                          {item.matchPercent}%
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#6C788E] shrink-0">
                      {formatDuration(item.track.durationSec)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
