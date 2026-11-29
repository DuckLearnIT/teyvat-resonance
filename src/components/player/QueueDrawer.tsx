import {
  ExternalLink,
  Music,
  Play,
  Radio,
  Sparkles,
  Trash2,
  Tv,
  X,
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

export function QueueDrawer() {
  const open = useAppStore((s) => s.queueDrawerOpen);
  const currentTrack = useAppStore((s) => s.currentTrack);
  const queue = useAppStore((s) => s.queue);
  const queueIndex = useAppStore((s) => s.queueIndex);
  const lastAdaptationNotice = useAppStore((s) => s.lastAdaptationNotice);
  const videoPeekOpen = useAppStore((s) => s.videoPeekOpen);

  const setQueueDrawerOpen = useAppStore((s) => s.setQueueDrawerOpen);
  const setVideoPeekOpen = useAppStore((s) => s.setVideoPeekOpen);
  const jumpToQueueIndex = useAppStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = useAppStore((s) => s.removeFromQueue);
  const startTrackRadio = useAppStore((s) => s.startTrackRadio);

  if (!open) return null;

  const activeScored = queue[queueIndex];
  const vocalMeta = currentTrack ? VOCAL_TYPE_META[currentTrack.vocalType] : null;
  const regionColor =
    (currentTrack && REGION_ACCENT_COLORS[currentTrack.region]) || '#E8C97E';

  return (
    <aside
      aria-label="Thông tin bài hát và hàng đợi phát nhạc"
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-[390px] bg-[#0E101E]/95 backdrop-blur-xl border-l border-white/10 flex flex-col shadow-2xl pb-24 lg:pb-20"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#E8C97E]" aria-hidden="true" />
          <h2 className="font-semibold text-sm text-white">
            Đang Phát &amp; Hàng Đợi Thích Nghi
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setQueueDrawerOpen(false)}
          aria-label="Đóng ngăn hàng đợi"
          className="p-1.5 rounded-lg text-[#A6AEC4] hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Current Track Detailed Card */}
        {currentTrack && (
          <section className="space-y-4">
            <div className="flex items-start gap-4">
              <Artwork
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                region={currentTrack.region}
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="font-display text-lg font-semibold text-white leading-snug">
                  {currentTrack.title}
                </h3>
                {currentTrack.altTitle && (
                  <div className="text-xs text-[#707894]">{currentTrack.altTitle}</div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {vocalMeta && (
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded border text-[11px] font-medium',
                        vocalMeta.badgeClass
                      )}
                    >
                      {vocalMeta.label}
                    </span>
                  )}
                  <span
                    className="px-2 py-0.5 rounded bg-white/5 text-[11px]"
                    style={{ color: regionColor }}
                  >
                    {currentTrack.region}
                  </span>
                </div>
              </div>
            </div>

            {activeScored && (
              <div className="p-3 rounded-xl bg-[#E8C97E]/10 border border-[#E8C97E]/25 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#F4DB9A] font-medium">Lý do thuật toán chọn</span>
                  <span className="font-mono-num text-[#E8C97E] font-semibold">
                    {activeScored.matchPercent}% hợp gu
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeScored.reasons.map((r) => (
                    <span
                      key={r}
                      className="text-[11px] px-2 py-0.5 rounded bg-black/30 text-[#F4F5F9]"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <dl className="grid grid-cols-1 gap-2 text-xs bg-white/[0.03] rounded-xl p-3.5 border border-white/[0.06]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#707894]">Album</dt>
                <dd className="text-[#F4F5F9] text-right">{currentTrack.album}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#707894]">Sáng tác</dt>
                <dd className="text-[#F4F5F9] text-right">
                  {currentTrack.composers.join(', ')}
                </dd>
              </div>
              {currentTrack.vocalists.length > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707894]">Giọng hát / Hợp xướng</dt>
                  <dd className="text-amber-200 text-right">
                    {currentTrack.vocalists.join(', ')}
                  </dd>
                </div>
              )}
              {currentTrack.instruments.length > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707894]">Nhạc cụ nổi bật</dt>
                  <dd className="text-[#A6AEC4] text-right">
                    {currentTrack.instruments.join(', ')}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-[#707894]">Bối cảnh</dt>
                <dd className="text-[#A6AEC4] text-right">
                  {CONTEXT_LABELS_VI[currentTrack.context]} •{' '}
                  {MOOD_MAP[currentTrack.primaryMood].name}
                </dd>
              </div>
              {currentTrack.usageSummary && (
                <div className="pt-1.5 border-t border-white/[0.06] text-[11px] text-[#A6AEC4]">
                  <span className="text-[#707894] block mb-0.5">Xuất hiện trong game:</span>
                  {currentTrack.usageSummary}
                </div>
              )}
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startTrackRadio(currentTrack)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E8C97E]/15 hover:bg-[#E8C97E]/25 text-xs font-medium text-[#F4DB9A] border border-[#E8C97E]/30"
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tạo Radio tương đồng</span>
              </button>

              <button
                type="button"
                onClick={() => setVideoPeekOpen(!videoPeekOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#F4F5F9] border border-white/10"
              >
                <Tv className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{videoPeekOpen ? 'Ẩn video' : 'Xem video gốc'}</span>
              </button>

              {currentTrack.youtubeId && (
                <a
                  href={`https://www.youtube.com/watch?v=${currentTrack.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#A6AEC4] hover:text-white border border-white/10"
                >
                  <span>YouTube</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}

              {currentTrack.spotifyId && (
                <a
                  href={`https://open.spotify.com/track/${currentTrack.spotifyId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-emerald-300 border border-white/10"
                >
                  <Music className="w-3 h-3" aria-hidden="true" />
                  <span>Spotify</span>
                </a>
              )}
            </div>
          </section>
        )}

        {/* Adaptive Queue List */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A6AEC4]">
              Tiếp theo trong hàng đợi ({queue.length})
            </h3>
          </div>

          {lastAdaptationNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-400/25 text-[11px] text-emerald-200">
              {lastAdaptationNotice}
            </div>
          )}

          <div className="space-y-1">
            {queue.map((item, idx) => {
              const isCur = idx === queueIndex;
              return (
                <div
                  key={`${item.track.id}-${idx}`}
                  className={cn(
                    'group flex items-center gap-2.5 p-2 rounded-xl border transition-colors',
                    isCur
                      ? 'bg-[#E8C97E]/15 border-[#E8C97E]/40'
                      : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => jumpToQueueIndex(idx)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <span className="w-5 text-center font-mono-num text-[11px] text-[#707894]">
                      {isCur ? (
                        <Play className="w-3.5 h-3.5 text-[#E8C97E] fill-current mx-auto" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <Artwork
                      src={item.track.coverUrl}
                      alt={item.track.title}
                      region={item.track.region}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          'text-xs font-medium truncate',
                          isCur ? 'text-[#F4DB9A]' : 'text-white'
                        )}
                      >
                        {item.track.title}
                      </div>
                      <div className="text-[10px] text-[#A6AEC4] truncate">
                        {VOCAL_TYPE_META[item.track.vocalType].shortLabel} •{' '}
                        {item.track.region} • {item.matchPercent}%
                      </div>
                    </div>
                  </button>

                  <span className="font-mono-num text-[11px] text-[#707894]">
                    {formatDuration(item.track.durationSec)}
                  </span>

                  {!isCur && (
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      aria-label={`Xóa ${item.track.title} khỏi hàng đợi`}
                      className="p-1.5 rounded-lg text-[#707894] hover:text-rose-300 opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}
