import { useEffect } from 'react';
import { RandomPlayRoom } from './components/room/RandomPlayRoom';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initApp = useAppStore((s) => s.initApp);
  const isLoading = useAppStore((s) => s.isLoading);
  const loadError = useAppStore((s) => s.loadError);

  useEffect(() => {
    initApp();
  }, [initApp]);

  if (isLoading) {
    return (
      <div className="min-h-screen room-wall-bg flex items-center justify-center p-6">
        <div className="tv-chassis-shell rounded-2xl p-4 w-full max-w-md border border-white/15">
          <div className="rounded-xl bg-[#09121C] p-8 text-center space-y-3 border border-[#49A5E8]/30">
            <div className="font-mono-num text-xs text-[#58F29C] animate-pulse">
              BOOTING CRT-98 • LOADING 1,989 VHS TAPES...
            </div>
            <div className="font-display text-lg font-bold text-white">
              Đang khởi động phòng nghe nhạc Teyvat...
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen room-wall-bg flex items-center justify-center p-6">
        <div className="tv-chassis-shell rounded-2xl p-6 max-w-md text-center space-y-2 border border-rose-500/40">
          <h1 className="font-display text-lg font-bold text-rose-300">
            NO SIGNAL — KHÔNG THỂ ĐỌC KHO BĂNG
          </h1>
          <p className="text-xs text-[#A6B2C6]">{loadError}</p>
        </div>
      </div>
    );
  }

  return <RandomPlayRoom />;
}

export default App;
