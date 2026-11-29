import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../utils/format';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export function YouTubePlayerBridge({ visible }: { visible: boolean }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const consecutiveErrorsRef = useRef(0);

  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const volume = useAppStore((s) => s.settings.volume);
  const muted = useAppStore((s) => s.settings.muted);
  const seekTargetSec = useAppStore((s) => s.seekTargetSec);

  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const setProgress = useAppStore((s) => s.setProgress);
  const clearSeekTarget = useAppStore((s) => s.clearSeekTarget);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const prevTrack = useAppStore((s) => s.prevTrack);
  const handleYoutubeError = useAppStore((s) => s.handleYoutubeError);

  // Initialize YT.Player once a valid youtubeId is available and keep mounted forever
  useEffect(() => {
    const firstVideoId = currentTrack?.youtubeId;
    if (playerRef.current || !firstVideoId) return;

    let cancelled = false;
    ensureYouTubeApi().then(() => {
      if (cancelled || !hostRef.current || playerRef.current || !window.YT?.Player) return;

      const activeVideoId = useAppStore.getState().currentTrack?.youtubeId || firstVideoId;
      loadedVideoIdRef.current = activeVideoId;

      playerRef.current = new window.YT.Player(hostRef.current, {
        width: '100%',
        height: '100%',
        videoId: activeVideoId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            readyRef.current = true;
            const st = useAppStore.getState();
            e.target.setVolume(st.settings.volume);
            if (st.settings.muted) e.target.mute();
            else e.target.unMute();
            if (st.isPlaying && st.currentTrack?.youtubeId) {
              e.target.loadVideoById(st.currentTrack.youtubeId);
              loadedVideoIdRef.current = st.currentTrack.youtubeId;
            }
          },
          onStateChange: (e) => {
            const PS = window.YT?.PlayerState;
            if (!PS) return;
            if (e.data === PS.PLAYING) {
              consecutiveErrorsRef.current = 0;
              setIsPlaying(true);
            } else if (e.data === PS.PAUSED) {
              setIsPlaying(false);
            } else if (e.data === PS.ENDED) {
              nextTrack('auto_end');
            }
          },
          onError: () => {
            const vid = useAppStore.getState().currentTrack?.youtubeId;
            consecutiveErrorsRef.current += 1;
            if (consecutiveErrorsRef.current >= 4) {
              setIsPlaying(false);
              useAppStore
                .getState()
                .pushToast('Không thể kết nối luồng YouTube. Vui lòng kiểm tra mạng.', 'warn');
              return;
            }
            if (vid) {
              handleYoutubeError(vid);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.youtubeId, handleYoutubeError, nextTrack, setIsPlaying]);

  // Load new video ID whenever currentTrack changes
  useEffect(() => {
    const vid = currentTrack?.youtubeId ?? null;
    if (!readyRef.current || !playerRef.current || !vid) return;
    if (loadedVideoIdRef.current !== vid) {
      loadedVideoIdRef.current = vid;
      if (isPlaying) {
        playerRef.current.loadVideoById(vid, 0);
      } else {
        playerRef.current.cueVideoById(vid, 0);
      }
    }
  }, [currentTrack?.id, currentTrack?.youtubeId, isPlaying]);

  // Sync play / pause state
  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !currentTrack?.youtubeId) return;
    const PS = window.YT?.PlayerState;
    const st = playerRef.current.getPlayerState?.();
    if (isPlaying && PS && st !== PS.PLAYING && st !== PS.BUFFERING) {
      playerRef.current.playVideo();
    } else if (!isPlaying && PS && st === PS.PLAYING) {
      playerRef.current.pauseVideo();
    }
  }, [isPlaying, currentTrack?.youtubeId]);

  // Sync volume & mute
  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setVolume(volume);
    if (muted) playerRef.current.mute();
    else playerRef.current.unMute();
  }, [volume, muted]);

  // Sync manual seek requests
  useEffect(() => {
    if (seekTargetSec === null) return;
    if (readyRef.current && playerRef.current) {
      playerRef.current.seekTo(seekTargetSec, true);
    }
    clearSeekTarget();
  }, [seekTargetSec, clearSeekTarget]);

  // Progress ticker (250ms while playing)
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!readyRef.current || !p) return;
      const cur = p.getCurrentTime?.() ?? 0;
      const dur = p.getDuration?.() ?? 0;
      if (Number.isFinite(cur) && cur >= 0) {
        setProgress(cur, Number.isFinite(dur) && dur > 0 ? dur : 0);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isPlaying, setProgress]);

  // Browser Media Session integration (hardware media keys + OS now playing card)
  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist:
          currentTrack.vocalists[0] ||
          currentTrack.composers[0] ||
          'HOYO-MiX',
        album: `${currentTrack.album} (${currentTrack.region})`,
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: '600x600', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true));
      navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack('manual'));
    } catch {
      // Ignore unsupported browser MediaSession hooks
    }
  }, [currentTrack, isPlaying, nextTrack, prevTrack, setIsPlaying]);

  return (
    <div
      className={cn(
        'absolute inset-0 bg-black transition-opacity duration-300',
        visible
          ? 'opacity-100 z-10 pointer-events-auto'
          : 'opacity-0 z-0 pointer-events-none'
      )}
      aria-hidden={!visible}
    >
      <div ref={hostRef} className="w-full h-full" />
    </div>
  );
}
