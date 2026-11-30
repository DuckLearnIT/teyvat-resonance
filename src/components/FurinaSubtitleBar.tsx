import { useEffect, useState } from "react";
import {
  furinaVoiceDirector,
  type ActiveVoicePlayback,
} from "../player/furinaVoiceDirector";
import { useAppStore } from "../store/useAppStore";

const ANIME_SUBTITLE_SHADOW = [
  "-1.5px -1.5px 0 #04080c",
  "1.5px -1.5px 0 #04080c",
  "-1.5px 1.5px 0 #04080c",
  "1.5px 1.5px 0 #04080c",
  "0 -1.8px 0 #04080c",
  "0 1.8px 0 #04080c",
  "-1.8px 0 0 #04080c",
  "1.8px 0 0 #04080c",
  "0 3px 10px rgba(0, 0, 0, 0.9)",
].join(", ");

/**
 * Frameless, cinema-grade anime subtitle synced phrase-by-phrase to Furina's Japanese voice.
 */
export function FurinaSubtitleBar() {
  const companionId = useAppStore((s) => s.settings.companionId ?? "furina");
  const [playback, setPlayback] = useState<ActiveVoicePlayback | null>(
    () => furinaVoiceDirector.currentPlayback,
  );
  const [cueText, setCueText] = useState<string>("");

  useEffect(() => {
    return furinaVoiceDirector.subscribe((next) => {
      setPlayback(next);
      if (!next) setCueText("");
    });
  }, []);

  useEffect(() => {
    if (!playback || companionId !== "furina") {
      setCueText("");
      return;
    }

    let rafId = 0;
    const syncCue = () => {
      const t = furinaVoiceDirector.getPlaybackSeconds();
      const cues = playback.line.cues;
      let nextText = "";
      if (cues.length > 0 && t >= cues[0].start && t <= cues[cues.length - 1].end + 0.15) {
        for (let i = cues.length - 1; i >= 0; i--) {
          if (t >= cues[i].start) {
            nextText = cues[i].text;
            break;
          }
        }
      }
      setCueText((prev) => (prev === nextText ? prev : nextText));
      rafId = requestAnimationFrame(syncCue);
    };
    syncCue();

    return () => cancelAnimationFrame(rafId);
  }, [playback, companionId]);

  if (!playback || companionId !== "furina" || !cueText) return null;

  return (
    <div
      data-anime-subtitle="furina"
      className="pointer-events-none fixed bottom-7 left-1/2 z-30 w-[92vw] max-w-[760px] -translate-x-1/2 px-4 text-center select-none"
    >
      <p
        style={{ textShadow: ANIME_SUBTITLE_SHADOW }}
        className="text-[14.5px] font-semibold leading-snug tracking-[0.015em] text-[#f8fcff] sm:text-[16px]"
      >
        {cueText}
      </p>
    </div>
  );
}
