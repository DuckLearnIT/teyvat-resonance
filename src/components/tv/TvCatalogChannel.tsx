import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowLeft,
  Disc3,
  Heart,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { MOODS, REGION_ACCENT_COLORS } from '../../engine/moods';
import { matchesVocalFilter } from '../../engine/recommender';
import { scoreTrack } from '../../engine/recommender';
import { useAppStore } from '../../store/useAppStore';
import type { Album, MoodId, VocalFilter } from '../../types/music';
import { cn, formatDuration, VOCAL_TYPE_META } from '../../utils/format';
import { Artwork } from '../common/Artwork';

type CatalogTab = 'tracks' | 'mixes' | 'albums' | 'saved';

export function TvCatalogChannel() {
  const tracks = useAppStore((s) => s.tracks);
  const albums = useAppStore((s) => s.albums);
  const regions = useAppStore((s) => s.regions);
  const autoMixes = useAppStore((s) => s.autoMixes);
  const savedPlaylists = useAppStore((s) => s.savedPlaylists);
  const tracksById = useAppStore((s) => s.tracksById);
  const trackStats = useAppStore((s) => s.tasteProfile.trackStats);
  const activeMood = useAppStore((s) => s.settings.activeMood);
  const discoveryDial = useAppStore((s) => s.settings.discoveryDial);
  const tasteProfile = useAppStore((s) => s.tasteProfile);

  const insertTapeAndPlayTrack = useAppStore((s) => s.insertTapeAndPlayTrack);
  const insertTapeAndPlayList = useAppStore((s) => s.insertTapeAndPlayList);
  const refreshAutoMixes = useAppStore((s) => s.refreshAutoMixes);
  const deleteSavedPlaylist = useAppStore((s) => s.deleteSavedPlaylist);
  const toggleLike = useAppStore((s) => s.toggleLike);

  const [tab, setTab] = useState<CatalogTab>('tracks');
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [vocalFilter, setVocalFilter] = useState<VocalFilter>('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [moodFilter, setMoodFilter] = useState<MoodId | 'all'>('all');

  const parentRef = useRef<HTMLDivElement | null>(null);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (!t.youtubeId) return false;
      if (!matchesVocalFilter(t, vocalFilter)) return false;
      if (regionFilter !== 'all' && t.region !== regionFilter) return false;
      if (moodFilter !== 'all' && !t.moods.includes(moodFilter)) return false;
      if (q) {
        const hay = `${t.title} ${t.altTitle ?? ''} ${t.album} ${t.region} ${t.vocalists.join(' ')} ${t.composers.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tracks, searchQuery, vocalFilter, regionFilter, moodFilter]);

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return albums.filter((a) => {
      if (regionFilter !== 'all' && a.primaryRegion !== regionFilter) return false;
      if (q && !`${a.title} ${a.primaryRegion}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [albums, searchQuery, regionFilter]);

  const selectedAlbumTracks = useMemo(() => {
    if (!selectedAlbum) return [];
    return tracks
      .filter((t) => t.albumId === selectedAlbum.id && Boolean(t.youtubeId))
      .sort((a, b) => a.disc - b.disc || a.trackNumber - b.trackNumber);
  }, [selectedAlbum, tracks]);

  const rowVirtualizer = useVirtualizer({
    count: filteredTracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const playAlbumFromIndex = (list: typeof filteredTracks, startIdx: number, label?: string) => {
    const scored = list.map((t) =>
      scoreTrack(t, { moodId: activeMood, discoveryDial }, tasteProfile)
    );
    insertTapeAndPlayList(scored, startIdx, label);
  };

  if (selectedAlbum) {
    return (
      <div className="h-full w-full flex flex-col bg-[#0E1624] p-3.5 overflow-y-auto crt-scroll space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedAlbum(null)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#182336] text-xs text-white border border-white/10"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Tất cả Album</span>
          </button>
          <button
            type="button"
            onClick={() => playAlbumFromIndex(selectedAlbumTracks, 0, selectedAlbum.title)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#F5B841] text-[#0E1624] font-display font-bold text-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>ĐÚT BĂNG ALBUM</span>
          </button>
        </div>

        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#131C2B] border border-white/10">
          <Artwork
            src={selectedAlbum.coverUrl}
            alt={selectedAlbum.title}
            region={selectedAlbum.primaryRegion}
            size="md"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-white truncate">
              {selectedAlbum.title}
            </div>
            <div className="text-[11px] text-[#A6B2C6]">
              {selectedAlbum.primaryRegion} • {selectedAlbumTracks.length} bài phát được
            </div>
          </div>
        </div>

        <div className="divide-y divide-white/[0.06] rounded-lg bg-[#131C2B] border border-white/10">
          {selectedAlbumTracks.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              onClick={() => playAlbumFromIndex(selectedAlbumTracks, idx, selectedAlbum.title)}
              className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.04]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {idx + 1}. {t.title}
                </div>
                <div className="text-[10px] text-[#A6B2C6]">
                  {VOCAL_TYPE_META[t.vocalType].shortLabel}
                </div>
              </div>
              <span className="font-mono-num text-[10px] text-[#6C788E]">
                {formatDuration(t.durationSec)}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#0E1624] text-[#F1F5F9]">
      {/* Terminal Top Header */}
      <div className="px-3.5 py-2.5 bg-[#162133] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="font-display text-xs font-bold tracking-wide text-[#49A5E8] uppercase">
          CH-03 • KHO BĂNG TEYVAT ({tracks.length} BÀI / {albums.length} ALBUM)
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ['tracks', `Băng (${filteredTracks.length})`],
              ['mixes', '5 Mix Tự Động'],
              ['albums', `Album (${filteredAlbums.length})`],
              ['saved', `Đã lưu (${savedPlaylists.length})`],
            ] as Array<[CatalogTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'px-2 py-1 rounded text-[10px] font-semibold transition-colors',
                tab === id
                  ? 'bg-[#49A5E8] text-[#0A111B]'
                  : 'bg-[#0E1624] text-[#A6B2C6] hover:text-white'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters for Tracks / Albums */}
      {(tab === 'tracks' || tab === 'albums') && (
        <div className="px-3.5 py-2 bg-[#111928] border-b border-white/10 space-y-2 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#6C788E] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="library-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên bài, ca sĩ, album..."
                className="w-full pl-8 pr-7 py-1.5 rounded bg-[#0A101B] border border-white/15 text-xs text-white placeholder:text-[#6C788E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6C788E] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              aria-label="Lọc vùng đất"
              className="px-2 py-1.5 rounded bg-[#0A101B] border border-white/15 text-[11px] text-white"
            >
              <option value="all">Mọi vùng đất</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            {tab === 'tracks' && (
              <select
                value={moodFilter}
                onChange={(e) => setMoodFilter(e.target.value as MoodId | 'all')}
                aria-label="Lọc mood"
                className="px-2 py-1.5 rounded bg-[#0A101B] border border-white/15 text-[11px] text-white"
              >
                <option value="all">Mọi mood</option>
                {MOODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {tab === 'tracks' && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['all', 'Tất cả'],
                  ['vocal', 'Có lời'],
                  ['lyrical', 'Ca khúc'],
                  ['choral', 'Hợp xướng'],
                  ['instrumental', 'Không lời'],
                ] as Array<[VocalFilter, string]>
              ).map(([vf, lbl]) => (
                <button
                  key={vf}
                  type="button"
                  aria-pressed={vocalFilter === vf}
                  onClick={() => setVocalFilter(vf)}
                  className={cn(
                    'px-2 py-0.5 rounded text-[10px] font-medium border',
                    vocalFilter === vf
                      ? 'bg-[#F5B841]/20 border-[#F5B841] text-[#F5B841]'
                      : 'border-white/10 text-[#A6B2C6] hover:text-white'
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Body */}
      {tab === 'tracks' && (
        <div
          ref={parentRef}
          className="flex-1 overflow-y-auto crt-scroll px-2 py-1.5"
          role="region"
          aria-label="Danh sách bài hát Genshin Impact"
        >
          {filteredTracks.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#A6B2C6]">
              Không tìm thấy cuộn băng nào khớp bộ lọc.
            </div>
          ) : (
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((vRow) => {
                const track = filteredTracks[vRow.index];
                const vocalMeta = VOCAL_TYPE_META[track.vocalType];
                const regionColor = REGION_ACCENT_COLORS[track.region] ?? '#49A5E8';
                const liked = Boolean(trackStats[track.id]?.liked);
                return (
                  <div
                    key={track.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${vRow.size}px`,
                      transform: `translateY(${vRow.start}px)`,
                    }}
                    className="px-1 py-0.5"
                  >
                    <div className="h-full px-2.5 rounded-lg bg-[#131C2B]/90 hover:bg-[#1B283D] border border-white/[0.06] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => insertTapeAndPlayTrack(track)}
                        aria-label={`Phát ${track.title}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <Artwork
                          src={track.coverUrl}
                          alt={track.title}
                          region={track.region}
                          size="sm"
                          className="w-8 h-8 rounded"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white truncate">
                            {track.title}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] truncate">
                            <span className={cn('px-1 rounded border', vocalMeta.badgeClass)}>
                              {vocalMeta.shortLabel}
                            </span>
                            <span style={{ color: regionColor }}>{track.region}</span>
                            <span className="text-[#6C788E] truncate">• {track.album}</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleLike(track)}
                          aria-label={`Thích ${track.title}`}
                          className={cn(
                            'p-1 rounded',
                            liked ? 'text-rose-400' : 'text-[#6C788E] hover:text-rose-300'
                          )}
                        >
                          <Heart className={cn('w-3.5 h-3.5', liked && 'fill-current')} />
                        </button>
                        <span className="font-mono-num text-[10px] text-[#6C788E] w-9 text-right">
                          {formatDuration(track.durationSec)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'mixes' && (
        <div className="flex-1 overflow-y-auto crt-scroll p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#A6B2C6]">
              5 cuộn băng tổng hợp tự động theo hành vi nghe của bạn
            </span>
            <button
              type="button"
              onClick={refreshAutoMixes}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182438] text-[11px] text-[#49A5E8] border border-white/10"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Làm mới</span>
            </button>
          </div>
          {autoMixes.map((mix) => (
            <div
              key={mix.id}
              className="p-3 rounded-lg bg-[#131C2B] border border-white/10 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded bg-[#49A5E8]/15 border border-[#49A5E8]/35 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#49A5E8]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{mix.title}</div>
                  <div className="text-[10px] text-[#A6B2C6] truncate">{mix.subtitle}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => insertTapeAndPlayList(mix.tracks, 0, mix.title)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#F5B841] text-[#0E1624] font-display font-bold text-[11px] shrink-0"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>ĐÚT BĂNG</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'albums' && (
        <div className="flex-1 overflow-y-auto crt-scroll p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {filteredAlbums.map((alb) => (
            <button
              key={alb.id}
              type="button"
              onClick={() => setSelectedAlbum(alb)}
              className="text-left p-2.5 rounded-lg bg-[#131C2B] hover:bg-[#1B283D] border border-white/10 flex flex-col gap-2"
            >
              <Artwork
                src={alb.coverUrl}
                alt={alb.title}
                region={alb.primaryRegion}
                size="xl"
                className="rounded-md"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white line-clamp-2 leading-tight">
                  {alb.title}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#A6B2C6] mt-1">
                  <Disc3 className="w-3 h-3 text-[#49A5E8] shrink-0" />
                  <span className="truncate">{alb.primaryRegion}</span>
                  <span className="font-mono-num text-[#6C788E]">({alb.trackCount})</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {tab === 'saved' && (
        <div className="flex-1 overflow-y-auto crt-scroll p-3 space-y-2.5">
          {savedPlaylists.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#A6B2C6]">
              Chưa có băng nào được lưu. Bấm &quot;Lưu băng&quot; ở CH-01 để lưu danh sách mood yêu thích!
            </div>
          ) : (
            savedPlaylists.map((pl) => {
              const resolved = pl.trackIds
                .map((id) => tracksById[id])
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <div
                  key={pl.id}
                  className="p-3 rounded-lg bg-[#131C2B] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{pl.title}</div>
                    <div className="text-[10px] text-[#A6B2C6]">
                      {resolved.length} bài • {new Date(pl.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => playAlbumFromIndex(resolved, 0, pl.title)}
                      disabled={!resolved.length}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#F5B841] text-[#0E1624] font-display font-bold text-[11px]"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Phát</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedPlaylist(pl.id)}
                      aria-label={`Xóa ${pl.title}`}
                      className="p-1.5 rounded bg-white/5 text-[#6C788E] hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
