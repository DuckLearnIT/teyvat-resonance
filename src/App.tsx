import { useCallback, useEffect, useRef, useState } from "react";
import { Hud } from "./components/Hud";
import { RetroRoom } from "./components/RetroRoom";
import { YouTubePlayerBridge } from "./player/YouTubePlayerBridge";
import type { HoverHint, MvViewportRect, RoomEngine } from "./scene/engine";
import { useAppStore } from "./store/useAppStore";

export function App() {
  const initApp = useAppStore((s) => s.initApp);
  const tvPower = useAppStore((s) => s.tvPower);

  const engine = useRef<RoomEngine | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const mvViewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [ready, setReady] = useState(false);
  const [motion, setMotion] = useState(true);
  const [ecoGpu, setEcoGpu] = useState(false);
  const [hoverHint, setHoverHint] = useState<HoverHint | null>(null);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  const onEngine = useCallback((e: RoomEngine | null) => {
    engine.current = e;
  }, []);

  const onScale = useCallback((u: number) => {
    root.current?.style.setProperty("--u", u.toFixed(4));
  }, []);

  const onMvViewport = useCallback((rect: MvViewportRect) => {
    const el = mvViewportRef.current;
    if (!el) return;
    if (!rect.visible) {
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
      el.style.left = "-9999px";
      el.style.top = "-9999px";
      el.style.width = "1px";
      el.style.height = "1px";
      return;
    }
    el.style.left = `${rect.left.toFixed(1)}px`;
    el.style.top = `${rect.top.toFixed(1)}px`;
    el.style.width = `${rect.width.toFixed(1)}px`;
    el.style.height = `${rect.height.toFixed(1)}px`;
    el.style.opacity = "1";
    el.style.pointerEvents = "none";
  }, []);

  const handleExportJson = useCallback(async () => {
    const raw = await useAppStore.getState().exportUserData();
    const blob = new Blob([raw], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `teyvat-resonance-dna-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportJson = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handlePower = useCallback(() => {
    const e = engine.current;
    const st = useAppStore.getState();
    if (e) {
      const next = e.togglePower();
      if (st.tvPower !== next) st.toggleTvPower();
    } else {
      st.toggleTvPower();
    }
  }, []);

  const handlePlayPrompt = useCallback(() => {
    const e = engine.current;
    const st = useAppStore.getState();
    if (!st.tvPower) {
      handlePower();
      return;
    }
    if (!st.tvBooted) {
      e?.pressPlay();
      st.bootTvToMood();
      return;
    }
    if (st.currentTrack) {
      if (st.tvChannel !== "player") {
        st.setTvChannel("player");
      } else {
        st.togglePlayPause();
      }
    } else {
      e?.flicker();
      st.generateAndPlayMood();
    }
  }, [handlePower]);

  const handleGear = useCallback(() => {
    const st = useAppStore.getState();
    if (!st.tvPower) {
      handlePower();
    }
    if (!st.tvBooted || st.tvChannel !== "dna") {
      st.setTvChannel("dna");
    } else {
      setMotion((m) => {
        const next = engine.current?.setMotion(!m) ?? !m;
        st.showOsd(next ? "CAMERA PARALLAX: BẬT" : "CAMERA PARALLAX: TẮT");
        return next;
      });
    }
  }, [handlePower]);

  const handleMoodButton = useCallback(() => {
    const st = useAppStore.getState();
    if (!st.tvPower) handlePower();
    engine.current?.flicker();
    st.setTvChannel("mood");
  }, [handlePower]);

  const handleResyncMix = useCallback(() => {
    const st = useAppStore.getState();
    if (!st.tvPower) handlePower();
    engine.current?.resync();
    st.generateAndPlayMood();
  }, [handlePower]);

  const handleCompanionAction = useCallback(
    (kind: "pat" | "caress" | "wink" | "ahoge" | "pout") => {
      engine.current?.triggerCompanionAction(kind);
    },
    [],
  );

  const handlePlaySignatureSong = useCallback(() => {
    const st = useAppStore.getState();
    if (!st.tvPower) handlePower();
    if (!st.tvBooted) {
      engine.current?.pressPlay();
      st.bootTvToMood();
    }
    const vaguelette = st.tracks.find(
      (t) => Boolean(t.youtubeId) && t.title.toLowerCase().includes("vaguelette"),
    );
    if (vaguelette) {
      engine.current?.flicker();
      st.insertTapeAndPlayTrack(vaguelette);
    } else {
      st.generateAndPlayMood();
    }
  }, [handlePower]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const st = useAppStore.getState();
      if (ev.key === " ") {
        ev.preventDefault();
        if (!st.tvBooted) {
          handlePlayPrompt();
        } else {
          st.togglePlayPause();
        }
      } else if (ev.key === "Enter" && !st.tvBooted) {
        ev.preventDefault();
        handlePlayPrompt();
      } else if (ev.key === "/" || (ev.ctrlKey && ev.key.toLowerCase() === "k")) {
        ev.preventDefault();
        st.setTvChannel("library");
        st.setSearchInputOpen(true);
      } else if (ev.shiftKey && ev.key.toLowerCase() === "n") {
        ev.preventDefault();
        st.nextTrack("manual");
      } else if (ev.shiftKey && ev.key.toLowerCase() === "p") {
        ev.preventDefault();
        st.prevTrack();
      } else if (ev.key.toLowerCase() === "l" && st.currentTrack) {
        ev.preventDefault();
        st.toggleLike(st.currentTrack);
      } else if (ev.key.toLowerCase() === "m") {
        ev.preventDefault();
        st.toggleMute();
        st.showOsd(
          useAppStore.getState().settings.muted ? "TẮT TIẾNG: BẬT" : "TẮT TIẾNG: TẮT",
        );
      } else if (ev.key === "1") {
        st.setTvChannel("mood");
      } else if (ev.key === "2") {
        st.setTvChannel("player");
      } else if (ev.key === "3") {
        st.setTvChannel("library");
      } else if (ev.key === "4") {
        st.setTvChannel("dna");
      } else if (ev.key === "5") {
        st.setTvChannel("companion");
      } else if (ev.key === "Escape" && st.companionConfigOpen) {
        st.setCompanionConfigOpen(false);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handlePlayPrompt]);

  return (
    <div
      ref={root}
      className={`room fixed inset-0 overflow-hidden bg-[#0e1617] ${ready ? "is-ready" : ""} ${ecoGpu ? "is-eco" : ""}`}
    >
      <RetroRoom
        onEngine={onEngine}
        onScale={onScale}
        onReady={() => setReady(true)}
        onHoverHint={setHoverHint}
        onMvViewport={onMvViewport}
        onPowerSaveChange={setEcoGpu}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <YouTubePlayerBridge viewportRef={mvViewportRef} />

      <Hud
        on={tvPower}
        motion={motion}
        hoverHint={hoverHint}
        onPower={handlePower}
        onPlay={handlePlayPrompt}
        onSettings={handleGear}
        onNotice={handleMoodButton}
        onResync={handleResyncMix}
        onCompanionAction={handleCompanionAction}
        onPlaySignatureSong={handlePlaySignatureSong}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const raw = await file.text();
            await useAppStore.getState().importUserData(raw);
          } catch (err) {
            useAppStore
              .getState()
              .pushToast(
                err instanceof Error ? err.message : "File JSON không hợp lệ.",
                "warn",
              );
          } finally {
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}

export default App;
