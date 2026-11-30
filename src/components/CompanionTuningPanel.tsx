import { useState } from "react";
import { COMPANION_MAP } from "../data/companions";
import { useAppStore } from "../store/useAppStore";
import type { CompanionPosture, CompanionSeat } from "../types/music";

interface CompanionTuningPanelProps {
  onTriggerAction: (kind: "pat" | "caress" | "wink" | "ahoge" | "pout") => void;
  onPlaySignatureSong: () => void;
}

export function CompanionTuningPanel({
  onTriggerAction,
  onPlaySignatureSong,
}: CompanionTuningPanelProps) {
  const open = useAppStore((s) => s.companionConfigOpen);
  const setOpen = useAppStore((s) => s.setCompanionConfigOpen);
  const settings = useAppStore((s) => s.settings);
  const setCompanionId = useAppStore((s) => s.setCompanionId);
  const setCompanionSeat = useAppStore((s) => s.setCompanionSeat);
  const setCompanionPosture = useAppStore((s) => s.setCompanionPosture);
  const updateTuning = useAppStore((s) => s.updateCompanionTuning);
  const resetTuning = useAppStore((s) => s.resetCompanionTuning);
  const setTvChannel = useAppStore((s) => s.setTvChannel);

  const [dockRight, setDockRight] = useState(false);

  if (!open) return null;

  const compId = settings.companionId ?? "furina";
  const spec = compId !== "none" ? COMPANION_MAP[compId] : null;
  const isFurina = compId === "furina";
  const accent = spec?.accentHex ?? "#58b8f5";

  const offsetX = settings.companionOffsetX ?? 0;
  const offsetY = settings.companionOffsetY ?? 0;
  const scale = settings.companionScale ?? 1;
  const brightness = settings.companionBrightness ?? 1;
  const hatOff = Boolean(settings.companionHatOff);
  const voiceEnabled = settings.companionVoiceEnabled ?? true;
  const voiceVolume = settings.companionVoiceVolume ?? 0.9;
  const activeSeat: CompanionSeat = settings.companionSeat ?? "center";
  const activePosture: CompanionPosture = settings.companionPosture ?? "tv";

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className={`pointer-events-auto fixed top-4 z-40 w-[312px] max-h-[calc(100vh-96px)] overflow-y-auto rounded-xl border border-white/15 bg-[#0b151c]/95 p-3.5 text-[#e4f0f5] shadow-2xl backdrop-blur-md ${
        dockRight ? "right-4" : "left-4"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }}
          />
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-extrabold tracking-wide text-white">
              {isFurina
                ? "♥ Vợ yêu Furina • Chỉnh POV"
                : spec
                  ? `${spec.shortName} • Tùy chỉnh POV`
                  : "Tùy chỉnh Nhân vật POV"}
            </p>
            <p className="truncate text-[10px] text-[#8aa6b5]">
              Canh độ cao, tỉ lệ, ánh sáng 2D & tương tác
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={dockRight ? "Chuyển bảng sang góc trái" : "Chuyển bảng sang góc phải"}
            onClick={() => setDockRight((v) => !v)}
            className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] font-bold text-[#9cb6c4] hover:bg-white/10 hover:text-white"
          >
            ⇄
          </button>
          <button
            type="button"
            title="Đóng bảng tùy chỉnh"
            onClick={() => setOpen(false)}
            className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-extrabold text-[#bfd4df] hover:bg-white/15 hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      {!spec ? (
        <div className="py-4 text-center">
          <p className="text-xs text-[#9db6c4]">Bạn đang ở chế độ Ngồi một mình.</p>
          <button
            type="button"
            onClick={() => {
              setCompanionId("furina");
            }}
            className="mt-2.5 rounded-lg bg-[#4da8e8] px-3 py-1.5 text-xs font-extrabold text-[#08151f] hover:brightness-110"
          >
            ♥ Mời Furina ngồi cùng ngay
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Seat & Posture Quick Pills */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-bold text-[#9cb7c5]">
              <span>VỊ TRÍ & TƯ THẾ NGỒI</span>
              <button
                type="button"
                onClick={() => setTvChannel("companion")}
                className="text-[10px] font-bold text-[#68cc9c] hover:underline"
              >
                Đổi nhân vật (CH-05) →
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["left", "Nép trái"],
                  ["center", "Giữa lòng"],
                  ["right", "Nép phải"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCompanionSeat(id)}
                  className={`rounded-md py-1 text-[10.5px] font-bold transition ${
                    activeSeat === id
                      ? "bg-[#68cc9c] text-[#091c15]"
                      : "bg-[#152834] text-[#a9c1cd] hover:bg-[#1e3848]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["tv", "▶ Xem TV"],
                  ["chat", "♥ Ngắm bạn"],
                  ["sleep", "☾ Tựa ngủ"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCompanionPosture(id)}
                  className={`rounded-md py-1 text-[10.5px] font-bold transition ${
                    activePosture === id
                      ? "text-[#081720]"
                      : "bg-[#152834] text-[#a9c1cd] hover:bg-[#1e3848]"
                  }`}
                  style={activePosture === id ? { backgroundColor: accent } : undefined}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-2.5 rounded-lg border border-white/8 bg-[#0f1e28]/90 p-2.5">
            {/* Height */}
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#cfe0e8]">Độ cao (Thấp ↔ Cao)</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateTuning({ companionOffsetY: Math.max(-260, offsetY - 20) })
                    }
                    className="rounded bg-white/8 px-1.5 text-[10px] font-bold hover:bg-white/15"
                  >
                    -
                  </button>
                  <span className="w-12 text-right font-mono text-[10.5px] text-[#7fd8ae]">
                    {offsetY >= 0 ? `+${offsetY}` : offsetY}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateTuning({ companionOffsetY: Math.min(260, offsetY + 20) })
                    }
                    className="rounded bg-white/8 px-1.5 text-[10px] font-bold hover:bg-white/15"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-260}
                max={260}
                step={2}
                value={offsetY}
                onChange={(e) =>
                  updateTuning({ companionOffsetY: Number(e.target.value) })
                }
                className="mt-1 h-1.5 w-full cursor-pointer accent-[#68cc9c]"
              />
            </div>

            {/* Horizontal X */}
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#cfe0e8]">Dịch ngang (Trái ↔ Phải)</span>
                <span className="font-mono text-[10.5px] text-[#7ec8f5]">
                  {offsetX >= 0 ? `+${offsetX}` : offsetX}px
                </span>
              </div>
              <input
                type="range"
                min={-560}
                max={560}
                step={4}
                value={offsetX}
                onChange={(e) =>
                  updateTuning({ companionOffsetX: Number(e.target.value) })
                }
                className="mt-1 h-1.5 w-full cursor-pointer accent-[#58b8f5]"
              />
            </div>

            {/* Scale */}
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#cfe0e8]">Kích thước cơ thể</span>
                <span className="font-mono text-[10.5px] text-[#f0c675]">
                  {Math.round(scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.65}
                step={0.02}
                value={scale}
                onChange={(e) =>
                  updateTuning({ companionScale: Number(e.target.value) })
                }
                className="mt-1 h-1.5 w-full cursor-pointer accent-[#e6b85c]"
              />
            </div>

            {/* 2D Night Brightness */}
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#cfe0e8]">Độ sáng 2D (Phòng tối)</span>
                <span className="font-mono text-[10.5px] text-[#c7b3f5]">
                  {Math.round(brightness * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.45}
                step={0.02}
                value={brightness}
                onChange={(e) =>
                  updateTuning({ companionBrightness: Number(e.target.value) })
                }
                className="mt-1 h-1.5 w-full cursor-pointer accent-[#a78bfa]"
              />
            </div>

            {/* Japanese Voice Volume & Toggle (Furina Voice Clone) */}
            {isFurina && (
              <div className="border-t border-white/8 pt-2">
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => updateTuning({ companionVoiceEnabled: !voiceEnabled })}
                    className="flex items-center gap-1.5 font-bold text-[#cfe0e8] hover:text-white"
                  >
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${
                        voiceEnabled ? "bg-[#58b8f5]" : "bg-[#5a6b75]"
                      }`}
                    />
                    <span>Giọng Nhật (Phụ đề Việt)</span>
                  </button>
                  <span className="font-mono text-[10.5px] text-[#7ec8f5]">
                    {voiceEnabled ? `${Math.round(voiceVolume * 100)}%` : "TẮT"}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  disabled={!voiceEnabled}
                  value={voiceVolume}
                  onChange={(e) =>
                    updateTuning({ companionVoiceVolume: Number(e.target.value) })
                  }
                  className="mt-1 h-1.5 w-full cursor-pointer accent-[#58b8f5] disabled:opacity-40"
                />
              </div>
            )}
          </div>

          {/* Bespoke Wifey Furina / Companion Affectionate Actions */}
          <div className="space-y-1.5 rounded-lg border border-[#58b8f5]/25 bg-[#102230]/95 p-2.5">
            <p className="text-[10.5px] font-extrabold tracking-wide text-[#8ad2ff]">
              {isFurina
                ? "♥ CƯNG CHIỀU VỢ YÊU FURINA"
                : `♥ TƯƠNG TÁC CÙNG ${spec.shortName.toUpperCase()}`}
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onTriggerAction("caress")}
                className="rounded-md bg-[#1b384d] px-2 py-1.5 text-[11px] font-bold text-[#eef8ff] hover:bg-[#254b66]"
              >
                ♥ Nựng má êm
              </button>
              <button
                type="button"
                onClick={() => onTriggerAction("pat")}
                className="rounded-md bg-[#1b384d] px-2 py-1.5 text-[11px] font-bold text-[#eef8ff] hover:bg-[#254b66]"
              >
                ✋ Xoa đầu yêu
              </button>

              {isFurina && (
                <>
                  <button
                    type="button"
                    onClick={() => onTriggerAction("wink")}
                    className="rounded-md bg-[#1b384d] px-2 py-1.5 text-[11px] font-bold text-[#ffe699] hover:bg-[#254b66]"
                  >
                    ✌️ Nháy mắt
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerAction("ahoge")}
                    className="rounded-md bg-[#1b384d] px-2 py-1.5 text-[11px] font-bold text-[#bde6ff] hover:bg-[#254b66]"
                  >
                    ★ Chọc chỏm tóc
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerAction("pout")}
                    className="rounded-md bg-[#2a283d] px-2 py-1.5 text-[11px] font-bold text-[#e6c6ff] hover:bg-[#393552]"
                  >
                    😤 Chọc dỗi yêu
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTuning({ companionHatOff: !hatOff })}
                    className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition ${
                      hatOff
                        ? "bg-[#58b8f5] text-[#081824]"
                        : "bg-[#173042] text-[#cfe7f5] hover:bg-[#22445c]"
                    }`}
                  >
                    {hatOff ? "🎩 Đội lại mũ" : "🎩 Bỏ mũ ở nhà"}
                  </button>
                  <button
                    type="button"
                    onClick={onPlaySignatureSong}
                    className="col-span-2 rounded-md bg-[#d6a44a] px-2 py-1.5 text-[11px] font-extrabold text-[#0e1b24] hover:brightness-110"
                  >
                    ♫ Bật ngay La vaguelette
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Footer Tips & Reset */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[9.5px] leading-tight text-[#7f9aa8]">
              Mẹo: Giữ <b>Alt + Kéo</b> trên nhân vật để dời chỗ • <b>Alt + Lăn chuột</b> chỉnh to nhỏ
            </span>
            <button
              type="button"
              onClick={resetTuning}
              className="shrink-0 rounded-md border border-white/12 bg-[#162936] px-2.5 py-1 text-[10.5px] font-bold text-[#cde0ea] hover:bg-[#213c4e] hover:text-white"
            >
              ↺ Mặc định
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
