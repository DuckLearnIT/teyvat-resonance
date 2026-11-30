import { useEffect, useRef } from "react";
import type { HoverHint } from "../scene/engine";
import { useAppStore } from "../store/useAppStore";
import { VOCAL_TYPE_META } from "../utils/format";
import { CompanionTuningPanel } from "./CompanionTuningPanel";
import { FurinaSubtitleBar } from "./FurinaSubtitleBar";
import {
  CompanionGlyph,
  GearGlyph,
  HudButton,
  MegaphoneGlyph,
  PowerGlyph,
  SyncGlyph,
} from "./HudButton";

interface Props {
  on: boolean;
  motion: boolean;
  hoverHint: HoverHint | null;
  onPower: () => void;
  onPlay: () => void;
  onSettings: () => void;
  onNotice: () => void;
  onResync: () => void;
  onCompanionAction: (kind: "pat" | "caress" | "ahoge" | "pout") => void;
  onPlaySignatureSong: () => void;
}

/**
 * Screen-space game HUD overlay from Visual Recreation.zip, extended with
 * diegetic hover label for 3D VHS tapes/controls, live POV companion tuning, and Vietnamese IME search.
 */
export function Hud({
  on,
  motion,
  hoverHint,
  onPower,
  onPlay,
  onSettings,
  onNotice,
  onResync,
  onCompanionAction,
  onPlaySignatureSong,
}: Props) {
  const tvBooted = useAppStore((s) => s.tvBooted);
  const currentTrack = useAppStore((s) => s.currentTrack);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const searchInputOpen = useAppStore((s) => s.searchInputOpen);
  const libraryQuery = useAppStore((s) => s.libraryQuery);
  const setLibraryQuery = useAppStore((s) => s.setLibraryQuery);
  const setSearchInputOpen = useAppStore((s) => s.setSearchInputOpen);
  const companionConfigOpen = useAppStore((s) => s.companionConfigOpen);
  const setCompanionConfigOpen = useAppStore((s) => s.setCompanionConfigOpen);
  const toasts = useAppStore((s) => s.toasts);

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchInputOpen) {
      window.setTimeout(() => searchRef.current?.focus(), 20);
    }
  }, [searchInputOpen]);

  const u = (n: number) => `calc(var(--u) * ${n}px)`;

  const showPhysicalTooltip = hoverHint && hoverHint.kind !== "crt";
  const isHoldingTape =
    showPhysicalTooltip &&
    hoverHint.kind === "tape" &&
    Boolean(hoverHint.badge && !hoverHint.badge.includes("Cầm kéo"));
  const tipLeft = showPhysicalTooltip
    ? Math.min(
        Math.max(isHoldingTape ? hoverHint.clientX - 135 : hoverHint.clientX + 18, 16),
        window.innerWidth - 310,
      )
    : 0;
  const tipTop = showPhysicalTooltip
    ? Math.min(
        Math.max(isHoldingTape ? hoverHint.clientY - 124 : hoverHint.clientY - 28, 16),
        window.innerHeight - 110,
      )
    : 0;

  const bottomPrompt = !tvBooted
    ? "Press to Play"
    : currentTrack
      ? `${isPlaying ? "♫" : "❚❚"} ${currentTrack.title.length > 34 ? `${currentTrack.title.slice(0, 33)}…` : currentTrack.title} • ${VOCAL_TYPE_META[currentTrack.vocalType].shortLabel}`
      : "▶ Đút Băng Mix Hôm Nay";

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* 4 Authentic ZZZ Game HUD Buttons */}
      <HudButton
        label={on ? "Tắt nguồn TV" : "Bật nguồn TV"}
        pressed={on}
        onClick={onPower}
        style={{ left: u(76), bottom: u(68.5) }}
      >
        <PowerGlyph />
      </HudButton>

      <HudButton
        label="Tùy chỉnh POV Nhân vật & Tương tác cùng Vợ yêu Furina"
        pressed={companionConfigOpen}
        onClick={() => setCompanionConfigOpen(!companionConfigOpen)}
        style={{ left: u(76), bottom: u(180.5) }}
      >
        <CompanionGlyph />
      </HudButton>

      <CompanionTuningPanel
        onTriggerAction={onCompanionAction}
        onPlaySignatureSong={onPlaySignatureSong}
      />

      <FurinaSubtitleBar />

      <HudButton
        label="Thuật toán học gu AI Taste DNA & Chuyển động camera"
        pressed={motion}
        onClick={onSettings}
        style={{ right: u(88.5), bottom: u(294) }}
      >
        <GearGlyph />
      </HudButton>

      <HudButton
        label="Mở màn hình Chọn Mood trên TV (CH-01)"
        onClick={onNotice}
        style={{ right: u(88.5), bottom: u(180.5) }}
      >
        <MegaphoneGlyph />
      </HudButton>

      <HudButton
        label="Tạo mới & Đút băng Mix Mood hôm nay"
        onClick={onResync}
        style={{ right: u(88.5), bottom: u(68.5) }}
      >
        <SyncGlyph />
      </HudButton>

      {/* Center Deck Prompt (Title Boot Screen only — keeps 3D POV companion & VCR unobstructed once booted) */}
      {!tvBooted && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          className={`press-to-play pointer-events-auto absolute left-1/2 whitespace-nowrap ${on ? "" : "is-off"} is-boot`}
          style={{
            top: `calc(50% + var(--u) * 377.7px)`,
            fontSize: u(34.5),
          }}
        >
          {bottomPrompt}
        </button>
      )}

      {/* Diegetic 3D VHS Tape / Hardware Hover Label */}
      {showPhysicalTooltip && (
        <div
          style={{ left: `${tipLeft}px`, top: `${tipTop}px` }}
          className="pointer-events-none fixed z-30 max-w-[292px] rounded-lg border border-white/15 bg-[#0c1418]/96 px-3 py-2 shadow-2xl"
        >
          <div className="flex items-start gap-2.5">
            <span
              className="mt-0.5 h-8 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: hoverHint.accent || "#49A5E8" }}
            />
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-bold text-[#e6f0f4]">
                {hoverHint.title}
              </p>
              {hoverHint.subtitle && (
                <p className="truncate text-[11px] text-[#94aeb9]">{hoverHint.subtitle}</p>
              )}
              {hoverHint.badge && (
                <p
                  className="mt-0.5 truncate text-[10.5px] font-semibold"
                  style={{ color: hoverHint.accent || "#6ad09f" }}
                >
                  {hoverHint.badge}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Vietnamese IME Search Pill when searching CH-03 Kho Băng */}
      {searchInputOpen && (
        <div className="pointer-events-auto absolute top-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#65c998]/45 bg-[#0d1920]/98 px-4 py-2 shadow-2xl">
          <span className="text-xs font-bold text-[#65c998]">TÌM BĂNG:</span>
          <input
            ref={searchRef}
            type="text"
            value={libraryQuery}
            onChange={(e) => setLibraryQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") {
                setSearchInputOpen(false);
              }
            }}
            placeholder="Nhập tên bài, vùng đất, ca sĩ, Yu-Peng Chen..."
            className="w-64 bg-transparent text-xs font-medium text-[#e4eff4] outline-none placeholder:text-[#6e8a97] sm:w-80"
          />
          {libraryQuery && (
            <button
              type="button"
              onClick={() => setLibraryQuery("")}
              className="rounded px-1.5 py-0.5 text-[11px] font-bold text-[#94aeb9] hover:text-white"
            >
              Xóa
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchInputOpen(false)}
            className="rounded-full bg-[#d6a44a] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0e1c24]"
          >
            Xong
          </button>
        </div>
      )}

      {/* Subtle Toast Banner */}
      {toasts.length > 0 && !searchInputOpen && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {toasts.slice(-1).map((t) => (
            <div
              key={t.id}
              className="rounded-full border border-white/12 bg-[#0d181e]/96 px-4 py-1.5 text-xs font-semibold text-[#dbe8ee] shadow-lg"
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      <p
        className="build-tag absolute whitespace-nowrap"
        style={{ right: u(112), bottom: u(5.3), fontSize: u(18) }}
      >
        {!tvBooted
          ? "OSPRODAndroid1.6.0_R7177857_S7177857_D7177857"
          : "GENSHIN • STAR RAIL • HONKAI 3RD • MINECRAFT • 3,284 VHS"}
      </p>
    </div>
  );
}
