import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Brain,
  Download,
  RotateCcw,
  Upload,
} from 'lucide-react';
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

interface RadarChartProps {
  primaryVector: AudioFeatures;
  referenceVector?: AudioFeatures;
  accentHex: string;
}

function TasteRadarSvg({ primaryVector, referenceVector, accentHex }: RadarChartProps) {
  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 104;
  const rings = [0.25, 0.5, 0.75, 1];

  const getPoint = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
    const r = val * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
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
      className="w-full max-w-[330px] mx-auto overflow-visible"
      role="img"
      aria-label="Biểu đồ Radar 8 chiều gu âm nhạc Genshin Impact"
    >
      {/* Concentric rings */}
      {rings.map((r) => {
        const pts = FEATURE_KEYS.map((_, idx) => {
          const pt = getPoint(idx, r);
          return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={1}
          />
        );
      })}

      {/* Spokes + Labels */}
      {FEATURE_KEYS.map((k, idx) => {
        const outer = getPoint(idx, 1);
        const labelPt = getPoint(idx, 1.24);
        const anchor =
          Math.abs(labelPt.x - cx) < 12
            ? 'middle'
            : labelPt.x > cx
              ? 'start'
              : 'end';
        return (
          <g key={k}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={1}
            />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-[#A6AEC4] text-[10px] font-medium"
            >
              {FEATURE_LABELS_VI[k]}
            </text>
          </g>
        );
      })}

      {/* Reference dashed polygon (e.g. baseline mood centroid) */}
      {referenceVector && (
        <polygon
          points={toPolygon(referenceVector)}
          fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.35)"
          strokeDasharray="4 4"
          strokeWidth={1.5}
        />
      )}

      {/* Learned user DNA polygon */}
      <polygon
        points={toPolygon(primaryVector)}
        fill={`${accentHex}38`}
        stroke={accentHex}
        strokeWidth={2.2}
      />

      {/* Vertex dots */}
      {FEATURE_KEYS.map((k, idx) => {
        const pt = getPoint(idx, primaryVector[k]);
        return (
          <circle
            key={k}
            cx={pt.x}
            cy={pt.y}
            r={3.5}
            fill={accentHex}
            stroke="#0A0B14"
            strokeWidth={1.2}
          />
        );
      })}
    </svg>
  );
}

export function TasteDnaView() {
  const tasteProfile = useAppStore((s) => s.tasteProfile);
  const recentEvents = useAppStore((s) => s.recentEvents);
  const tracksById = useAppStore((s) => s.tracksById);
  const discoveryDial = useAppStore((s) => s.settings.discoveryDial);
  const setDiscoveryDial = useAppStore((s) => s.setDiscoveryDial);
  const exportUserData = useAppStore((s) => s.exportUserData);
  const importUserData = useAppStore((s) => s.importUserData);
  const resetLearning = useAppStore((s) => s.resetLearning);
  const pushToast = useAppStore((s) => s.pushToast);

  const [inspectScope, setInspectScope] = useState<'global' | MoodId>('global');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const vocalDist = useMemo(
    () => getVocalPreferenceDistribution(tasteProfile),
    [tasteProfile]
  );

  const topRegions = useMemo(
    () =>
      Object.entries(tasteProfile.regionAffinity)
        .filter(([, score]) => score > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    [tasteProfile.regionAffinity]
  );

  const topComposers = useMemo(
    () =>
      Object.entries(tasteProfile.composerAffinity)
        .filter(([, score]) => score > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
    [tasteProfile.composerAffinity]
  );

  const activeVector =
    inspectScope === 'global'
      ? tasteProfile.globalVector
      : tasteProfile.moodVectors[inspectScope];
  const referenceVector =
    inspectScope === 'global' ? undefined : MOOD_MAP[inspectScope].centroid;
  const accentHex =
    inspectScope === 'global' ? '#E8C97E' : MOOD_MAP[inspectScope].accentHex;

  const handleExport = async () => {
    const json = await exportUserData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teyvat-resonance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Đã xuất file sao lưu Taste DNA (.json)', 'gold');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importUserData(text);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Không thể nhập file sao lưu.',
        'warn'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Thuật Toán Gu Âm Nhạc (Taste DNA)
          </h1>
          <p className="text-sm text-[#A6AEC4] mt-1">
            Minh bạch cách hệ thống tự học từ hành vi nghe, thả tim, skip sớm và khung giờ của bạn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F4F5F9] border border-white/10"
          >
            <Download className="w-3.5 h-3.5 text-[#E8C97E]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F4F5F9] border border-white/10"
          >
            <Upload className="w-3.5 h-3.5 text-[#E8C97E]" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await resetLearning();
                  setConfirmReset(false);
                }}
                className="px-3 py-2 rounded-xl bg-rose-500 text-white text-xs font-semibold"
              >
                Xác nhận đặt lại
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl bg-white/10 text-xs text-white"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-rose-500/15 text-xs font-medium text-[#A6AEC4] hover:text-rose-200 border border-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đặt lại dữ liệu học</span>
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="celestial-card rounded-2xl p-4">
          <div className="text-xs text-[#A6AEC4]">Độ tự tin cá nhân hóa</div>
          <div className="font-mono-num text-2xl font-semibold text-[#E8C97E] mt-1">
            {Math.round(tasteProfile.confidence * 100)}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden">
            <div
              className="h-full bg-[#E8C97E] transition-all"
              style={{ width: `${Math.round(tasteProfile.confidence * 100)}%` }}
            />
          </div>
        </div>

        <div className="celestial-card rounded-2xl p-4">
          <div className="text-xs text-[#A6AEC4]">Tổng tín hiệu đã học</div>
          <div className="font-mono-num text-2xl font-semibold text-white mt-1">
            {tasteProfile.totalEvents}
          </div>
          <div className="text-[11px] text-[#707894] mt-1">
            Suy giảm hàm mũ 14 ngày
          </div>
        </div>

        <div className="celestial-card rounded-2xl p-4">
          <div className="text-xs text-[#A6AEC4]">Số bài đã thích</div>
          <div className="font-mono-num text-2xl font-semibold text-rose-300 mt-1">
            {Object.values(tasteProfile.trackStats).filter((s) => s.liked).length}
          </div>
          <div className="text-[11px] text-[#707894] mt-1">
            Trọng số học +2.5 / bài
          </div>
        </div>

        <div className="celestial-card rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#A6AEC4]">Độ khám phá mặc định</span>
            <span className="font-mono-num text-[#E8C97E]">
              {Math.round(discoveryDial * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={discoveryDial}
            onChange={(e) => setDiscoveryDial(parseFloat(e.target.value))}
            aria-label="Độ khám phá mặc định"
            className="w-full celestial-slider"
          />
          <div className="text-[11px] text-[#707894]">
            Cân bằng bài quen &amp; khám phá mới
          </div>
        </div>
      </div>

      {/* Main Grid: 8D Radar + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 8D Radar Panel */}
        <section className="lg:col-span-6 celestial-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-[#E8C97E]" aria-hidden="true" />
              <h2 className="font-semibold text-base text-white">
                Vector Gu Âm Nhạc 8 Chiều
              </h2>
            </div>

            <select
              value={inspectScope}
              onChange={(e) => setInspectScope(e.target.value as 'global' | MoodId)}
              aria-label="Chọn phạm vi xem Vector gu nhạc"
              className="px-3 py-1.5 rounded-xl bg-[#0E101E] border border-white/10 text-xs text-[#F4F5F9]"
            >
              <option value="global">Gu Tổng Thể (Global DNA)</option>
              {MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  Riêng mood: {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="py-2">
            <TasteRadarSvg
              primaryVector={activeVector}
              referenceVector={referenceVector}
              accentHex={accentHex}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#A6AEC4]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 rounded-full"
                style={{ backgroundColor: accentHex }}
              />
              Gu đã học của bạn
            </span>
            {referenceVector && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-white/50" />
                Mức chuẩn mặc định của mood
              </span>
            )}
          </div>

          {/* 8 numeric bars */}
          <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 pt-2 border-t border-white/10">
            {FEATURE_KEYS.map((k) => (
              <div key={k} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#A6AEC4]">{FEATURE_LABELS_VI[k]}</span>
                  <span className="font-mono-num text-white">
                    {Math.round(activeVector[k] * 100)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round(activeVector[k] * 100)}%`,
                      backgroundColor: accentHex,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right Column: Vocal Split, Regions, Composers, Time Habits */}
        <div className="lg:col-span-6 space-y-6">
          {/* Vocal vs Instrumental Preference */}
          <section className="celestial-card rounded-2xl p-6 space-y-4">
            <h2 className="font-semibold text-base text-white">
              Thiên Hướng Có Lời vs Không Lời
            </h2>
            <div className="h-4 rounded-full overflow-hidden flex bg-[#0E101E] border border-white/10">
              <div
                className="bg-amber-400 transition-all"
                style={{ width: `${(vocalDist.lyrical * 100).toFixed(1)}%` }}
                title="Ca khúc hát lời"
              />
              <div
                className="bg-violet-400 transition-all"
                style={{ width: `${(vocalDist.choral * 100).toFixed(1)}%` }}
                title="Hợp xướng / Opera"
              />
              <div
                className="bg-sky-400 transition-all"
                style={{ width: `${(vocalDist.instrumental * 100).toFixed(1)}%` }}
                title="Nhạc không lời"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/25">
                <div className="text-amber-200 font-medium">Ca khúc hát lời</div>
                <div className="font-mono-num text-base font-semibold text-white mt-0.5">
                  {Math.round(vocalDist.lyrical * 100)}%
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-violet-400/10 border border-violet-400/25">
                <div className="text-violet-200 font-medium">Hợp xướng / Opera</div>
                <div className="font-mono-num text-base font-semibold text-white mt-0.5">
                  {Math.round(vocalDist.choral * 100)}%
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-400/10 border border-sky-400/25">
                <div className="text-sky-200 font-medium">Không lời</div>
                <div className="font-mono-num text-base font-semibold text-white mt-0.5">
                  {Math.round(vocalDist.instrumental * 100)}%
                </div>
              </div>
            </div>
          </section>

          {/* Regions & Composers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <section className="celestial-card rounded-2xl p-5 space-y-3">
              <h2 className="font-semibold text-sm text-white">Vùng Đất Ưa Thích</h2>
              {topRegions.length === 0 ? (
                <p className="text-xs text-[#707894]">
                  Hãy nghe trọn bài hoặc thả tim vài bản nhạc để thuật toán xác định vùng đất gu của bạn.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topRegions.map(([region, score]) => {
                    const color = REGION_ACCENT_COLORS[region] ?? '#E8C97E';
                    const pct = Math.min(100, Math.round((score / topRegions[0][1]) * 100));
                    return (
                      <div key={region} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#F4F5F9]">{region}</span>
                          <span className="font-mono-num text-[#A6AEC4]">
                            +{score.toFixed(1)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="celestial-card rounded-2xl p-5 space-y-3">
              <h2 className="font-semibold text-sm text-white">Nhạc Sĩ Hợp Gu</h2>
              {topComposers.length === 0 ? (
                <p className="text-xs text-[#707894]">
                  Chưa đủ dữ liệu nhạc sĩ (sẽ tự cập nhật khi bạn nghe hoặc thích bài hát).
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topComposers.map(([composer, score]) => {
                    const pct = Math.min(
                      100,
                      Math.round((score / topComposers[0][1]) * 100)
                    );
                    return (
                      <div key={composer} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#F4F5F9] truncate max-w-[150px]">
                            {composer}
                          </span>
                          <span className="font-mono-num text-[#E8C97E]">
                            +{score.toFixed(1)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#E8C97E]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Time-of-day mood preference */}
          <section className="celestial-card rounded-2xl p-5 space-y-3">
            <h2 className="font-semibold text-sm text-white">
              Thói Quen Mood Theo Khung Giờ
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(Object.keys(TIME_SLOT_CONFIG) as Array<keyof typeof TIME_SLOT_CONFIG>).map(
                (slot) => {
                  const priors = tasteProfile.timeSlotMoodPriors[slot];
                  const best = Object.entries(priors).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
                  const moodName = best
                    ? MOOD_MAP[best[0] as MoodId]?.name
                    : MOOD_MAP[TIME_SLOT_CONFIG[slot].defaultMood].name;
                  return (
                    <div
                      key={slot}
                      className="p-3 rounded-xl bg-[#0E101E] border border-white/[0.07]"
                    >
                      <div className="text-[11px] text-[#707894]">
                        {TIME_SLOT_CONFIG[slot].label}
                      </div>
                      <div className="text-xs font-medium text-[#F4F5F9] mt-1 line-clamp-2">
                        {moodName}
                      </div>
                      <div className="text-[10px] text-[#E8C97E] mt-0.5">
                        {best ? 'Đã học từ bạn' : 'Mặc định'}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Live Behavioral Signal Log */}
      <section className="celestial-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#E8C97E]" aria-hidden="true" />
          <h2 className="font-semibold text-base text-white">
            Nhật Ký Tín Hiệu Học Thời Gian Thực ({recentEvents.length} gần nhất)
          </h2>
        </div>

        {recentEvents.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#A6AEC4]">
            Chưa có tín hiệu học nào. Hãy phát nhạc, thả tim, nghe trọn bài hoặc skip thử để xem thuật toán phản ứng trực tiếp tại đây!
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05] max-h-[340px] overflow-y-auto pr-1">
            {recentEvents.slice(0, 35).map((ev) => {
              const track = tracksById[ev.trackId];
              const w = SIGNAL_WEIGHTS[ev.type];
              return (
                <div
                  key={ev.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-white">
                      {track?.title ?? ev.trackId}
                    </span>
                    <span className="text-[#707894] ml-2">
                      • {SIGNAL_LABELS_VI[ev.type]} ({MOOD_MAP[ev.moodId]?.name ?? ev.moodId})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={cn(
                        'font-mono-num px-2 py-0.5 rounded font-medium',
                        w >= 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      )}
                    >
                      {w >= 0 ? `+${w.toFixed(2)}` : w.toFixed(2)}
                    </span>
                    <span className="font-mono-num text-[#707894]">
                      {new Date(ev.timestamp).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
