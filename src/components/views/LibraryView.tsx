import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowLeft, Disc3, LayoutGrid, List, Play, Search, X } from 'lucide-react';
import { MOODS } from '../../engine/moods';
import { matchesVocalFilter } from '../../engine/recommender';
import { useAppStore } from '../../store/useAppStore';
import type { Album, MoodId, TrackContext, VocalFilter } from '../../types/music';
import { cn, CONTEXT_LABELS_VI } from '../../utils/format';
import { Artwork } from '../common/Artwork';
import { TrackRow } from '../common/TrackRow';
import { VocalFilterBar } from '../common/VocalFilterBar';

export function LibraryView() {
  const tracks = useAppStore((s) => s.tracks);
  const albums = useAppStore((s) => s.albums);
  const regions = useAppStore((s) => s.regions);
  const playTrackList = useAppStore((s) => s.playTrackList);
  const playSingleTrack = useAppStore((s) => s.playSingleTrack);

  const [viewMode, setViewMode] = useState<'tracks' | 'albums'>('tracks');
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [vocalFilter, setVocalFilter] = useState<VocalFilter>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [moodFilter, setMoodFilter] = useState<MoodId | 'all'>('all');
  const [contextFilter, setContextFilter] = useState<TrackContext | 'all'>('all');
  const [playableOnly, setPlayableOnly] = useState(true);

  const parentRef = useRef<HTMLDivElement | null>(null);

  const vocalCounts = useMemo(() => {
    let vocal = 0;
    let lyrical = 0;
    let choral = 0;
    let instrumental = 0;
    for (const t of tracks) {
      if (t.vocalType === 'lyrical') {
        lyrical++;
        vocal++;
      } else if (t.vocalType === 'choral') {
        choral++;
        vocal++;
      } else {
        instrumental++;
      }
    }
    return { all: tracks.length, vocal, lyrical, choral, instrumental };
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (playableOnly && !t.youtubeId) return false;
      if (!matchesVocalFilter(t, vocalFilter)) return false;
      if (regionFilter !== 'all' && t.region !== regionFilter) return false;
      if (moodFilter !== 'all' && !t.moods.includes(moodFilter)) return false;
      if (contextFilter !== 'all' && t.context !== contextFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.altTitle ?? ''} ${t.album} ${t.region} ${t.vocalists.join(' ')} ${t.composers.join(' ')} ${t.usageSummary ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tracks, searchQuery, vocalFilter, regionFilter, moodFilter, contextFilter, playableOnly]);

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return albums.filter((a) => {
      if (regionFilter !== 'all' && a.primaryRegion !== regionFilter) return false;
      if (q) {
        const hay = `${a.title} ${a.primaryRegion} ${a.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [albums, searchQuery, regionFilter]);

  const selectedAlbumTracks = useMemo(() => {
    if (!selectedAlbum) return [];
    return tracks
      .filter((t) => t.albumId === selectedAlbum.id)
      .sort((a, b) => a.disc - b.disc || a.trackNumber - b.trackNumber);
  }, [selectedAlbum, tracks]);

  const rowVirtualizer = useVirtualizer({
    count: filteredTracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 68,
    overscan: 10,
  });

  if (selectedAlbum) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedAlbum(null)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-[#F4F5F9] border border-white/10"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại thư viện Album</span>
        </button>

        <div className="celestial-card rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <Artwork
            src={selectedAlbum.coverUrl}
            alt={selectedAlbum.title}
            region={selectedAlbum.primaryRegion}
            className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl shadow-2xl"
          />
          <div className="space-y-2 flex-1">
            <span className="text-xs uppercase tracking-wider text-[#E8C97E] font-medium">
              {selectedAlbum.group} • {selectedAlbum.primaryRegion}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              {selectedAlbum.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#A6AEC4]">
              {selectedAlbum.releaseDate ? `Phát hành ${selectedAlbum.releaseDate} • ` : ''}
              {selectedAlbumTracks.length} bài ({selectedAlbum.vocalCount} có lời)
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => playTrackList(selectedAlbumTracks, 0)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] text-sm font-semibold"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Phát toàn bộ Album</span>
              </button>
            </div>
          </div>
        </div>

        <div className="celestial-card rounded-2xl p-2 sm:p-3 divide-y divide-white/[0.04]">
          {selectedAlbumTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              showAlbum={false}
              onPlay={() => playTrackList(selectedAlbumTracks, idx)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & View Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Kho Nhạc Teyvat Toàn Tập
          </h1>
          <p className="text-sm text-[#A6AEC4] mt-1">
            Toàn bộ{' '}
            <span className="font-mono-num text-white">{tracks.length}</span> bản nhạc trong{' '}
            <span className="font-mono-num text-white">{albums.length}</span> album/EP/Single
            của HOYO-MiX
          </p>
        </div>

        <div
          role="group"
          aria-label="Chế độ hiển thị thư viện"
          className="inline-flex p-1 rounded-xl bg-[#0E101E] border border-white/10"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'tracks'}
            onClick={() => setViewMode('tracks')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium',
              viewMode === 'tracks'
                ? 'bg-[#E8C97E] text-[#0A0B14]'
                : 'text-[#A6AEC4] hover:text-white'
            )}
          >
            <List className="w-4 h-4" aria-hidden="true" />
            <span>Bài hát ({filteredTracks.length})</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'albums'}
            onClick={() => setViewMode('albums')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium',
              viewMode === 'albums'
                ? 'bg-[#E8C97E] text-[#0A0B14]'
                : 'text-[#A6AEC4] hover:text-white'
            )}
          >
            <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            <span>Album ({filteredAlbums.length})</span>
          </button>
        </div>
      </div>

      {/* Search & Multi-Facet Filters */}
      <div className="celestial-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#707894] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="library-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên bài, ca sĩ (Cécilia Cara, Chrissy Costanza...), album, boss, khu vực..."
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#0E101E] border border-white/10 text-sm text-white placeholder:text-[#707894] focus:border-[#E8C97E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#707894] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              aria-label="Lọc theo vùng đất"
              className="px-3 py-2.5 rounded-xl bg-[#0E101E] border border-white/10 text-xs sm:text-sm text-[#F4F5F9]"
            >
              <option value="all">Tất cả vùng đất</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            {viewMode === 'tracks' && (
              <>
                <select
                  value={moodFilter}
                  onChange={(e) => setMoodFilter(e.target.value as MoodId | 'all')}
                  aria-label="Lọc theo tâm trạng"
                  className="px-3 py-2.5 rounded-xl bg-[#0E101E] border border-white/10 text-xs sm:text-sm text-[#F4F5F9]"
                >
                  <option value="all">Tất cả Mood</option>
                  {MOODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>

                <select
                  value={contextFilter}
                  onChange={(e) => setContextFilter(e.target.value as TrackContext | 'all')}
                  aria-label="Lọc theo bối cảnh"
                  className="px-3 py-2.5 rounded-xl bg-[#0E101E] border border-white/10 text-xs sm:text-sm text-[#F4F5F9]"
                >
                  <option value="all">Mọi bối cảnh</option>
                  {Object.entries(CONTEXT_LABELS_VI).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {viewMode === 'tracks' && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <VocalFilterBar
              value={vocalFilter}
              onChange={setVocalFilter}
              counts={vocalCounts}
              compact
            />

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#A6AEC4] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={playableOnly}
                  onChange={(e) => setPlayableOnly(e.target.checked)}
                  className="rounded border-white/20 bg-[#0E101E] accent-[#E8C97E]"
                />
                <span>Chỉ hiện bài có YouTube phát trực tiếp</span>
              </label>

              {filteredTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => playTrackList(filteredTracks.slice(0, 60), 0)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8C97E]/18 hover:bg-[#E8C97E]/28 text-[#F4DB9A] border border-[#E8C97E]/35 text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Phát danh sách lọc</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      {viewMode === 'tracks' ? (
        <div className="celestial-card rounded-2xl overflow-hidden">
          {filteredTracks.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#A6AEC4]">
              Không tìm thấy bản nhạc nào khớp bộ lọc.
            </div>
          ) : (
            <div
              ref={parentRef}
              className="h-[560px] overflow-y-auto px-2 py-2"
              role="region"
              aria-label="Danh sách bài hát Genshin Impact"
            >
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const track = filteredTracks[virtualRow.index];
                  return (
                    <div
                      key={track.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <TrackRow
                        track={track}
                        index={virtualRow.index}
                        compact
                        onPlay={() => playSingleTrack(track)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredAlbums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setSelectedAlbum(album)}
              className="celestial-card rounded-2xl p-3.5 text-left hover:border-[#E8C97E]/45 transition-all group flex flex-col gap-3"
            >
              <div className="relative w-full">
                <Artwork
                  src={album.coverUrl}
                  alt={album.title}
                  region={album.primaryRegion}
                  size="xl"
                />
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-[11px] font-mono-num text-[#E8C97E] backdrop-blur-sm">
                  {album.trackCount} bài
                </span>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-sm text-white line-clamp-2 group-hover:text-[#F4DB9A] transition-colors">
                  {album.title}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#A6AEC4]">
                  <Disc3 className="w-3 h-3 shrink-0 text-[#E8C97E]" aria-hidden="true" />
                  <span className="truncate">{album.primaryRegion}</span>
                  {album.releaseDate && (
                    <span className="text-[#707894] font-mono-num">
                      • {album.releaseDate.slice(0, 4)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
