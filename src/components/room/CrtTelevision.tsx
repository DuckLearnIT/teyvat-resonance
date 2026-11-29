import { MOOD_MAP } from '../../engine/moods';
import { YouTubePlayerBridge } from '../../player/YouTubePlayerBridge';
import { useAppStore } from '../../store/useAppStore';
import type { TvChannel, VocalFilter } from '../../types/music';
import { cn } from '../../utils/format';
import { TvCatalogChannel } from '../tv/TvCatalogChannel';
import { TvMoodChannel } from '../tv/TvMoodChannel';
import { TvPlayerChannel } from '../tv/TvPlayerChannel';
import { TvTasteDnaChannel } from '../tv/TvTasteDnaChannel';

const CHANNEL_BUTTONS: Array<{ id: TvChannel; code: string; label: string }> = [
  { id: 'mood', code: 'CH-01', label: 'Mood' },
  { id: 'player', code: 'CH-02', label: 'Phát nhạc' },
  { id: 'library', code: 'CH-03', label: 'Kho băng' },
  { id: 'dna', code: 'CH-04', label: 'Taste DNA' },
];

const CHANNEL_ANGLES: Record<TvChannel, number> = {
  mood: -55,
  player: -18,
  library: 22,
  dna: 60,
};

const VOCAL_ANGLES: Record<VocalFilter, number> = {
  all: -65,
  vocal: -32,
  lyrical: 0,
  choral: 32,
  instrumental: 65,
};

export function CrtTelevision() {
  const tvChannel = useAppStore((s) => s.tvChannel);
  const tvPower = useAppStore((s) => s.tvPower);
  const crtScanlines = useAppStore((s) => s.crtScanlines);
  const playerVisualMode = useAppStore((s) => s.playerVisualMode);
  const staticFlash = useAppStore((s) => s.staticFlash);
  const osdBanner = useAppStore((s) => s.osdBanner);
  const currentTrack = useAppStore((s) => s.currentTrack);
  const activeMood = useAppStore((s) => s.settings.activeMood);
  const vocalFilter = useAppStore((s) => s.settings.vocalFilter);
  const volume = useAppStore((s) => s.settings.volume);
  const muted = useAppStore((s) => s.settings.muted);

  const setTvChannel = useAppStore((s) => s.setTvChannel);
  const cycleTvChannel = useAppStore((s) => s.cycleTvChannel);
  const cycleVocalFilter = useAppStore((s) => s.cycleVocalFilter);
  const setVolume = useAppStore((s) => s.setVolume);

  const moodAccent = MOOD_MAP[activeMood].accentHex;
  const isYoutubeVisible =
    tvPower &&
    tvChannel === 'player' &&
    playerVisualMode === 'video' &&
    Boolean(currentTrack?.youtubeId);

  return (
    <div className="relative w-full tv-chassis-shell rounded-2xl p-3 sm:p-4 border border-white/12">
      {/* Subtle Ambient Glow leaking onto surrounding chassis */}
      <div
        className="absolute -inset-3 -z-10 rounded-3xl blur-2xl opacity-30 pointer-events-none transition-colors duration-500"
        style={{ backgroundColor: tvPower ? moodAccent : 'transparent' }}
        aria-hidden="true"
      />

      <div className="flex flex-col sm:flex-row gap-3 items-stretch">
        {/* Left/Center Curved CRT Glass Housing */}
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <div className="relative w-full h-[430px] sm:h-[460px] xl:h-[495px] rounded-[24px] bg-[#06090E] p-2 sm:p-2.5 border-2 border-[#0B0E14] shadow-[inset_0_4px_18px_rgba(0,0,0,0.95)] overflow-hidden">
            {/* Curved Screen Viewport */}
            <div className="relative w-full h-full rounded-[18px] overflow-hidden bg-[#080D15]">
              {/* Persistent YouTube Player inside CRT Glass */}
              <YouTubePlayerBridge visible={isYoutubeVisible} />

              {/* TV Power Off / Channel Screens */}
              {!tvPower ? (
                <div className="w-full h-full bg-[#040609] flex flex-col items-center justify-center text-center p-6 animate-crt-off">
                  <div className="w-2 h-2 rounded-full bg-white/60 shadow-[0_0_16px_#fff]" />
                </div>
              ) : (
                <div className="relative z-15 w-full h-full pointer-events-none">
                  <div
                    className={cn(
                      'w-full h-full',
                      isYoutubeVisible ? 'pointer-events-none' : 'pointer-events-auto'
                    )}
                  >
                    {tvChannel === 'mood' && <TvMoodChannel />}
                    {tvChannel === 'player' && <TvPlayerChannel />}
                    {tvChannel === 'library' && <TvCatalogChannel />}
                    {tvChannel === 'dna' && <TvTasteDnaChannel />}
                  </div>
                </div>
              )}

              {/* Green Retro OSD Corner Banner (never overlaps headers) */}
              {tvPower && osdBanner && (
                <div
                  className={cn(
                    'absolute z-30 px-2.5 py-1 rounded bg-[#050C08]/92 border border-[#58F29C]/55 font-mono-num text-[10px] sm:text-[11px] font-bold text-[#58F29C] tracking-wider shadow-lg pointer-events-none',
                    tvChannel === 'player' ? 'top-12 left-3' : 'bottom-2.5 right-3'
                  )}
                >
                  {osdBanner}
                </div>
              )}

              {/* Tracking Static Flash Overlay on tape insertion / channel switch */}
              {staticFlash && (
                <div
                  className="absolute inset-0 z-30 pointer-events-none animate-crt-static"
                  aria-hidden="true"
                />
              )}

              {/* Optional Toggleable CRT Scanlines */}
              {crtScanlines && (
                <div
                  className="absolute inset-0 z-30 pointer-events-none crt-scanlines opacity-55"
                  aria-hidden="true"
                />
              )}

              {/* Curved CRT Specular Glass Reflection */}
              <div
                className="absolute inset-0 z-30 pointer-events-none crt-glass-reflection rounded-[18px]"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Quick Push-Button Channel Selector Strip on Lower Bezel */}
          <nav
            aria-label="Kênh màn hình TV"
            className="flex flex-wrap items-center justify-between gap-2 px-1"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {CHANNEL_BUTTONS.map((ch) => {
                const active = tvChannel === ch.id && tvPower;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setTvChannel(ch.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-[11px] font-display font-bold tracking-wide border transition-all',
                      active
                        ? 'bg-[#49A5E8] text-[#0A111B] border-[#78C2FA] shadow-[0_0_12px_rgba(73,165,232,0.4)]'
                        : 'bg-[#14181F] text-[#A6B2C6] border-white/10 hover:text-white hover:bg-[#1E242E]'
                    )}
                  >
                    <span className="font-mono-num opacity-75 mr-1">{ch.code}</span>
                    <span>{ch.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-1.5 font-mono-num text-[10px] text-[#6C788E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#58F29C]" />
              <span>TEYVAT TRINITRON • CRT-98</span>
            </div>
          </nav>
        </div>

        {/* Right Hardware Control Column (matching reference TV photo!) */}
        <div className="hidden sm:flex flex-col justify-between items-center w-20 bg-[#15181F] rounded-xl p-2.5 border border-white/10 shadow-inner shrink-0">
          {/* Two Rotary Dials */}
          <div className="flex flex-col items-center gap-3 w-full">
            {/* Dial 1: Channel Selector */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={cycleTvChannel}
                title="Xoay núm chuyển kênh TV"
                aria-label="Núm xoay chuyển kênh TV"
                className="w-12 h-12 rounded-full bg-gradient-to-b from-[#343A45] to-[#1A1E25] border-2 border-[#0E1116] shadow-[0_4px_10px_rgba(0,0,0,0.7)] flex items-center justify-center relative hover:border-[#49A5E8]/60 transition-colors"
              >
                <span
                  className="w-1.5 h-5 rounded-full bg-[#E6EAF0] shadow transition-transform duration-200"
                  style={{ transform: `rotate(${CHANNEL_ANGLES[tvChannel]}deg)` }}
                />
              </button>
              <span className="font-mono-num text-[9px] text-[#A6B2C6] uppercase">KÊNH</span>
            </div>

            {/* Dial 2: Vocal Filter Selector */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={cycleVocalFilter}
                title="Xoay núm lọc Có lời / Không lời"
                aria-label="Núm xoay lọc nhạc có lời hoặc không lời"
                className="w-12 h-12 rounded-full bg-gradient-to-b from-[#343A45] to-[#1A1E25] border-2 border-[#0E1116] shadow-[0_4px_10px_rgba(0,0,0,0.7)] flex items-center justify-center relative hover:border-[#F5B841]/60 transition-colors"
              >
                <span
                  className="w-1.5 h-5 rounded-full bg-[#F5B841] shadow transition-transform duration-200"
                  style={{ transform: `rotate(${VOCAL_ANGLES[vocalFilter]}deg)` }}
                />
              </button>
              <span className="font-mono-num text-[9px] text-[#A6B2C6] uppercase">VOCAL</span>
            </div>
          </div>

          {/* Horizontal Louvered Speaker Grille */}
          <div className="w-full space-y-1.5 py-2" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="w-full h-1 rounded-full bg-[#0A0C10] border-b border-white/5" />
            ))}
          </div>

          {/* Vertical Volume Fader + RGB Bars matching reference TV */}
          <div className="w-full flex items-end justify-center gap-1.5 pt-1">
            {/* Tick scale */}
            <div className="flex flex-col justify-between h-24 py-1" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'block h-[1px] bg-[#6C788E]',
                    idx % 2 === 0 ? 'w-3' : 'w-1.5'
                  )}
                />
              ))}
            </div>

            {/* Interactive vertical volume slider */}
            <div className="relative h-24 w-4 flex items-center justify-center">
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => setVolume(parseInt(e.target.value, 10))}
                aria-label="Âm lượng TV"
                title={`Âm lượng: ${muted ? 0 : volume}%`}
                className="w-24 -rotate-90 origin-center accent-[#E6EAF0]"
              />
            </div>

            {/* Classic Red / Green / Blue vertical indicator bars */}
            <div className="flex items-end gap-0.5 h-24 py-1" aria-hidden="true">
              <span className="w-1 h-full rounded-full bg-[#E64D58]/75" />
              <span className="w-1 h-full rounded-full bg-[#4CCB7A]/75" />
              <span className="w-1 h-full rounded-full bg-[#49A5E8]/75" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
