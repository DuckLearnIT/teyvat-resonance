import { useEffect } from 'react';
import { AppShell } from './components/layout/AppShell';
import { AutoPlaylistsView } from './components/views/AutoPlaylistsView';
import { LibraryView } from './components/views/LibraryView';
import { MoodHubView } from './components/views/MoodHubView';
import { TasteDnaView } from './components/views/TasteDnaView';
import { YouTubePlayerBridge } from './player/YouTubePlayerBridge';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initApp = useAppStore((s) => s.initApp);
  const isLoading = useAppStore((s) => s.isLoading);
  const loadError = useAppStore((s) => s.loadError);
  const activeTab = useAppStore((s) => s.activeTab);

  useEffect(() => {
    initApp();
  }, [initApp]);

  return (
    <>
      <YouTubePlayerBridge />
      <AppShell>
        {isLoading ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E8C97E]/15 border border-[#E8C97E]/40 flex items-center justify-center animate-pulse">
              <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none" aria-hidden="true">
                <path
                  d="M16 3L19 13L29 16L19 19L16 29L13 19L3 16L13 13L16 3Z"
                  stroke="#E8C97E"
                  strokeWidth="1.8"
                  fill="#E8C97E33"
                />
              </svg>
            </div>
            <div className="space-y-1">
              <p className="font-display text-lg text-white">
                Đang tải thư viện âm nhạc Teyvat...
              </p>
              <p className="text-xs text-[#A6AEC4]">
                Đang đồng bộ ~1.989 bản nhạc &amp; hồ sơ Taste DNA trên trình duyệt
              </p>
            </div>
          </div>
        ) : loadError ? (
          <div className="celestial-card rounded-2xl p-8 text-center space-y-3">
            <h1 className="font-display text-xl text-rose-300">Không thể khởi tạo dữ liệu</h1>
            <p className="text-sm text-[#A6AEC4]">{loadError}</p>
          </div>
        ) : (
          <>
            {activeTab === 'mood' && <MoodHubView />}
            {activeTab === 'mixes' && <AutoPlaylistsView />}
            {activeTab === 'library' && <LibraryView />}
            {activeTab === 'dna' && <TasteDnaView />}
          </>
        )}
      </AppShell>
    </>
  );
}

export default App;
