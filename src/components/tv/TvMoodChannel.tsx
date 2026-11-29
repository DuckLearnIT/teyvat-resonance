import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  CloudMoon,
  Compass,
  Disc3,
  Feather,
  Flame,
  Mic2,
  MoonStar,
  Music2,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';
import {
  getCurrentTimeSlot,
  MOOD_MAP,
  MOODS,
  TIME_SLOT_CONFIG,
} from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import type { MoodId } from '../../types/music';
import { cn } from '../../utils/format';

const MOOD_ICONS: Record<MoodId, React.ComponentType<{ className?: string }>> = {
  chill: Wind,
  focus: BookOpen,
  melancholy: CloudMoon,
  epic: Flame,
  joyful: Sun,
  night: MoonStar,
  dramatic: Sparkles,
  dreamy: Feather,
};

export function TvMoodChannel() {
  const tracks = useAppStore((s) => s.tracks);
  const activeMood = useAppStore((s) => s.settings.activeMood);
  const vocalFilter = useAppStore((s) => s.settings.vocalFilter);
  const energyOffset = useAppStore((s) => s.settings.energyOffset);
  const discoveryDial = useAppStore((s) => s.settings.discoveryDial);
  const previewPlaylist = useAppStore((s) => s.previewMoodPlaylist);
  const tasteProfile = useAppStore((s) => s.tasteProfile);

  const setActiveMood = useAppStore((s) => s.setActiveMood);
  const setVocalFilter = useAppStore((s) => s.setVocalFilter);
  const setEnergyOffset = useAppStore((s) => s.setEnergyOffset);
  const setDiscoveryDial = useAppStore((s) => s.setDiscoveryDial);
  const generateAndPlayMood = useAppStore((s) => s.generateAndPlayMood);
  const savePlaylistFromTracks = useAppStore((s) => s.savePlaylistFromTracks);

  const [savedOk, setSavedOk] = useState(false);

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

  const timeSlot = getCurrentTimeSlot();
  const slotInfo = TIME_SLOT_CONFIG[timeSlot];
  const activeMoodDef = MOOD_MAP[activeMood];
  const isVocalActive = vocalFilter === 'vocal' || vocalFilter === 'lyrical' || vocalFilter === 'choral';

  const handleSave = async () => {
    if (!previewPlaylist?.tracks.length) return;
    await savePlaylistFromTracks(
      `${activeMoodDef.name} (${new Date().toLocaleDateString('vi-VN')})`,
      previewPlaylist.tracks.map((x) => x.track),
      activeMood,
      vocalFilter
    );
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 1800);
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#0E1624] text-[#F1F5F9] overflow-y-auto crt-scroll">
      {/* ZZZ-Inspired Blue & Cream Broadcast Signal Header */}
      <div className="bg-gradient-to-b from-[#3E94D6] to-[#2F75AD] px-4 py-3 border-b-2 border-[#16273B] shrink-0">
        <div className="flex items-center justify-between gap-2">
          {/* 3 Iconic Triangle Badges matching reference TV */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-6 h-6 rounded-md bg-[#E8EEF5] text-[#1A3552] flex items-center justify-center shadow-sm">
                <Mic2 className="w-3.5 h-3.5" />
              </span>
              <span className="w-6 h-6 rounded-md bg-[#12263C] text-[#F5B841] flex items-center justify-center shadow-sm">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="w-6 h-6 rounded-md bg-[#E8EEF5] text-[#1A3552] flex items-center justify-center shadow-sm">
                <Music2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <div>
              <div className="font-display text-xs sm:text-sm font-bold tracking-wider text-white uppercase leading-none">
                RANDOM PLAY • TEYVAT BROADCAST
              </div>
              <div className="font-mono-num text-[10px] text-[#DCEEFF] mt-0.5">
                {slotInfo.label.toUpperCase()} • {tracks.length} BĂNG SẴN SÀNG
              </div>
            </div>
          </div>

          <div className="px-2 py-1 rounded bg-[#0F1B2B]/80 border border-white/20 text-right shrink-0">
            <div className="font-mono-num text-[10px] text-[#58F29C] font-bold">
              AI GU NHẠC: {Math.round(tasteProfile.confidence * 100)}%
            </div>
            <div className="font-mono-num text-[9px] text-[#A6B2C6]">
              {tasteProfile.totalEvents} TÍN HIỆU
            </div>
          </div>
        </div>
      </div>

      {/* Main CRT Screen Body */}
      <div className="p-3.5 sm:p-4 space-y-3.5 flex-1">
        {/* 1. Mood Tiles on TV */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h1 className="font-display text-xs sm:text-sm font-bold tracking-wide text-[#E6EAF0] uppercase">
              CHỌN TÂM TRẠNG HÔM NAY TRÊN MÀN HÌNH
            </h1>
            <span
              className="font-mono-num text-[10px] px-2 py-0.5 rounded font-semibold"
              style={{
                backgroundColor: `${activeMoodDef.accentHex}24`,
                color: activeMoodDef.accentHex,
              }}
            >
              {activeMoodDef.name}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MOODS.map((mood) => {
              const Icon = MOOD_ICONS[mood.id];
              const selected = activeMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveMood(mood.id)}
                  className={cn(
                    'text-left p-2.5 rounded-lg border transition-all flex flex-col justify-between min-h-[68px]',
                    selected
                      ? 'bg-[#1D2D44] border-[#F5B841] shadow-[0_0_12px_rgba(245,184,65,0.22)]'
                      : 'bg-[#131C2B] border-white/10 hover:border-white/25 hover:bg-[#192538]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span style={{ color: mood.accentHex }}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    {selected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F5B841]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="mt-1.5">
                    <div className="font-display font-semibold text-[11px] sm:text-xs text-white leading-tight">
                      {mood.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Vocal 2-Tier Selector inside TV */}
        <div className="p-2.5 rounded-lg bg-[#131C2B] border border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#A6B2C6]">
              ĐỊNH DẠNG BĂNG NHẠC
            </span>
            <div role="group" aria-label="Bộ lọc Có lời và Không lời" className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={vocalFilter === 'all'}
                onClick={() => setVocalFilter('all')}
                className={cn(
                  'px-2.5 py-1 rounded text-[11px] font-semibold transition-colors',
                  vocalFilter === 'all'
                    ? 'bg-[#49A5E8] text-[#0B121D]'
                    : 'bg-[#1B2638] text-[#A6B2C6] hover:text-white'
                )}
              >
                Tất cả ({vocalCounts.all})
              </button>
              <button
                type="button"
                aria-pressed={isVocalActive}
                onClick={() => setVocalFilter(isVocalActive ? vocalFilter : 'vocal')}
                className={cn(
                  'px-2.5 py-1 rounded text-[11px] font-semibold transition-colors',
                  isVocalActive
                    ? 'bg-[#F5B841] text-[#0B121D]'
                    : 'bg-[#1B2638] text-[#A6B2C6] hover:text-white'
                )}
              >
                Nhạc có lời ({vocalCounts.vocal})
              </button>
              <button
                type="button"
                aria-pressed={vocalFilter === 'instrumental'}
                onClick={() => setVocalFilter('instrumental')}
                className={cn(
                  'px-2.5 py-1 rounded text-[11px] font-semibold transition-colors',
                  vocalFilter === 'instrumental'
                    ? 'bg-[#58F29C] text-[#0B121D]'
                    : 'bg-[#1B2638] text-[#A6B2C6] hover:text-white'
                )}
              >
                Không lời ({vocalCounts.instrumental})
              </button>
            </div>
          </div>

          {isVocalActive && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
              <span className="text-[10px] text-[#6C788E] font-mono-num">NHÁNH CÓ LỜI:</span>
              <button
                type="button"
                aria-pressed={vocalFilter === 'vocal'}
                onClick={() => setVocalFilter('vocal')}
                className={cn(
                  'px-2 py-0.5 rounded text-[10px] font-medium border',
                  vocalFilter === 'vocal'
                    ? 'bg-[#F5B841]/20 border-[#F5B841] text-[#F5B841]'
                    : 'border-white/10 text-[#A6B2C6] hover:text-white'
                )}
              >
                Cả hai ({vocalCounts.vocal})
              </button>
              <button
                type="button"
                aria-pressed={vocalFilter === 'lyrical'}
                onClick={() => setVocalFilter('lyrical')}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border',
                  vocalFilter === 'lyrical'
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'border-white/10 text-[#A6B2C6] hover:text-white'
                )}
              >
                <Mic2 className="w-3 h-3" aria-hidden="true" />
                <span>Ca khúc hát lời ({vocalCounts.lyrical})</span>
              </button>
              <button
                type="button"
                aria-pressed={vocalFilter === 'choral'}
                onClick={() => setVocalFilter('choral')}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border',
                  vocalFilter === 'choral'
                    ? 'bg-violet-400/20 border-violet-400 text-violet-200'
                    : 'border-white/10 text-[#A6B2C6] hover:text-white'
                )}
              >
                <Disc3 className="w-3 h-3" aria-hidden="true" />
                <span>Hợp xướng / Opera ({vocalCounts.choral})</span>
              </button>
            </div>
          )}
        </div>

        {/* 3. Energy & Discovery Dials */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-lg bg-[#131C2B] border border-white/10 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#A6B2C6]">
                <SlidersHorizontal className="w-3 h-3 text-[#49A5E8]" aria-hidden="true" />
                Nhịp năng lượng
              </span>
              <span className="font-mono-num text-[#F5B841]">
                {energyOffset > 0.05
                  ? `+${Math.round(energyOffset * 100)}%`
                  : energyOffset < -0.05
                    ? `${Math.round(energyOffset * 100)}%`
                    : 'Chuẩn'}
              </span>
            </div>
            <input
              type="range"
              min={-0.35}
              max={0.35}
              step={0.05}
              value={energyOffset}
              onChange={(e) => setEnergyOffset(parseFloat(e.target.value))}
              aria-label="Tinh chỉnh nhịp năng lượng"
              className="w-full retro-slider"
            />
          </div>

          <div className="p-2.5 rounded-lg bg-[#131C2B] border border-white/10 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#A6B2C6]">
                <Compass className="w-3 h-3 text-[#58F29C]" aria-hidden="true" />
                Độ khám phá bài mới
              </span>
              <span className="font-mono-num text-[#58F29C]">
                {Math.round(discoveryDial * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={discoveryDial}
              onChange={(e) => setDiscoveryDial(parseFloat(e.target.value))}
              aria-label="Điều chỉnh độ khám phá"
              className="w-full retro-slider"
            />
          </div>
        </div>

        {/* 4. Action Bar & Upcoming Preview Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => generateAndPlayMood()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5B841] hover:bg-[#FFC95C] text-[#0E1624] font-display font-bold text-xs tracking-wide shadow-md transition-transform active:scale-95"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>ĐÚT BĂNG MIX HÔM NAY ({previewPlaylist?.tracks.length ?? 0})</span>
            </button>

            <button
              type="button"
              onClick={() => generateAndPlayMood(slotInfo.defaultMood)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B273A] hover:bg-[#23334B] text-[#E6EAF0] border border-white/15 font-display text-xs font-semibold"
            >
              <MoonStar className="w-3.5 h-3.5 text-[#49A5E8]" aria-hidden="true" />
              <span>MIX {slotInfo.label.toUpperCase()}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#131C2B] hover:bg-[#1B273A] text-[#58F29C] border border-[#58F29C]/35 text-xs font-medium"
          >
            <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savedOk ? 'Đã lưu băng!' : 'Lưu băng'}</span>
          </button>
        </div>

        {/* Quick 3-Track Tape Preview inside CRT */}
        {previewPlaylist && previewPlaylist.tracks.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <div className="text-[10px] font-mono-num text-[#6C788E] mb-1.5">
              DỰ KIẾN TRONG CUỘN BĂNG ({previewPlaylist.title}):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {previewPlaylist.tracks.slice(0, 3).map((st, i) => (
                <button
                  key={st.track.id}
                  type="button"
                  onClick={() =>
                    useAppStore
                      .getState()
                      .insertTapeAndPlayList(previewPlaylist.tracks, i, previewPlaylist.title)
                  }
                  className="text-left px-2.5 py-1.5 rounded bg-[#131C2B] hover:bg-[#1C2A40] border border-white/[0.08] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-white truncate">
                      {st.track.title}
                    </div>
                    <div className="text-[10px] text-[#A6B2C6] truncate">
                      {st.track.region} • {st.matchPercent}%
                    </div>
                  </div>
                  <Play className="w-3 h-3 text-[#F5B841] shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
