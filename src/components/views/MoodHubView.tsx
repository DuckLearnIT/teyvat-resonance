import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  CloudMoon,
  Compass,
  Feather,
  Flame,
  MoonStar,
  Play,
  RefreshCw,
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
import { TrackRow } from '../common/TrackRow';
import { VocalFilterBar } from '../common/VocalFilterBar';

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

export function MoodHubView() {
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
  const refreshMoodPreview = useAppStore((s) => s.refreshMoodPreview);
  const generateAndPlayMood = useAppStore((s) => s.generateAndPlayMood);
  const playScoredList = useAppStore((s) => s.playScoredList);
  const savePlaylistFromTracks = useAppStore((s) => s.savePlaylistFromTracks);

  const [savedFeedback, setSavedFeedback] = useState(false);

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
    return {
      all: tracks.length,
      vocal,
      lyrical,
      choral,
      instrumental,
    };
  }, [tracks]);

  const timeSlot = getCurrentTimeSlot();
  const slotInfo = TIME_SLOT_CONFIG[timeSlot];
  const activeMoodDef = MOOD_MAP[activeMood];

  const handleSavePreview = async () => {
    if (!previewPlaylist?.tracks.length) return;
    await savePlaylistFromTracks(
      `${activeMoodDef.name} • ${new Date().toLocaleDateString('vi-VN')}`,
      previewPlaylist.tracks.map((s) => s.track),
      activeMood,
      vocalFilter
    );
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Hero Daily Check-in Header */}
      <section className="celestial-card rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            background: `radial-gradient(circle at 85% 15%, ${activeMoodDef.glowRgba}, transparent 60%)`,
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-[#E8C97E]">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {slotInfo.label} • Thuật toán đã học{' '}
                <strong className="font-mono-num">{tasteProfile.totalEvents}</strong> tín hiệu (
                {Math.round(tasteProfile.confidence * 100)}% cá nhân hóa)
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Hôm nay tâm trạng của bạn ở Teyvat thế nào?
            </h1>
            <p className="text-sm sm:text-base text-[#A6AEC4] leading-relaxed">
              Chọn cảm xúc và loại nhạc bạn muốn nghe từ kho{' '}
              <span className="font-mono-num text-[#F4F5F9]">{tracks.length}</span> bản nhạc
              chính thức của HOYO-MiX. Thuật toán sẽ tự cân bằng theo gu thưởng thức của riêng bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => generateAndPlayMood()}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] font-semibold text-sm shadow-lg transition-all active:scale-[0.99]"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Tạo &amp; Phát Playlist Hôm Nay</span>
            </button>

            <button
              type="button"
              onClick={() => generateAndPlayMood(slotInfo.defaultMood)}
              className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#F4F5F9] border border-white/10 text-sm font-medium transition-colors"
            >
              <MoonStar className="w-4 h-4 text-[#E8C97E]" aria-hidden="true" />
              <span>Mix nhanh {slotInfo.label}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Mood Grid (8 Moods) */}
      <section aria-labelledby="mood-grid-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 id="mood-grid-heading" className="text-lg font-semibold text-white">
              1. Chọn tâm trạng hôm nay
            </h2>
            <p className="text-xs text-[#A6AEC4]">
              Mỗi tâm trạng có vector 8 chiều riêng và tự thích nghi dần theo các bài bạn thích hoặc skip
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {MOODS.map((mood) => {
            const Icon = MOOD_ICONS[mood.id];
            const isSelected = activeMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveMood(mood.id)}
                className={cn(
                  'text-left p-4 rounded-2xl border transition-all duration-200 relative overflow-hidden flex flex-col justify-between min-h-[124px]',
                  isSelected
                    ? 'bg-[#1A1D33] border-[#E8C97E]/70 shadow-lg'
                    : 'bg-[#121424]/85 border-white/[0.08] hover:border-white/20 hover:bg-[#16192D]'
                )}
              >
                <div
                  className="absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl pointer-events-none transition-opacity"
                  style={{
                    backgroundColor: mood.accentHex,
                    opacity: isSelected ? 0.25 : 0.08,
                  }}
                  aria-hidden="true"
                />
                <div className="flex items-start justify-between gap-2 relative z-10">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/10"
                    style={{
                      backgroundColor: `${mood.accentHex}20`,
                      color: mood.accentHex,
                    }}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  {isSelected && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E8C97E]/20 text-[#F4DB9A] border border-[#E8C97E]/40">
                      Đang chọn
                    </span>
                  )}
                </div>

                <div className="mt-3 relative z-10">
                  <div className="font-semibold text-sm text-white">{mood.name}</div>
                  <div className="text-xs text-[#A6AEC4] mt-0.5 line-clamp-2">
                    {mood.tagline}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Vocal 2-Tier Selector + Tuning Dials */}
      <section className="celestial-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-white">
              2. Lọc theo Có lời / Không lời
            </h2>
            <VocalFilterBar
              value={vocalFilter}
              onChange={setVocalFilter}
              counts={vocalCounts}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 xl:min-w-[440px]">
            <div className="space-y-2 p-3.5 rounded-xl bg-[#0E101E] border border-white/[0.07]">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F4F5F9] shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#E8C97E]" aria-hidden="true" />
                  Nhịp năng lượng
                </span>
                <span className="font-mono-num text-[#E8C97E] text-right">
                  {energyOffset > 0.05
                    ? `+${Math.round(energyOffset * 100)}% Mạnh hơn`
                    : energyOffset < -0.05
                      ? `${Math.round(energyOffset * 100)}% Êm hơn`
                      : 'Chuẩn mood'}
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
                className="w-full celestial-slider"
              />
              <div className="flex justify-between text-[11px] text-[#707894]">
                <span>Êm dịu hơn</span>
                <span>Bùng nổ hơn</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#0E101E] border border-white/[0.07]">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F4F5F9]">
                  <Compass className="w-3.5 h-3.5 text-[#E8C97E]" aria-hidden="true" />
                  Độ khám phá (Discover)
                </span>
                <span className="font-mono-num text-[#E8C97E]">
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
                aria-label="Điều chỉnh tỷ lệ khám phá bài mới"
                className="w-full celestial-slider"
              />
              <div className="flex justify-between text-[11px] text-[#707894]">
                <span>Gu quen thuộc</span>
                <span>Khám phá bài mới</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Adaptive Preview */}
      <section aria-labelledby="preview-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="preview-heading" className="text-lg font-semibold text-white">
              {previewPlaylist?.title ?? 'Playlist Đề Xuất Hôm Nay'}
            </h2>
            <p className="text-xs text-[#A6AEC4]">
              {previewPlaylist?.subtitle ??
                'Đang tính toán đường cong cảm xúc phù hợp nhất cho bạn...'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshMoodPreview}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F4F5F9] border border-white/10"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trộn lại đề xuất</span>
            </button>
            <button
              type="button"
              onClick={handleSavePreview}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#E8C97E] border border-[#E8C97E]/30"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savedFeedback ? 'Đã lưu!' : 'Lưu playlist'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                previewPlaylist &&
                playScoredList(previewPlaylist.tracks, 0, previewPlaylist.title)
              }
              disabled={!previewPlaylist?.tracks.length}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E8C97E] hover:bg-[#F4DB9A] text-[#0A0B14] text-xs font-semibold disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Phát tất cả</span>
            </button>
          </div>
        </div>

        <div className="celestial-card rounded-2xl p-2 sm:p-3 divide-y divide-white/[0.04]">
          {previewPlaylist?.tracks.map((scored, idx) => (
            <TrackRow
              key={scored.track.id}
              track={scored.track}
              scored={scored}
              index={idx}
              showReasons
              onPlay={() =>
                playScoredList(previewPlaylist.tracks, idx, previewPlaylist.title)
              }
            />
          ))}
          {(!previewPlaylist || previewPlaylist.tracks.length === 0) && (
            <div className="py-12 text-center text-sm text-[#A6AEC4]">
              Không tìm thấy bài phù hợp với bộ lọc hiện tại. Hãy thử chọn bộ lọc rộng hơn.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
