import { useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Mic2,
  Music2,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MOOD_MAP } from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import type { GeneratedPlaylist, SavedPlaylist, Track } from '../../types/music';
import { cn, formatDuration } from '../../utils/format';
import { Artwork } from '../common/Artwork';
import { TrackRow } from '../common/TrackRow';

const MIX_ICONS: Record<GeneratedPlaylist['kind'], React.ComponentType<{ className?: string }>> = {
  daily_mood: Sparkles,
  discover: Compass,
  vocal_showcase: Mic2,
  instrumental_focus: Music2,
  time_slot: Clock,
  radio: Sparkles,
};

export function AutoPlaylistsView() {
  const autoMixes = useAppStore((s) => s.autoMixes);
  const savedPlaylists = useAppStore((s) => s.savedPlaylists);
  const tracksById = useAppStore((s) => s.tracksById);
  const refreshAutoMixes = useAppStore((s) => s.refreshAutoMixes);
  const playScoredList = useAppStore((s) => s.playScoredList);
  const playTrackList = useAppStore((s) => s.playTrackList);
  const savePlaylistFromTracks = useAppStore((s) => s.savePlaylistFromTracks);
  const deleteSavedPlaylist = useAppStore((s) => s.deleteSavedPlaylist);

  const [expandedId, setExpandedId] = useState<string | null>('pl-auto-discover');

  const resolveSavedTracks = (pl: SavedPlaylist): Track[] =>
    pl.trackIds.map((id) => tracksById[id]).filter((t): t is Track => Boolean(t));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Playlist Tự Động Dành Riêng Cho Bạn
          </h1>
          <p className="text-sm text-[#A6AEC4] mt-1">
            Tổng hợp tự động theo gu nhạc, thời điểm trong ngày và độ khám phá kiểu Spotify
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAutoMixes}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-[#F4F5F9]"
        >
          <RefreshCw className="w-4 h-4 text-[#E8C97E]" aria-hidden="true" />
          <span>Làm mới tất cả Mix</span>
        </button>
      </div>

      {/* 5 Adaptive Spotify-style Mixes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {autoMixes.map((mix) => {
          const Icon = MIX_ICONS[mix.kind];
          const moodDef = MOOD_MAP[mix.moodId];
          const totalDuration = mix.tracks.reduce(
            (sum, item) => sum + item.track.durationSec,
            0
          );
          const isExpanded = expandedId === mix.id;
          const coverTracks = mix.tracks.slice(0, 4);

          return (
            <div
              key={mix.id}
              className={cn(
                'celestial-card rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all',
                isExpanded && 'md:col-span-2 border-[#E8C97E]/40'
              )}
            >
              <div
                className={cn(
                  'flex flex-col gap-4',
                  isExpanded && 'lg:flex-row lg:items-center lg:justify-between'
                )}
              >
                <div className="flex items-start gap-4 min-w-0">
                  {/* 2x2 Mosaic Cover */}
                  <div className="w-16 h-16 rounded-xl overflow-hidden grid grid-cols-2 grid-rows-2 gap-0.5 bg-[#0A0B14] border border-white/10 shrink-0">
                    {coverTracks.map((st) => (
                      <Artwork
                        key={st.track.id}
                        src={st.track.coverUrl}
                        alt={st.track.title}
                        region={st.track.region}
                        className="w-full h-full rounded-none"
                      />
                    ))}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border mb-1.5"
                      style={{
                        color: moodDef.accentHex,
                        borderColor: `${moodDef.accentHex}45`,
                        backgroundColor: `${moodDef.accentHex}18`,
                      }}
                    >
                      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        {mix.tracks.length} bài • {Math.round(totalDuration / 60)} phút
                      </span>
                    </div>
                    <h2 className="font-semibold text-base text-white leading-snug">
                      {mix.title}
                    </h2>
                    <p className="text-xs text-[#A6AEC4] mt-1 line-clamp-2">
                      {mix.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => playScoredList(mix.tracks, 0, mix.title)}
                    disabled={!mix.tracks.length}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] text-xs font-semibold"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Phát Mix</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      savePlaylistFromTracks(
                        mix.title,
                        mix.tracks.map((x) => x.track),
                        mix.moodId,
                        mix.vocalFilter
                      )
                    }
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#A6AEC4] hover:text-[#E8C97E] border border-white/10"
                    aria-label={`Lưu ${mix.title}`}
                    title="Lưu vào bộ sưu tập"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : mix.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-[#A6AEC4] hover:text-white border border-white/10"
                  >
                    <span>{isExpanded ? 'Thu gọn' : 'Xem bài'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-3 border-t border-white/10 divide-y divide-white/[0.04] max-h-[420px] overflow-y-auto pr-1">
                  {mix.tracks.map((scored, idx) => (
                    <TrackRow
                      key={scored.track.id}
                      track={scored.track}
                      scored={scored}
                      index={idx}
                      showReasons
                      onPlay={() => playScoredList(mix.tracks, idx, mix.title)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Saved Playlists */}
      <section aria-labelledby="saved-playlists-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="saved-playlists-heading" className="text-lg font-semibold text-white">
              Bộ Sưu Tập Đã Lưu ({savedPlaylists.length})
            </h2>
            <p className="text-xs text-[#A6AEC4]">
              Các playlist bạn đã lưu bền vững trong trình duyệt (IndexedDB)
            </p>
          </div>
        </div>

        {savedPlaylists.length === 0 ? (
          <div className="celestial-card rounded-2xl p-8 text-center text-sm text-[#A6AEC4]">
            Bạn chưa lưu playlist nào. Nhấn nút <strong>Lưu playlist</strong> ở màn hình Hôm Nay hoặc trong các Mix tự động phía trên để lưu lại nghe dần!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedPlaylists.map((pl) => {
              const resolved = resolveSavedTracks(pl);
              const totalSec = resolved.reduce((acc, t) => acc + t.durationSec, 0);
              const isExpanded = expandedId === pl.id;
              return (
                <div
                  key={pl.id}
                  className={cn(
                    'celestial-card rounded-2xl p-4 space-y-3',
                    isExpanded && 'md:col-span-2'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Artwork
                        src={resolved[0]?.coverUrl}
                        alt={pl.title}
                        region={resolved[0]?.region}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-white truncate">
                          {pl.title}
                        </h3>
                        <p className="text-xs text-[#A6AEC4] truncate">
                          {resolved.length} bài • {formatDuration(totalSec)} •{' '}
                          {new Date(pl.createdAt).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => playTrackList(resolved, 0)}
                        disabled={!resolved.length}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] text-xs font-semibold"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>Phát</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : pl.id)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#A6AEC4] hover:text-white border border-white/10"
                        aria-label="Mở danh sách bài"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteSavedPlaylist(pl.id)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-[#707894] hover:text-rose-300 border border-white/10"
                        aria-label={`Xóa playlist ${pl.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-white/10 divide-y divide-white/[0.04] max-h-[340px] overflow-y-auto">
                      {resolved.map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          index={idx}
                          compact
                          onPlay={() => playTrackList(resolved, idx)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
