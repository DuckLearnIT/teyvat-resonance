import { useEffect } from 'react';
import { Brain, Disc3, Library, Sparkles } from 'lucide-react';
import { MOOD_MAP, REGION_ACCENT_COLORS } from '../../engine/moods';
import { useAppStore } from '../../store/useAppStore';
import type { NavTab } from '../../types/music';
import { cn } from '../../utils/format';
import { PlayerBar } from '../player/PlayerBar';
import { QueueDrawer } from '../player/QueueDrawer';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'mood', label: 'Hôm Nay', sublabel: 'Mood & Check-in', icon: Sparkles },
  { id: 'mixes', label: 'Tự Động', sublabel: 'Playlist For You', icon: Disc3 },
  { id: 'library', label: 'Thư Viện', sublabel: 'Trọn bộ Teyvat', icon: Library },
  { id: 'dna', label: 'Taste DNA', sublabel: 'Thuật toán học gu', icon: Brain },
];

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const activeMood = useAppStore((s) => s.settings.activeMood);
  const currentTrack = useAppStore((s) => s.currentTrack);
  const tracksCount = useAppStore((s) => s.tracks.length);
  const confidence = useAppStore((s) => s.tasteProfile.confidence);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  const moodAccent = MOOD_MAP[activeMood].accentHex;
  const ambientColor =
    (currentTrack && REGION_ACCENT_COLORS[currentTrack.region]) || moodAccent;

  // Global keyboard shortcuts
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
        st.setActiveTab('library');
        setTimeout(() => {
          document.getElementById('library-search-input')?.focus();
        }, 60);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-[#0A0B14] text-[#F4F5F9] relative flex flex-col lg:flex-row">
      {/* Ambient Radial Aura */}
      <div
        className="fixed inset-0 pointer-events-none transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse 65% 45% at 65% 0%, ${ambientColor}1F 0%, transparent 65%), radial-gradient(ellipse 50% 35% at 10% 100%, ${moodAccent}14 0%, transparent 70%)`,
        }}
        aria-hidden="true"
      />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 z-20 bg-[#0D0F1D]/90 backdrop-blur-xl border-r border-white/[0.08] px-4 py-6 pb-28 justify-between">
        <div className="space-y-8">
          {/* Brand Emblem */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-[#E8C97E]/15 border border-[#E8C97E]/40 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
                <path
                  d="M16 3L19 13L29 16L19 19L16 29L13 19L3 16L13 13L16 3Z"
                  stroke="#E8C97E"
                  strokeWidth="1.8"
                  fill="#E8C97E33"
                />
                <circle cx="16" cy="16" r="2.5" fill="#E8C97E" />
              </svg>
            </div>
            <div>
              <div className="font-display font-semibold text-base text-white tracking-tight">
                Teyvat Resonance
              </div>
              <div className="text-[11px] text-[#A6AEC4]">HOYO-MiX Adaptive Audio</div>
            </div>
          </div>

          {/* Primary Nav */}
          <nav aria-label="Điều hướng chính" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-left transition-all',
                    active
                      ? 'bg-[#E8C97E]/15 text-[#F4DB9A] border border-[#E8C97E]/35 shadow-sm'
                      : 'text-[#A6AEC4] hover:text-white hover:bg-white/[0.05] border border-transparent'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4.5 h-4.5 shrink-0',
                      active ? 'text-[#E8C97E]' : 'text-[#707894]'
                    )}
                  />
                  <div>
                    <div className="text-sm font-medium leading-none">{item.label}</div>
                    <div className="text-[11px] opacity-70 mt-1">{item.sublabel}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Status */}
        <div className="space-y-3 px-2">
          <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#A6AEC4]">Thư viện Genshin</span>
              <span className="font-mono-num text-white font-medium">{tracksCount} bài</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#A6AEC4]">Học gu cá nhân</span>
              <span className="font-mono-num text-[#E8C97E] font-medium">
                {Math.round(confidence * 100)}%
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#707894] leading-relaxed px-1">
            Phím tắt: <kbd className="px-1 py-0.5 rounded bg-white/10 text-white">Space</kbd>{' '}
            Phát/Dừng • <kbd className="px-1 py-0.5 rounded bg-white/10 text-white">/</kbd> Tìm
            nhạc • <kbd className="px-1 py-0.5 rounded bg-white/10 text-white">L</kbd> Thích
          </div>
        </div>
      </aside>

      {/* Mobile Top Header & Tab Bar */}
      <header className="lg:hidden sticky top-0 z-20 celestial-glass border-b border-white/10 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#E8C97E]/15 border border-[#E8C97E]/40 flex items-center justify-center">
            <svg viewBox="0 0 32 32" className="w-4.5 h-4.5" fill="none" aria-hidden="true">
              <path
                d="M16 3L19 13L29 16L19 19L16 29L13 19L3 16L13 13L16 3Z"
                stroke="#E8C97E"
                strokeWidth="2"
                fill="#E8C97E33"
              />
            </svg>
          </div>
          <span className="font-display font-semibold text-sm text-white">
            Teyvat Resonance
          </span>
        </div>

        <nav aria-label="Menu di động" className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium',
                  active
                    ? 'bg-[#E8C97E] text-[#0A0B14]'
                    : 'text-[#A6AEC4] hover:text-white hover:bg-white/5'
                )}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 relative z-10 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-40 lg:pb-28">
          {children}
        </div>
      </main>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
        >
          {toasts.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => dismissToast(t.id)}
              className={cn(
                'pointer-events-auto text-left px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-xl transition-all',
                t.tone === 'gold'
                  ? 'bg-[#1A1D33]/95 border-[#E8C97E]/50 text-[#F4DB9A]'
                  : t.tone === 'warn'
                    ? 'bg-amber-950/90 border-amber-400/40 text-amber-200'
                    : 'bg-[#121424]/95 border-white/15 text-[#F4F5F9]'
              )}
            >
              {t.message}
            </button>
          ))}
        </div>
      )}

      <QueueDrawer />
      <PlayerBar />
    </div>
  );
}
