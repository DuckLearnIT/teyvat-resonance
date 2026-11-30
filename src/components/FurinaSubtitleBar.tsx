import { useEffect, useState } from "react";
import {
  furinaVoiceDirector,
  type ActiveVoiceSubtitle,
} from "../player/furinaVoiceDirector";
import { useAppStore } from "../store/useAppStore";

/**
 * Compact, anime-style Vietnamese subtitle pill for Furina's Japanese voice lines.
 */
export function FurinaSubtitleBar() {
  const companionId = useAppStore((s) => s.settings.companionId ?? "furina");
  const [sub, setSub] = useState<ActiveVoiceSubtitle | null>(
    () => furinaVoiceDirector.currentSubtitle,
  );

  useEffect(() => {
    return furinaVoiceDirector.subscribe(setSub);
  }, []);

  if (!sub || companionId !== "furina") return null;

  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-30 flex w-[92vw] max-w-[540px] -translate-x-1/2 justify-center px-3">
      <div className="flex items-center gap-2.5 rounded-2xl border border-[#72c6ff]/30 bg-[#071118]/86 px-3.5 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.65)] backdrop-blur-md">
        {/* Tiny Hydro Voice Equalizer */}
        <span className="flex h-3.5 shrink-0 items-center gap-[2px]" aria-hidden="true">
          <span className="h-2 w-[2.5px] animate-pulse rounded-full bg-[#68c3ff]" />
          <span
            className="h-3.5 w-[2.5px] animate-pulse rounded-full bg-[#9ad9ff]"
            style={{ animationDelay: "120ms" }}
          />
          <span
            className="h-2.5 w-[2.5px] animate-pulse rounded-full bg-[#68c3ff]"
            style={{ animationDelay: "240ms" }}
          />
        </span>

        <p className="text-center text-[11.8px] font-medium leading-relaxed tracking-[0.01em] text-[#ebf6fc] sm:text-[12.5px]">
          <span className="mr-1.5 font-extrabold text-[#79c8ff]">Furina:</span>
          <span>“{sub.vi}”</span>
        </p>
      </div>
    </div>
  );
}
