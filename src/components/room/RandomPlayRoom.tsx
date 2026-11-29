import { useEffect } from 'react';
import {
  Disc3,
  Power,
  RefreshCw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/format';
import { CrtTelevision } from './CrtTelevision';
import { VcrDeck } from './VcrDeck';
import { VhsTapeShelf } from './VhsTapeShelf';

export function RandomPlayRoom() {
  const isPlaying = useAppStore((s) => s.isPlaying);
  const tvPower = useAppStore((s) => s.tvPower);
  const tvChannel = useAppStore((s) => s.tvChannel);
  const sfxEnabled = useAppStore((s) => s.sfxEnabled);
  const insertingTape = useAppStore((s) => s.insertingTape);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  const toggleTvPower = useAppStore((s) => s.toggleTvPower);
  const setTvChannel = useAppStore((s) => s.setTvChannel);
  const toggleSfxEnabled = useAppStore((s) => s.toggleSfxEnabled);
  const toggleCrtScanlines = useAppStore((s) => s.toggleCrtScanlines);
  const generateAndPlayMood = useAppStore((s) => s.generateAndPlayMood);

  // Global keyboard shortcuts (ignored while typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const st = useAppStore.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        st.togglePlayPause();
      } else if (e.key === 'ArrowRight' && !e.shiftKey) {
        e.preventDefault();
        st.requestSeek(st.currentTime + 10);
      } else if (e.key === 'ArrowLeft' && !e.shiftKey) {
        e.preventDefault();
        st.requestSeek(Math.max(0, st.currentTime - 10));
      } else if (e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        st.nextTrack('manual');
      } else if (e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        st.prevTrack();
      } else if (e.key.toLowerCase() === 'l' && st.currentTrack) {
        e.preventDefault();
        st.toggleLike(st.currentTrack);
      } else if (e.key === '/') {
        e.preventDefault();
        st.setTvChannel('library');
        setTimeout(() => document.getElementById('library-search-input')?.focus(), 80);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen room-wall-bg relative flex flex-col justify-between overflow-x-hidden">
      {/* Subtle Retro Framed Wall Posters peeking behind TV top edge */}
      <div className="hidden lg:flex justify-center gap-6 pointer-events-none pt-5 -mb-12 px-8 opacity-80" aria-hidden="true">
        <div className="w-80 h-24 rounded-sm border-4 border-[#1B222E] bg-gradient-to-r from-[#2D507A] via-[#C6493E] to-[#E6B24F] shadow-xl flex items-start justify-center pt-2.5">
          <span className="font-display font-bold text-xs tracking-[0.28em] text-white/95 uppercase">
            TEYVAT SOUND ARCHIVE
          </span>
        </div>
        <div className="w-44 h-24 rounded-sm border-4 border-[#1B222E] bg-gradient-to-br from-[#2B3E52] to-[#111722] shadow-xl flex items-start justify-center pt-2.5">
          <span className="font-mono-num text-[10px] tracking-widest text-[#A6B2C6]">
            HOYO-MiX OST
          </span>
        </div>
      </div>

      {/* Main Studio Room Grid */}
      <main className="relative z-10 flex-1 w-full max-w-[1520px] mx-auto px-3 sm:px-6 pt-4 pb-20 lg:pb-10 flex items-end">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-end">
          {/* Left: 3-Tier VHS Tape Shelf + Studio Monitor Speaker */}
          <div className="order-2 lg:order-1 lg:col-span-3">
            <VhsTapeShelf />
          </div>

          {/* Center: Retro CRT TV + Stacked VCR Deck */}
          <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col items-center gap-2 relative">
            <CrtTelevision />

            {/* Two small TV rubber riser feet */}
            <div className="w-4/5 flex justify-between px-8 -my-1.5" aria-hidden="true">
              <span className="w-8 h-2 rounded-b bg-[#0E1117] border-x border-white/10" />
              <span className="w-8 h-2 rounded-b bg-[#0E1117] border-x border-white/10" />
            </div>

            <div className="w-full relative">
              <VcrDeck />

              {/* Animated Flying VHS Cartridge Inserting into VCR Slot */}
              {insertingTape && (
                <div
                  className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 z-40 w-52 h-10 rounded-md border-2 border-black/80 shadow-2xl flex items-center justify-between px-3 animate-vhs-insert"
                  style={{ backgroundColor: insertingTape.color }}
                  aria-hidden="true"
                >
                  <div className="min-w-0">
                    <div className="font-display text-[11px] font-bold text-[#0A101B] truncate">
                      {insertingTape.title}
                    </div>
                    <div className="text-[9px] text-black/80 truncate">
                      {insertingTape.vocalLabel} • {insertingTape.subtitle}
                    </div>
                  </div>
                  <Disc3 className="w-4 h-4 text-black/80 shrink-0" />
                </div>
              )}
            </div>
          </div>

          {/* Right: Warm Wood-Grain 3-Way Hi-Fi Bookshelf Speaker (Desktop) */}
          <aside
            aria-label="Loa gỗ phòng nghe nhạc"
            className="hidden lg:flex lg:order-3 lg:col-span-2 flex-col items-center justify-end gap-4"
          >
            <div className="w-full max-w-[196px] speaker-wood-cabinet rounded-xl p-4 border border-white/10 flex flex-col items-center gap-4">
              {/* Tweeter */}
              <div className="w-10 h-10 rounded-full bg-[#15181F] border border-white/15 flex items-center justify-center shadow-inner">
                <div className="w-3.5 h-3.5 rounded-full bg-[#363E4D]" />
              </div>

              {/* Mid-range */}
              <div
                className={cn(
                  'w-16 h-16 rounded-full bg-[#15181F] border-2 border-[#2E3440] flex items-center justify-center shadow-inner',
                  isPlaying && 'animate-woofer-beat'
                )}
              >
                <div className="w-6 h-6 rounded-full bg-[#2B313C]" />
              </div>

              {/* Bass Woofer */}
              <div
                className={cn(
                  'w-28 h-28 rounded-full bg-[#12151B] border-4 border-[#272D38] flex items-center justify-center shadow-[inset_0_4px_14px_rgba(0,0,0,0.9)]',
                  isPlaying && 'animate-woofer-beat'
                )}
              >
                <div className="w-11 h-11 rounded-full bg-[#242A34] border border-white/10" />
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Bottom Mahogany Wood Desk Surface */}
      <div
        className="h-14 sm:h-16 w-full desk-mahogany border-t border-white/10 relative z-0 -mt-12 lg:-mt-8"
        aria-hidden="true"
      />

      {/* Floating ZZZ-style Corner Hardware Buttons (Desktop desk corners) */}
      <div className="hidden lg:flex fixed bottom-3 left-3 z-30 items-center gap-2">
        <button
          type="button"
          onClick={toggleTvPower}
          aria-label="Bật hoặc tắt TV CRT"
          title="Nguồn TV CRT"
          className={cn(
            'w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center transition-all shadow-lg',
            tvPower
              ? 'bg-[#131B26]/85 border-[#58F29C]/50 text-[#58F29C]'
              : 'bg-black/75 border-white/20 text-[#6C788E]'
          )}
        >
          <Power className="w-4 h-4" />
        </button>
      </div>

      <div className="hidden lg:flex fixed bottom-3 right-3 z-30 items-center gap-2">
        <button
          type="button"
          onClick={() => setTvChannel(tvChannel === 'dna' ? 'mood' : 'dna')}
          aria-label="Mở màn hình Taste DNA"
          title="Cài đặt & Thuật toán Gu Nhạc (CH-04)"
          className={cn(
            'w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center transition-all shadow-lg',
            tvChannel === 'dna'
              ? 'bg-[#58F29C] border-[#58F29C] text-[#0A111B]'
              : 'bg-[#131B26]/85 border-white/20 text-[#E6EAF0] hover:border-[#49A5E8]'
          )}
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleSfxEnabled}
          aria-label={sfxEnabled ? 'Tắt tiếng cơ học đút băng' : 'Bật tiếng cơ học đút băng'}
          title={sfxEnabled ? 'Âm thanh cơ học VHS: Bật' : 'Âm thanh cơ học VHS: Tắt'}
          className="w-10 h-10 rounded-full bg-[#131B26]/85 border border-white/20 text-[#E6EAF0] hover:border-[#F5B841] backdrop-blur-md flex items-center justify-center shadow-lg"
        >
          {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#6C788E]" />}
        </button>

        <button
          type="button"
          onClick={toggleCrtScanlines}
          onDoubleClick={() => generateAndPlayMood()}
          aria-label="Bật tắt hiệu ứng sọc màn hình CRT"
          title="Hiệu ứng CRT Scanlines"
          className="w-10 h-10 rounded-full bg-[#131B26]/85 border border-white/20 text-[#E6EAF0] hover:border-[#49A5E8] backdrop-blur-md flex items-center justify-center shadow-lg"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-3 right-3 z-50 flex flex-col gap-2 max-w-xs pointer-events-none"
        >
          {toasts.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => dismissToast(t.id)}
              className={cn(
                'pointer-events-auto text-left px-3.5 py-2 rounded-lg border text-xs font-medium shadow-xl backdrop-blur-md',
                t.tone === 'gold'
                  ? 'bg-[#141D2D]/95 border-[#F5B841]/60 text-[#F5B841]'
                  : t.tone === 'warn'
                    ? 'bg-amber-950/90 border-amber-400/50 text-amber-200'
                    : 'bg-[#101622]/95 border-white/20 text-white'
              )}
            >
              {t.message}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
