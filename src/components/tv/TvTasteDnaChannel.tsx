import { useMemo, useRef, useState } from 'react';
import { Activity, Download, RotateCcw, Upload } from 'lucide-react';
import {
  FEATURE_LABELS_VI,
  MOOD_MAP,
  MOODS,
  REGION_ACCENT_COLORS,
  TIME_SLOT_CONFIG,
} from '../../engine/moods';
import {
  getVocalPreferenceDistribution,
  SIGNAL_LABELS_VI,
  SIGNAL_WEIGHTS,
} from '../../engine/tasteProfile';
import { FEATURE_KEYS } from '../../engine/vectorMath';
import { useAppStore } from '../../store/useAppStore';
import type { AudioFeatures, MoodId } from '../../types/music';
import { cn } from '../../utils/format';

function OscilloscopeRadarSvg({
  primaryVector,
  referenceVector,
  accentHex,
}: {
  primaryVector: AudioFeatures;
  referenceVector?: AudioFeatures;
  accentHex: string;
}) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 82;

  const getPoint = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * val * maxR,
      y: cy + Math.sin(angle) * val * maxR,
    };
  };

  const toPolygon = (vec: AudioFeatures) =>
    FEATURE_KEYS.map((k, idx) => {
      const pt = getPoint(idx, vec[k]);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[260px] mx-auto overflow-visible"
      role="img"
      aria-label="Biểu đồ Radar 8 chiều gu âm nhạc Genshin Impact"
    >
      {[0.25, 0.5, 0.75, 1].map((r) => (
        <polygon
          key={r}
          points={FEATURE_KEYS.map((_, idx) => {
            const pt = getPoint(idx, r);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          }).join(' ')}
          fill="none"
          stroke="rgba(88, 242, 156, 0.16)"
          strokeWidth={1}
        />
      ))}

      {FEATURE_KEYS.map((k, idx) => {
        const outer = getPoint(idx, 1);
        const labelPt = getPoint(idx, 1.24);
        const anchor =
          Math.abs(labelPt.x - cx) < 10 ? 'middle' : labelPt.x > cx ? 'start' : 'end';
        return (
          <g key={k}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(88, 242, 156, 0.15)"
              strokeWidth={1}
            />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-[#A6B2C6] text-[8.5px] font-medium"
            >
              {FEATURE_LABELS_VI[k]}
            </text>
          </g>
        );
      })}

      {referenceVector && (
        <polygon
          points={toPolygon(referenceVector)}
          fill="rgba(255,255,255,0.03)"
          stroke="rgba(255,255,255,0.35)"
          strokeDasharray="3 3"
          strokeWidth={1.2}
        />
      )}

      <polygon
        points={toPolygon(primaryVector)}
        fill={`${accentHex}38`}
        stroke={accentHex}
        strokeWidth={2}
      />

      {FEATURE_KEYS.map((k, idx) => {
        const pt = getPoint(idx, primaryVector[k]);
        return (
          <circle
            key={k}
            cx={pt.x}
            cy={pt.y}
            r={3}
            fill={accentHex}
            stroke="#0A121C"
            strokeWidth={1}
          />
        );
      })}
    </svg>
  );
}

export function TvTasteDnaChannel() {
  const tasteProfile = useAppStore((s) => s.tasteProfile);
  const recentEvents = useAppStore((s) => s.recentEvents);
  const tracksById = useAppStore((s) => s.tracksById);
  const exportUserData = useAppStore((s) => s.exportUserData);
  const importUserData = useAppStore((s) => s.importUserData);
  const resetLearning = useAppStore((s) => s.resetLearning);
  const pushToast = useAppStore((s) => s.pushToast);

  const [inspectScope, setInspectScope] = useState<'global' | MoodId>('global');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const vocalDist = useMemo(() => getVocalPreferenceDistribution(tasteProfile), [tasteProfile]);
  const topRegions = useMemo(
    () =>
      Object.entries(tasteProfile.regionAffinity)
        .filter(([, s]) => s > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
    [tasteProfile.regionAffinity]
  );

  const activeVector =
    inspectScope === 'global'
      ? tasteProfile.globalVector
      : tasteProfile.moodVectors[inspectScope];
  const referenceVector =
    inspectScope === 'global' ? undefined : MOOD_MAP[inspectScope].centroid;
  const accentHex =
    inspectScope === 'global' ? '#58F29C' : MOOD_MAP[inspectScope].accentHex;

  const handleExport = async () => {
    const json = await exportUserData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teyvat-resonance-dna-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Đã xuất hồ sơ Taste DNA (.json)', 'gold');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await importUserData(await f.text());
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'File không hợp lệ', 'warn');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#09121B] text-[#F1F5F9] overflow-y-auto crt-scroll">
      {/* Phosphor Oscilloscope Header */}
      <div className="px-3.5 py-2.5 bg-[#0F1B29] border-b border-[#58F29C]/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <div className="font-display text-xs font-bold text-[#58F29C] uppercase tracking-wider">
            CH-04 • PHÂN TÍCH TASTE DNA (AI SPOTIFY-STYLE)
          </div>
          <div className="font-mono-num text-[10px] text-[#A6B2C6]">
            Độ tự tin: {Math.round(tasteProfile.confidence * 100)}% • {tasteProfile.totalEvents} tín hiệu học
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#162536] hover:bg-[#1E3148] text-[10px] text-[#F5B841] border border-white/10"
          >
            <Download className="w-3 h-3" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#162536] hover:bg-[#1E3148] text-[10px] text-[#49A5E8] border border-white/10"
          >
            <Upload className="w-3 h-3" />
            <span>Import</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
          {confirmReset ? (
            <button
              type="button"
              onClick={async () => {
                await resetLearning();
                setConfirmReset(false);
              }}
              className="px-2 py-1 rounded bg-rose-500 text-white text-[10px] font-bold"
            >
              Xác nhận xóa
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#162536] text-[10px] text-[#A6B2C6] hover:text-rose-300 border border-white/10"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Diagnostic Content */}
      <div className="p-3.5 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Radar */}
          <div className="sm:col-span-6 p-3 rounded-lg bg-[#0E1824] border border-[#58F29C]/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[10px] text-[#58F29C] font-bold">
                VECTOR 8 CHIỀU
              </span>
              <select
                value={inspectScope}
                onChange={(e) => setInspectScope(e.target.value as 'global' | MoodId)}
                aria-label="Chọn phạm vi Vector"
                className="px-2 py-0.5 rounded bg-[#09121B] border border-white/15 text-[10px] text-white"
              >
                <option value="global">Gu Tổng Thể</option>
                {MOODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <OscilloscopeRadarSvg
              primaryVector={activeVector}
              referenceVector={referenceVector}
              accentHex={accentHex}
            />
          </div>

          {/* Right metrics */}
          <div className="sm:col-span-6 space-y-2.5">
            <div className="p-2.5 rounded-lg bg-[#0E1824] border border-white/10 space-y-1.5">
              <div className="font-mono-num text-[10px] text-[#A6B2C6]">
                TỶ LỆ CÓ LỜI / KHÔNG LỜI ĐÃ HỌC
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex bg-black/50">
                <div
                  className="bg-amber-400"
                  style={{ width: `${(vocalDist.lyrical * 100).toFixed(1)}%` }}
                />
                <div
                  className="bg-violet-400"
                  style={{ width: `${(vocalDist.choral * 100).toFixed(1)}%` }}
                />
                <div
                  className="bg-sky-400"
                  style={{ width: `${(vocalDist.instrumental * 100).toFixed(1)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px] font-mono-num">
                <div className="text-amber-200">
                  Ca khúc {Math.round(vocalDist.lyrical * 100)}%
                </div>
                <div className="text-violet-200">
                  Hợp xướng {Math.round(vocalDist.choral * 100)}%
                </div>
                <div className="text-sky-200">
                  Không lời {Math.round(vocalDist.instrumental * 100)}%
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[#0E1824] border border-white/10 space-y-1.5">
              <div className="font-mono-num text-[10px] text-[#A6B2C6]">VÙNG ĐẤT ƯA THÍCH</div>
              {topRegions.length === 0 ? (
                <div className="text-[11px] text-[#6C788E]">
                  Nghe trọn bài hoặc thả tim để hiện xếp hạng vùng đất.
                </div>
              ) : (
                <div className="space-y-1">
                  {topRegions.map(([reg, val]) => (
                    <div key={reg} className="flex items-center justify-between text-[11px]">
                      <span style={{ color: REGION_ACCENT_COLORS[reg] ?? '#F5B841' }}>{reg}</span>
                      <span className="font-mono-num text-[#58F29C]">+{val.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-[#0E1824] border border-white/10">
              <div className="font-mono-num text-[10px] text-[#A6B2C6] mb-1">
                THÓI QUEN THEO KHUNG GIỜ
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                {(Object.keys(TIME_SLOT_CONFIG) as Array<keyof typeof TIME_SLOT_CONFIG>).map(
                  (slot) => {
                    const best = Object.entries(tasteProfile.timeSlotMoodPriors[slot]).sort(
                      (a, b) => (b[1] ?? 0) - (a[1] ?? 0)
                    )[0];
                    const name = best
                      ? MOOD_MAP[best[0] as MoodId]?.name
                      : MOOD_MAP[TIME_SLOT_CONFIG[slot].defaultMood].name;
                    return (
                      <div key={slot} className="p-1.5 rounded bg-[#09121B]">
                        <div className="text-[#6C788E]">{TIME_SLOT_CONFIG[slot].label}</div>
                        <div className="text-white truncate">{name}</div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Behavioral Signal Feed */}
        <div className="p-2.5 rounded-lg bg-[#0E1824] border border-white/10 space-y-1.5">
          <div className="flex items-center gap-1.5 font-mono-num text-[10px] text-[#58F29C]">
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>NHẬT KÝ TÍN HIỆU HỌC ({recentEvents.length})</span>
          </div>
          {recentEvents.length === 0 ? (
            <div className="text-[11px] text-[#6C788E] py-2">
              Chưa có sự kiện nào — thử thả tim, nghe trọn bài hoặc skip để xem điểm cập nhật.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05] max-h-[120px] overflow-y-auto crt-scroll">
              {recentEvents.slice(0, 20).map((ev) => {
                const track = tracksById[ev.trackId];
                const w = SIGNAL_WEIGHTS[ev.type];
                return (
                  <div
                    key={ev.id}
                    className="py-1 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate text-white">
                      {track?.title ?? ev.trackId}{' '}
                      <span className="text-[#6C788E]">• {SIGNAL_LABELS_VI[ev.type]}</span>
                    </span>
                    <span
                      className={cn(
                        'font-mono-num px-1.5 rounded text-[10px] shrink-0',
                        w >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                      )}
                    >
                      {w >= 0 ? `+${w.toFixed(2)}` : w.toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
