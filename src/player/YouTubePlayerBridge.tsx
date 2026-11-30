import { type RefObject, useEffect, useRef, useState } from "react";
import { useAppStore } from "../store/useAppStore";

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
        },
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
  setPlaybackQuality?: (suggestedQuality: string) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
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
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export function YouTubePlayerBridge({
  viewportRef,
}: {
  viewportRef: RefObject<HTMLDivElement | null>;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const playingTimerRef = useRef<number | undefined>(undefined);

  const [streamPlaying, setStreamPlaying] = useState(false);
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== "undefined" && document.hidden,
  );

  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const tvBooted = useAppStore((s) => s.tvBooted);
  const tvChannel = useAppStore((s) => s.tvChannel);
  const tvPower = useAppStore((s) => s.tvPower);
  const playerVisualMode = useAppStore((s) => s.playerVisualMode);
  const volume = useAppStore((s) => s.settings.volume);
  const muted = useAppStore((s) => s.settings.muted);
  const seekTargetSec = useAppStore((s) => s.seekTargetSec);

  const setIsPlaying = useAppStore((s) => s.setIsPlaying);
  const setProgress = useAppStore((s) => s.setProgress);
  const clearSeekTarget = useAppStore((s) => s.clearSeekTarget);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const prevTrack = useAppStore((s) => s.prevTrack);
  const handleYoutubeError = useAppStore((s) => s.handleYoutubeError);

  useEffect(() => {
    setStreamPlaying(false);
  }, [currentTrack?.youtubeId]);

  useEffect(() => {
    const firstVideoId = currentTrack?.youtubeId;
    if (playerRef.current || !firstVideoId) return;

    let cancelled = false;
    ensureYouTubeApi().then(() => {
      if (cancelled || !hostRef.current || playerRef.current || !window.YT?.Player) return;

      const activeVideoId = useAppStore.getState().currentTrack?.youtubeId || firstVideoId;
      loadedVideoIdRef.current = activeVideoId;

      playerRef.current = new window.YT.Player(hostRef.current, {
        width: "100%",
        height: "100%",
        videoId: activeVideoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          cc_load_policy: 0,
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
            window.clearTimeout(playingTimerRef.current);
            if (e.data === PS.PLAYING) {
              consecutiveErrorsRef.current = 0;
              setIsPlaying(true);
              playingTimerRef.current = window.setTimeout(() => {
                setStreamPlaying(true);
              }, 420);
            } else if (e.data === PS.PAUSED) {
              setStreamPlaying(false);
              setIsPlaying(false);
            } else if (e.data === PS.BUFFERING || e.data === PS.CUED) {
              setStreamPlaying(false);
            } else if (e.data === PS.ENDED) {
              setStreamPlaying(false);
              nextTrack("auto_end");
            }
          },
          onError: () => {
            setStreamPlaying(false);
            const vid = useAppStore.getState().currentTrack?.youtubeId;
            consecutiveErrorsRef.current += 1;
            if (consecutiveErrorsRef.current >= 4) {
              setIsPlaying(false);
              useAppStore
                .getState()
                .pushToast("Không thể kết nối luồng YouTube. Vui lòng kiểm tra mạng.", "warn");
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

  useEffect(() => {
    const vid = currentTrack?.youtubeId ?? null;
    if (!readyRef.current || !playerRef.current || !vid) return;
    if (loadedVideoIdRef.current !== vid) {
      loadedVideoIdRef.current = vid;
      setStreamPlaying(false);
      if (isPlaying) {
        playerRef.current.loadVideoById(vid, 0);
      } else {
        playerRef.current.cueVideoById(vid, 0);
      }
    }
  }, [currentTrack?.id, currentTrack?.youtubeId, isPlaying]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !currentTrack?.youtubeId) return;
    const PS = window.YT?.PlayerState;
    const st = playerRef.current.getPlayerState?.();
    if (isPlaying && PS && st !== PS.PLAYING && st !== PS.BUFFERING) {
      playerRef.current.playVideo();
    } else if (!isPlaying && PS && st === PS.PLAYING) {
      setStreamPlaying(false);
      playerRef.current.pauseVideo();
    }
  }, [isPlaying, currentTrack?.youtubeId]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setVolume(volume);
    if (muted) playerRef.current.mute();
    else playerRef.current.unMute();
  }, [volume, muted]);

  useEffect(() => {
    if (seekTargetSec === null) return;
    if (readyRef.current && playerRef.current) {
      playerRef.current.seekTo(seekTargetSec, true);
    }
    clearSeekTarget();
  }, [seekTargetSec, clearSeekTarget]);

  const mvActuallyWatched =
    !tabHidden &&
    tvPower &&
    tvBooted &&
    tvChannel === "player" &&
    playerVisualMode === "video";

  // Lower YouTube video stream resolution when listening in background or non-MV channel to save GPU decode!
  useEffect(() => {
    const onVis = () => {
      const hidden = document.hidden;
      setTabHidden(hidden);
      if (!hidden && readyRef.current && playerRef.current) {
        const cur = playerRef.current.getCurrentTime?.() ?? 0;
        const dur = playerRef.current.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && cur >= 0) {
          setProgress(cur, Number.isFinite(dur) && dur > 0 ? dur : 0);
        }
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [setProgress]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    try {
      playerRef.current.setPlaybackQuality?.(mvActuallyWatched ? "default" : "small");
    } catch {
      // Ignore if unsupported
    }
  }, [mvActuallyWatched, currentTrack?.youtubeId]);

  // Zero-timer background mode: pause UI polling completely when tab is hidden!
  useEffect(() => {
    if (!isPlaying || tabHidden) return;
    let lastWholeSec = -1;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const p = playerRef.current;
      if (!readyRef.current || !p) return;
      const cur = p.getCurrentTime?.() ?? 0;
      const dur = p.getDuration?.() ?? 0;
      const whole = Math.floor(cur);
      if (Number.isFinite(cur) && cur >= 0 && whole !== lastWholeSec) {
        lastWholeSec = whole;
        setProgress(cur, Number.isFinite(dur) && dur > 0 ? dur : 0);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying, tabHidden, setProgress]);

  useEffect(() => {
    if (!currentTrack || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.vocalists[0] || currentTrack.composers[0] || "HOYO-MiX",
        album: `${currentTrack.album} (${currentTrack.region})`,
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: "600x600", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => setIsPlaying(true));
      navigator.mediaSession.setActionHandler("pause", () => setIsPlaying(false));
      navigator.mediaSession.setActionHandler("previoustrack", () => prevTrack());
      navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack("manual"));
    } catch {
      // Ignore unsupported browser MediaSession hooks
    }
  }, [currentTrack, isPlaying, nextTrack, prevTrack, setIsPlaying]);

  const showVhsDeckShield = !isPlaying || !streamPlaying;

  return (
    <div
      ref={viewportRef}
      style={{
        position: "absolute",
        left: "-9999px",
        top: "-9999px",
        width: "320px",
        height: "180px",
        opacity: 0,
        pointerEvents: "none",
        borderRadius: "3.5% / 5.5%",
      }}
      className="z-10 overflow-hidden bg-[#09131a] select-none"
    >
      {/* 16:9 Overscan Letterbox Clip: pushes YouTube's top title & bottom watermark outside overflow-hidden! */}
      <div
        style={{
          position: "absolute",
          left: "-2%",
          width: "104%",
          top: "-92px",
          height: "calc(100% + 184px)",
          pointerEvents: "none",
        }}
      >
        <div ref={hostRef} className="pointer-events-none h-full w-full" />
      </div>

      {/* Diegetic CRT VHS Shield when paused or tuning (only painted when MV is visible!) */}
      {mvActuallyWatched && (
        <>
          <div
            className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0b1822] transition-opacity duration-200 ${
              showVhsDeckShield ? "opacity-100" : "opacity-0"
            }`}
          >
            {currentTrack?.coverUrl && (
              <img
                src={currentTrack.coverUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-30"
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
              <div className="rounded border border-[#6ce0a6]/45 bg-[#09151d]/95 px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-[#6ce0a6]">
                {isPlaying
                  ? "▶ VHS HI-FI • ĐANG ĐỌC ĐẦU TỪ..."
                  : "❚❚ PAUSE • BẤM MÀN HÌNH ĐỂ PHÁT TIẾP"}
              </div>
              {currentTrack && (
                <p className="max-w-[85%] truncate text-sm font-extrabold text-[#e4f0f5] drop-shadow">
                  {currentTrack.title}
                </p>
              )}
            </div>
          </div>

          <div className="crt-mv-glass pointer-events-none absolute inset-0" />
        </>
      )}
    </div>
  );
}
