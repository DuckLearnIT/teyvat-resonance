import { useEffect, useRef } from "react";
import {
  type HoverHint,
  type MvViewportRect,
  RoomEngine,
} from "../scene/engine";

interface Props {
  onEngine: (engine: RoomEngine | null) => void;
  onScale: (u: number) => void;
  onReady: () => void;
  onHoverHint: (hint: HoverHint | null) => void;
  onMvViewport: (rect: MvViewportRect) => void;
  onPowerSaveChange: (ecoActive: boolean) => void;
  onExportJson: () => void;
  onImportJson: () => void;
}

/** Hosts the interactive Three.js WebGL room. */
export function RetroRoom({
  onEngine,
  onScale,
  onReady,
  onHoverHint,
  onMvViewport,
  onPowerSaveChange,
  onExportJson,
  onImportJson,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({
    onScale,
    onReady,
    onHoverHint,
    onMvViewport,
    onPowerSaveChange,
    onExportJson,
    onImportJson,
  });
  callbacks.current = {
    onScale,
    onReady,
    onHoverHint,
    onMvViewport,
    onPowerSaveChange,
    onExportJson,
    onImportJson,
  };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const engine = new RoomEngine(el, {
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onScale: (u) => callbacks.current.onScale(u),
      onReady: () => callbacks.current.onReady(),
      onHoverHint: (h) => callbacks.current.onHoverHint(h),
      onMvViewport: (r) => callbacks.current.onMvViewport(r),
      onPowerSaveChange: (eco) => callbacks.current.onPowerSaveChange(eco),
      onExportJson: () => callbacks.current.onExportJson(),
      onImportJson: () => callbacks.current.onImportJson(),
    });
    onEngine(engine);
    return () => {
      onEngine(null);
      engine.dispose();
    };
  }, [onEngine]);

  return <div ref={host} className="absolute inset-0" />;
}
