import {
  FEATURE_LABELS_VI,
  getCurrentTimeSlot,
  MOOD_MAP,
  MOODS,
  TIME_SLOT_CONFIG,
} from "../engine/moods";
import { matchesGameFilter, matchesVocalFilter, scoreTrack } from "../engine/recommender";
import {
  getVocalPreferenceDistribution,
  SIGNAL_LABELS_VI,
  SIGNAL_WEIGHTS,
} from "../engine/tasteProfile";
import { FEATURE_KEYS } from "../engine/vectorMath";
import { COMPANION_MAP, COMPANION_ROSTER, encodeCdnPath } from "../data/companions";
import { useAppStore } from "../store/useAppStore";
import type {
  AudioFeatures,
  CompanionId,
  CompanionSeat,
  GameFilter,
  MoodId,
  TvChannel,
  VocalFilter,
} from "../types/music";
import { formatDuration, GAME_META, VOCAL_TYPE_META } from "../utils/format";
import { band, circle, fillRR, line, poly } from "./paint/draw";
import { paintScreenUI, SCREEN_RECT } from "./paint/screenUI";

export interface CrtHitRegion {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label: string;
  draggable?: boolean;
  onClick: (rx: number, ry: number) => void;
}

/** Exact 16:9 inner CRT rectangle (658x370) reserved for the chrome-free YouTube MV viewport. */
export const CRT_MV_RECT = { x0: 668, y0: 256, x1: 1326, y1: 626 };

const FONT_UI = '"Be Vietnam Pro", Poppins, sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

export interface CrtCallbacks {
  onExportJson: () => void;
  onImportJson: () => void;
  onTriggerHeadPat?: () => void;
  onTriggerCompanionAction?: (kind: "pat" | "caress" | "ahoge" | "pout") => void;
}

type LibrarySubTab = "tracks" | "mixes" | "albums" | "saved";

export class CrtScreenController {
  hits: CrtHitRegion[] = [];
  hoveredHitId: string | null = null;
  librarySubTab: LibrarySubTab = "tracks";
  libraryGame: GameFilter = "all";
  libraryRegionIdx = 0; // 0 = all
  libraryVocal: VocalFilter = "all";
  libraryOffset = 0;
  dnaScopeIdx = 0; // 0 = global, 1..8 = moods
  companionGameFilter: "all" | "genshin" | "hsr" = "all";
  confirmReset = false;

  private titleBaseCanvas: HTMLCanvasElement;
  private coverCache = new Map<string, HTMLImageElement | "loading" | "error">();
  private onNeedRedraw: () => void;
  private callbacks: CrtCallbacks;

  constructor(onNeedRedraw: () => void, callbacks: CrtCallbacks) {
    this.onNeedRedraw = onNeedRedraw;
    this.callbacks = callbacks;
    this.titleBaseCanvas = paintScreenUI().canvas;
  }

  private getCover(url?: string): HTMLImageElement | null {
    if (!url) return null;
    const cached = this.coverCache.get(url);
    if (cached === "loading" || cached === "error") return null;
    if (cached) return cached;

    this.coverCache.set(url, "loading");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      this.coverCache.set(url, img);
      this.onNeedRedraw();
    };
    img.onerror = () => {
      this.coverCache.set(url, "error");
    };
    img.src = url;
    return null;
  }

  scroll(deltaY: number): boolean {
    const st = useAppStore.getState();
    if (!st.tvBooted || st.tvChannel !== "library") return false;
    const step = deltaY > 0 ? 3 : -3;
    this.libraryOffset = Math.max(0, this.libraryOffset + step);
    this.onNeedRedraw();
    return true;
  }

  private addHit(
    id: string,
    x0: number,
    y0: number,
    w: number,
    h: number,
    label: string,
    onClick: (rx: number, ry: number) => void,
    draggable = false,
  ) {
    this.hits.push({ id, x0, y0, x1: x0 + w, y1: y0 + h, label, draggable, onClick });
  }

  private strokeHotRR(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    hot: boolean,
    color = "#7fe2b0",
    lw = 1.7,
  ) {
    if (!hot) return;
    c.save();
    c.strokeStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 7;
    c.lineWidth = lw;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.stroke();
    c.restore();
  }

  private isHot(id: string): boolean {
    return this.hoveredHitId === id;
  }

  private clipText(c: CanvasRenderingContext2D, text: string, maxW: number): string {
    if (c.measureText(text).width <= maxW) return text;
    let out = text;
    while (out.length > 2 && c.measureText(`${out}…`).width > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  private drawMoodGlyph(
    c: CanvasRenderingContext2D,
    moodId: MoodId,
    cx: number,
    cy: number,
    color: string,
  ) {
    c.save();
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = 2.2;
    c.lineCap = "round";
    c.lineJoin = "round";

    switch (moodId) {
      case "chill":
        c.beginPath();
        c.moveTo(cx - 9, cy - 3);
        c.quadraticCurveTo(cx, cy - 8, cx + 8, cy - 3);
        c.moveTo(cx - 10, cy + 2);
        c.quadraticCurveTo(cx - 1, cy + 6, cx + 9, cy + 1);
        c.stroke();
        break;
      case "focus":
        c.strokeRect(cx - 8, cy - 7, 16, 14);
        line(c, cx, cy - 7, cx, cy + 7, color, 1.8);
        break;
      case "melancholy":
        c.beginPath();
        c.arc(cx - 1, cy - 1, 7, 0.4, Math.PI * 1.65);
        c.stroke();
        circle(c, cx + 6, cy + 5, 1.8, color);
        break;
      case "epic":
        poly(c, [
          [cx, cy - 9],
          [cx + 7, cy + 2],
          [cx + 2, cy + 8],
          [cx - 3, cy + 8],
          [cx - 7, cy + 1],
        ]);
        c.stroke();
        break;
      case "joyful":
        circle(c, cx, cy, 4.2, color);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          line(
            c,
            cx + Math.cos(a) * 6.5,
            cy + Math.sin(a) * 6.5,
            cx + Math.cos(a) * 9.5,
            cy + Math.sin(a) * 9.5,
            color,
            1.8,
          );
        }
        break;
      case "night":
        poly(c, [
          [cx, cy - 8],
          [cx + 2.5, cy - 2.5],
          [cx + 8, cy],
          [cx + 2.5, cy + 2.5],
          [cx, cy + 8],
          [cx - 2.5, cy + 2.5],
          [cx - 8, cy],
          [cx - 2.5, cy - 2.5],
        ]);
        c.stroke();
        break;
      case "dramatic":
        poly(c, [
          [cx, cy - 9],
          [cx + 8, cy],
          [cx, cy + 9],
          [cx - 8, cy],
        ]);
        c.stroke();
        circle(c, cx, cy, 2.2, color);
        break;
      case "dreamy":
        c.beginPath();
        c.ellipse(cx, cy, 8.5, 4.5, -0.45, 0, Math.PI * 2);
        c.stroke();
        break;
    }
    c.restore();
  }

  private drawTopNav(c: CanvasRenderingContext2D, active: TvChannel) {
    const st = useAppStore.getState();
    band(c, 628, 188, 740, 62, "y", [
      [188, "#183b51"],
      [220, "#204760"],
      [249, "#163549"],
    ]);
    line(c, 628, 250, 1368, 250, "#102838", 2);

    const compId: CompanionId = st.settings.companionId ?? "furina";
    const activeComp = compId !== "none" ? COMPANION_MAP[compId] : null;
    const compNavLabel = activeComp ? `♥ ${activeComp.shortName.toUpperCase()}` : "♥ ĐỒNG HÀNH";

    const tabs: Array<[TvChannel, string, number, string]> = [
      ["mood", "CH-01 MOOD", 114, "Mở màn hình Chọn Mood & Game (CH-01)"],
      ["player", "CH-02 XEM BĂNG", 132, "Mở màn hình Đang Phát (CH-02)"],
      ["library", "CH-03 KHO BĂNG", 130, "Mở Kho Băng 3.284 bài: Genshin, Star Rail, Honkai 3rd & Minecraft (CH-03)"],
      ["dna", "CH-04 AI DNA", 112, "Mở Thuật toán học gu Taste DNA (CH-04)"],
      ["companion", compNavLabel, 142, "Chọn Nhân vật ngồi cùng bạn trong lòng (POV Companion)"],
    ];

    let x = 668;
    for (const [ch, title, w, tip] of tabs) {
      const isCur = active === ch;
      const hot = this.isHot(`nav-${ch}`);
      const isCompTab = ch === "companion";
      const ty = hot && !isCur ? 212.5 : 214;
      const baseBg = isCur
        ? isCompTab && activeComp
          ? activeComp.accentHex
          : "#d6a44a"
        : hot
          ? "#2d6082"
          : isCompTab && activeComp
            ? "#243449"
            : "#153246";
      fillRR(c, x, ty, w, 28, 6, baseBg);
      if (isCompTab && !isCur && activeComp) {
        c.strokeStyle = activeComp.accentHex;
        c.lineWidth = 1.2;
        c.beginPath();
        c.roundRect(x, ty, w, 28, 6);
        c.stroke();
      }
      this.strokeHotRR(
        c,
        x,
        ty,
        w,
        28,
        6,
        hot && !isCur,
        isCompTab && activeComp ? activeComp.accentHex : "#8ad8ff",
        1.5,
      );
      c.font = `700 11.5px ${FONT_UI}`;
      c.fillStyle = isCur ? "#0d1b24" : hot ? "#f0f8fc" : isCompTab && activeComp ? "#f3e9f7" : "#bfd2da";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(this.clipText(c, title, w - 10), x + w / 2, ty + 14.5);
      this.addHit(`nav-${ch}`, x, 214, w, 28, tip, () => st.setTvChannel(ch));
      x += w + 7;
    }
  }

  render(_canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, nowSec: number): boolean {
    const st = useAppStore.getState();
    this.hits = [];

    ctx.save();
    ctx.setTransform(2, 0, 0, 2, -SCREEN_RECT.x0 * 2, -SCREEN_RECT.y0 * 2);

    if (!st.tvBooted) {
      // Draw 100% authentic ZZZ title screen untouched so boot visuals match Visual Recreation.zip
      ctx.drawImage(
        this.titleBaseCanvas,
        SCREEN_RECT.x0,
        SCREEN_RECT.y0,
        SCREEN_RECT.x1 - SCREEN_RECT.x0,
        SCREEN_RECT.y1 - SCREEN_RECT.y0,
      );

      this.addHit(
        "boot-enter",
        645,
        200,
        705,
        525,
        "Chạm màn hình TV để chọn Mood hôm nay (CH-01)",
        () => st.bootTvToMood(),
      );
      ctx.restore();
      return true; // keep uTitleOverlay = 1
    }

    // Common CRT slate backdrop for interactive channels
    band(ctx, 628, 250, 740, 490, "y", [
      [250, "#1c3340"],
      [480, "#192d39"],
      [740, "#152630"],
    ]);

    this.drawTopNav(ctx, st.tvChannel);

    if (st.tvChannel === "mood") {
      this.renderMoodScreen(ctx);
    } else if (st.tvChannel === "player") {
      this.renderPlayerScreen(ctx, nowSec);
    } else if (st.tvChannel === "library") {
      this.renderLibraryScreen(ctx);
    } else if (st.tvChannel === "companion") {
      this.renderCompanionScreen(ctx);
    } else {
      this.renderDnaScreen(ctx);
    }

    // OSD banner inside CRT bottom bar (widens cleanly for companion Vietnamese quotes!)
    if (st.osdBanner) {
      const isCompanionQuote = st.osdBanner.startsWith("♥");
      ctx.font = isCompanionQuote ? `700 10.5px ${FONT_UI}` : `700 11px ${FONT_MONO}`;
      const maxBw = isCompanionQuote ? 648 : 380;
      const clipped = this.clipText(ctx, st.osdBanner, maxBw - 24);
      const bw = Math.min(maxBw, ctx.measureText(clipped).width + 24);
      const bx = isCompanionQuote ? 997 - bw / 2 : 1326 - bw;
      fillRR(ctx, bx, 683, bw, 24, 6, "rgba(8, 20, 26, 0.94)");
      ctx.fillStyle = isCompanionQuote ? "#ffd5e5" : "#6ce0a6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(clipped, bx + bw / 2, 695.5);
    }

    ctx.restore();
    return false; // uTitleOverlay = 0
  }

  private renderMoodScreen(c: CanvasRenderingContext2D) {
    const st = useAppStore.getState();
    const { activeMood, vocalFilter, energyOffset, discoveryDial } = st.settings;
    const gameFilter: GameFilter = st.settings.gameFilter ?? "all";

    // Count tracks per game for the 5-pill Universe Bar
    let cntGen = 0;
    let cntHsr = 0;
    let cntHi3 = 0;
    let cntMc = 0;
    for (const t of st.tracks) {
      const g = t.game ?? "genshin";
      if (g === "hsr") cntHsr++;
      else if (g === "hi3") cntHi3++;
      else if (g === "minecraft") cntMc++;
      else cntGen++;
    }

    c.textAlign = "left";
    c.textBaseline = "middle";
    c.font = `800 9.5px ${FONT_UI}`;
    c.fillStyle = "#9cb6c3";
    c.fillText("VŨ TRỤ:", 670, 269);

    const gamePills: Array<[GameFilter, string, string, number]> = [
      ["all", `★ Tất cả (${st.tracks.length})`, "#d6a44a", 114],
      ["genshin", `✦ Genshin (${cntGen})`, "#56B4F5", 122],
      ["hsr", `❖ Star Rail (${cntHsr})`, "#E8B858", 122],
      ["hi3", `✿ Honkai 3rd (${cntHi3})`, "#F26B9E", 130],
      ["minecraft", `▣ Minecraft (${cntMc})`, "#6BD867", 106],
    ];

    let gxPill = 716;
    for (const [gf, lbl, accent, pw] of gamePills) {
      const active = gameFilter === gf;
      const hot = this.isHot(`gf-${gf}`);
      fillRR(
        c,
        gxPill,
        256,
        pw,
        25,
        6,
        active ? accent : hot ? "#24475d" : "#152b39",
      );
      this.strokeHotRR(c, gxPill, 256, pw, 25, 6, hot && !active, accent, 1.5);
      c.textAlign = "center";
      c.font = `700 9.5px ${FONT_UI}`;
      c.fillStyle = active ? "#0d1a22" : hot ? "#eef6fa" : "#b9ced8";
      c.fillText(lbl, gxPill + pw / 2, 269);
      this.addHit(`gf-${gf}`, gxPill, 256, pw, 25, `Chọn nhạc: ${lbl}`, () =>
        st.setGameFilter(gf),
      );
      gxPill += pw + 4;
    }

    // 2x4 Mood Grid
    const tileW = 156;
    const tileH = 69;
    const gapX = 10.6;
    const gapY = 8;

    MOODS.forEach((m, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = 670 + col * (tileW + gapX);
      const y = 290 + row * (tileH + gapY);
      const selected = activeMood === m.id;
      const hot = this.isHot(`mood-${m.id}`);

      const ty = hot && !selected ? y - 1.5 : y;
      fillRR(
        c,
        x,
        ty,
        tileW,
        tileH,
        8,
        selected ? "#244963" : hot ? "#23465c" : "#162b38",
      );
      c.strokeStyle = selected ? "#ddb057" : hot ? m.accentHex : "#254355";
      c.lineWidth = selected ? 2.2 : hot ? 1.9 : 1.2;
      c.beginPath();
      c.roundRect(x, ty, tileW, tileH, 8);
      c.stroke();

      this.drawMoodGlyph(c, m.id, x + 20, ty + 20, selected ? "#e7be6c" : m.accentHex);

      if (selected) {
        circle(c, x + tileW - 14, ty + 15, 4, "#e7be6c");
      }

      c.textAlign = "left";
      c.font = `700 11.5px ${FONT_UI}`;
      c.fillStyle = selected || hot ? "#eef6fa" : "#bfd0d8";
      c.fillText(this.clipText(c, m.name, tileW - 18), x + 10, ty + 43);

      c.font = `500 9.5px ${FONT_UI}`;
      c.fillStyle = hot ? "#9cb8c6" : "#7e98a6";
      c.fillText(this.clipText(c, m.tagline, tileW - 18), x + 10, ty + 58);

      this.addHit(`mood-${m.id}`, x, y, tileW, tileH, `Chọn Mood: ${m.name}`, () =>
        st.setActiveMood(m.id),
      );
    });

    // Vocal 2-Tier Selector Box (counts scoped to active gameFilter!)
    fillRR(c, 670, 448, 656, 76, 8, "#152936");
    c.textAlign = "left";
    c.font = `700 11.5px ${FONT_UI}`;
    c.fillStyle = "#9cb4c0";
    c.fillText("2. LOẠI BĂNG:", 684, 469);

    let scopedTotal = 0;
    let vocalCount = 0;
    let lyricalCount = 0;
    let choralCount = 0;
    for (const t of st.tracks) {
      if (!matchesGameFilter(t, gameFilter)) continue;
      scopedTotal++;
      if (t.vocalType === "lyrical") {
        lyricalCount++;
        vocalCount++;
      } else if (t.vocalType === "choral") {
        choralCount++;
        vocalCount++;
      }
    }
    const instCount = scopedTotal - vocalCount;
    const isVocalGroup =
      vocalFilter === "vocal" || vocalFilter === "lyrical" || vocalFilter === "choral";

    const mainButtons: Array<[string, string, boolean, () => void]> = [
      [
        "vf-all",
        `Tất cả (${scopedTotal})`,
        vocalFilter === "all",
        () => st.setVocalFilter("all"),
      ],
      [
        "vf-vocal",
        `Nhạc có lời (${vocalCount})`,
        isVocalGroup,
        () => st.setVocalFilter(isVocalGroup ? vocalFilter : "vocal"),
      ],
      [
        "vf-inst",
        `Không lời (${instCount})`,
        vocalFilter === "instrumental",
        () => st.setVocalFilter("instrumental"),
      ],
    ];

    let vx = 788;
    for (const [id, label, active, fn] of mainButtons) {
      const w = 166;
      const hot = this.isHot(id);
      fillRR(c, vx, 455, w, 26, 6, active ? "#3979a8" : hot ? "#264e68" : "#1b3444");
      this.strokeHotRR(c, vx, 455, w, 26, 6, hot && !active, "#7ec8f2", 1.5);
      c.textAlign = "center";
      c.font = `700 11.5px ${FONT_UI}`;
      c.fillStyle = active || hot ? "#eef6fa" : "#a9c0cb";
      c.fillText(label, vx + w / 2, 468.5);
      this.addHit(id, vx, 455, w, 26, `Lọc: ${label}`, fn);
      vx += w + 10;
    }

    if (isVocalGroup) {
      c.textAlign = "left";
      c.font = `600 10.5px ${FONT_UI}`;
      c.fillStyle = "#7d97a4";
      c.fillText("Nhánh có lời:", 684, 504);

      const subButtons: Array<[VocalFilter, string]> = [
        ["vocal", `Cả hai (${vocalCount})`],
        ["lyrical", `Ca khúc hát lời (${lyricalCount})`],
        ["choral", `Hợp xướng / Opera (${choralCount})`],
      ];
      let sx = 788;
      for (const [vf, lbl] of subButtons) {
        const w = vf === "vocal" ? 128 : 186;
        const active = vocalFilter === vf;
        const hot = this.isHot(`sub-${vf}`);
        fillRR(c, sx, 491, w, 24, 5, active ? "#d6a44a" : hot ? "#234358" : "#1a3242");
        c.textAlign = "center";
        c.font = `700 10.5px ${FONT_UI}`;
        c.fillStyle = active ? "#102029" : "#b8ccd5";
        c.fillText(lbl, sx + w / 2, 503.5);
        this.addHit(`sub-${vf}`, sx, 491, w, 24, `Chọn nhánh: ${lbl}`, () =>
          st.setVocalFilter(vf),
        );
        sx += w + 8;
      }
    } else {
      c.textAlign = "left";
      c.font = `500 10.5px ${FONT_UI}`;
      c.fillStyle = "#77919e";
      c.fillText(
        "Mẹo: Chọn 'Nhạc có lời' để tách riêng Ca khúc hát lời (La vaguelette...) & Hợp xướng Boss.",
        684,
        504,
      );
    }

    // 2 Clickable Analog Bar Gauges (Energy & Discovery)
    const drawGauge = (
      id: string,
      gx: number,
      title: string,
      val01: number,
      valueLabel: string,
      accent: string,
      onPick: (ratio: number) => void,
    ) => {
      const gw = 322;
      fillRR(c, gx, 534, gw, 54, 8, "#152936");
      c.textAlign = "left";
      c.font = `700 11px ${FONT_UI}`;
      c.fillStyle = "#adc2cd";
      c.fillText(title, gx + 12, 550);
      c.textAlign = "right";
      c.font = `700 11px ${FONT_MONO}`;
      c.fillStyle = accent;
      c.fillText(valueLabel, gx + gw - 12, 550);

      const barX = gx + 12;
      const barW = gw - 24;
      const gHot = this.isHot(id);
      this.strokeHotRR(c, gx, 534, gw, 54, 8, gHot, accent, 1.5);
      fillRR(c, barX, 565, barW, 11, 5, "#0e1d27");
      fillRR(c, barX, 565, Math.max(10, barW * val01), 11, 5, accent);
      circle(c, barX + barW * val01, 570.5, gHot ? 8.5 : 6.5, gHot ? "#ffffff" : "#dfe9ee");

      this.addHit(
        id,
        barX - 6,
        552,
        barW + 12,
        34,
        `Kéo hoặc bấm chỉnh ${title}`,
        (rx) => {
          const ratio = Math.max(0, Math.min(1, (rx - barX) / barW));
          onPick(ratio);
        },
        true,
      );
    };

    const energyNorm = (energyOffset + 0.35) / 0.7;
    const energyText =
      energyOffset > 0.04
        ? `+${Math.round(energyOffset * 100)}% Mạnh`
        : energyOffset < -0.04
          ? `${Math.round(energyOffset * 100)}% Êm`
          : "Chuẩn mood";

    drawGauge("gauge-energy", 670, "NHỊP NĂNG LƯỢNG", energyNorm, energyText, "#4ca0d8", (r) =>
      st.setEnergyOffset(Math.round((r * 0.7 - 0.35) * 20) / 20),
    );
    drawGauge(
      "gauge-disc",
      1004,
      "ĐỘ KHÁM PHÁ (AI DISCOVER)",
      discoveryDial,
      `${Math.round(discoveryDial * 100)}%`,
      "#65c998",
      (r) => st.setDiscoveryDial(Math.round(r * 20) / 20),
    );

    // Bottom CTA Row
    const count = st.previewMoodPlaylist?.tracks.length ?? 25;
    const slotInfo = TIME_SLOT_CONFIG[getCurrentTimeSlot()];

    const playHot = this.isHot("cta-play-mood");
    fillRR(c, 670, playHot ? 600.5 : 602, 336, 44, 8, playHot ? "#f0c56d" : "#d6a44a");
    this.strokeHotRR(c, 670, 600.5, 336, 44, 8, playHot, "#fff0c2", 2);
    c.textAlign = "center";
    c.font = `800 13px ${FONT_UI}`;
    c.fillStyle = "#0e1c24";
    c.fillText(`▶ ĐÚT BĂNG MIX HÔM NAY (${count} BÀI)`, 670 + 168, playHot ? 623 : 624.5);
    this.addHit(
      "cta-play-mood",
      670,
      602,
      336,
      44,
      "Tạo playlist theo Mood và đút băng vào đầu VCR",
      () => st.generateAndPlayMood(),
    );

    const slotHot = this.isHot("cta-slot-mix");
    fillRR(c, 1016, slotHot ? 600.5 : 602, 168, 44, 8, slotHot ? "#2b5673" : "#1e3a4d");
    this.strokeHotRR(c, 1016, 600.5, 168, 44, 8, slotHot, "#7ec8f2", 1.6);
    c.font = `700 11.5px ${FONT_UI}`;
    c.fillStyle = "#c8dbe3";
    c.fillText(`MIX ${slotInfo.label.toUpperCase()}`, 1016 + 84, slotHot ? 623 : 624.5);
    this.addHit(
      "cta-slot-mix",
      1016,
      602,
      168,
      44,
      `Đút băng Mix gợi ý cho ${slotInfo.label}`,
      () => st.generateAndPlayMood(slotInfo.defaultMood),
    );

    const saveHot = this.isHot("cta-save-pl");
    fillRR(c, 1194, saveHot ? 600.5 : 602, 132, 44, 8, saveHot ? "#26544d" : "#183736");
    this.strokeHotRR(c, 1194, 600.5, 132, 44, 8, saveHot, "#6ad09f", 1.6);
    c.fillStyle = "#6ad09f";
    c.fillText("+ LƯU BĂNG", 1194 + 66, 624.5);
    this.addHit("cta-save-pl", 1194, 602, 132, 44, "Lưu playlist hiện tại vào Bộ sưu tập", () => {
      const pl = st.previewMoodPlaylist;
      if (pl?.tracks.length) {
        void st.savePlaylistFromTracks(
          `${MOOD_MAP[activeMood].name} (${new Date().toLocaleDateString("vi-VN")})`,
          pl.tracks.map((x) => x.track),
          activeMood,
          vocalFilter,
        );
      }
    });

    // Footer hint about the 28 physical tapes on the shelf
    c.textAlign = "center";
    c.font = `600 11px ${FONT_UI}`;
    c.fillStyle = "#7e99a7";
    c.fillText(
      "Hoặc rút trực tiếp bất kỳ cuộn băng nào trên kệ bên trái đút vào đầu máy VCR!",
      998,
      674,
    );
  }

  private renderPlayerScreen(c: CanvasRenderingContext2D, nowSec: number) {
    const st = useAppStore.getState();
    const track = st.currentTrack;

    if (!track) {
      c.textAlign = "center";
      c.font = `800 16px ${FONT_UI}`;
      c.fillStyle = "#bdd0d9";
      c.fillText("CHƯA CÓ BĂNG TRONG ĐẦU MÁY VCR", 998, 435);
      c.font = `500 12.5px ${FONT_UI}`;
      c.fillStyle = "#7f99a6";
      c.fillText(
        "Hãy rút 1 cuộn băng trên kệ trái thả vào khe VCR, hoặc bấm nút bên dưới.",
        998,
        466,
      );

      const hot = this.isHot("empty-play");
      fillRR(c, 858, 496, 280, 42, 8, hot ? "#e7ba62" : "#d6a44a");
      c.font = `800 13px ${FONT_UI}`;
      c.fillStyle = "#0e1d26";
      c.fillText("▶ ĐÚT BĂNG MIX HÔM NAY", 998, 517.5);
      this.addHit("empty-play", 858, 496, 280, 42, "Đút băng Mix Hôm Nay", () =>
        st.generateAndPlayMood(),
      );
      return;
    }

    const activeScored = st.queue[st.queueIndex];
    const liked = Boolean(st.tasteProfile.trackStats[track.id]?.liked);
    const vocalMeta = VOCAL_TYPE_META[track.vocalType];

    // Live Chrome-Free YouTube MV Mode inside 16:9 CRT_MV_RECT + Retro CRT Seekbar
    if (st.playerVisualMode === "video") {
      const mvHot = this.isHot("mv-toggle-play");
      fillRR(
        c,
        CRT_MV_RECT.x0 - 3,
        CRT_MV_RECT.y0 - 3,
        CRT_MV_RECT.x1 - CRT_MV_RECT.x0 + 6,
        CRT_MV_RECT.y1 - CRT_MV_RECT.y0 + 6,
        10,
        "#081015",
      );
      this.strokeHotRR(
        c,
        CRT_MV_RECT.x0 - 2,
        CRT_MV_RECT.y0 - 2,
        CRT_MV_RECT.x1 - CRT_MV_RECT.x0 + 4,
        CRT_MV_RECT.y1 - CRT_MV_RECT.y0 + 4,
        9,
        mvHot,
        "#6ce0a6",
        1.6,
      );
      this.addHit(
        "mv-toggle-play",
        CRT_MV_RECT.x0,
        CRT_MV_RECT.y0,
        CRT_MV_RECT.x1 - CRT_MV_RECT.x0,
        CRT_MV_RECT.y1 - CRT_MV_RECT.y0,
        st.isPlaying ? "Bấm màn hình để Tạm dừng MV" : "Bấm màn hình để Phát tiếp MV",
        () => st.togglePlayPause(),
      );

      // Diegetic Retro CRT Phosphor Scrubber Bar (replaces YouTube's red scrub bar!)
      const dur = Math.max(1, st.duration || track.durationSec);
      const ratio = Math.min(1, st.currentTime / dur);
      const seekHot = this.isHot("mv-seek");
      fillRR(c, 668, 632, 658, 26, 6, "#10212c");
      this.strokeHotRR(c, 668, 632, 658, 26, 6, seekHot, "#e6be6a", 1.4);

      c.textAlign = "left";
      c.font = `700 10.5px ${FONT_MONO}`;
      c.fillStyle = st.isPlaying ? "#6ce0a6" : "#e6be6a";
      c.fillText(st.isPlaying ? "▶ PLAY" : "❚❚ PAUSE", 678, 645.5);

      const barX = 742;
      const barW = 468;
      fillRR(c, barX, 641.5, barW, 7, 3.5, "#08131a");
      fillRR(c, barX, 641.5, Math.max(7, barW * ratio), 7, 3.5, "#6ce0a6");
      circle(c, barX + barW * ratio, 645, seekHot ? 7 : 5, "#eaf6fa");

      c.textAlign = "right";
      c.fillStyle = "#9ab4c0";
      c.fillText(`${formatDuration(st.currentTime)} / ${formatDuration(dur)}`, 1316, 645.5);

      this.addHit(
        "mv-seek",
        barX - 6,
        631,
        barW + 12,
        28,
        "Kéo hoặc bấm để tua băng VHS",
        (rx) => {
          const r = Math.max(0, Math.min(1, (rx - barX) / barW));
          st.requestSeek(r * dur);
        },
        true,
      );

      // Bottom CRT Control Bar under the MV
      fillRR(c, 668, 664, 658, 40, 7, "#132633");
      c.textAlign = "left";
      c.font = `700 12px ${FONT_UI}`;
      c.fillStyle = "#dce8ee";
      c.fillText(this.clipText(c, track.title, 260), 680, 679);
      c.font = `600 10px ${FONT_UI}`;
      c.fillStyle = "#87a3b1";
      c.fillText(
        this.clipText(
          c,
          `[${GAME_META[track.game ?? "genshin"].shortLabel}] ${vocalMeta.shortLabel} • ${track.region} • ${activeScored ? `${activeScored.matchPercent}% hợp gu` : track.album}`,
          265,
        ),
        680,
        694,
      );

      const mvActions: Array<[string, string, number, string, () => void]> = [
        [
          "mv-like",
          liked ? "♥ Đã thích" : "♡ Thích",
          86,
          liked ? "#b84b59" : "#1d3a4c",
          () => st.toggleLike(track),
        ],
        ["mv-dislike", "Đổi gu", 68, "#1d3a4c", () => st.dislikeTrack(track)],
        ["mv-radio", "Radio", 64, "#1d3a4c", () => st.startTrackRadio(track)],
        [
          "mv-deck",
          "Băng CRT",
          88,
          "#d6a44a",
          () => st.setPlayerVisualMode("deck"),
        ],
      ];

      let bx = 1318;
      for (let i = mvActions.length - 1; i >= 0; i--) {
        const [id, lbl, w, col, fn] = mvActions[i];
        bx -= w;
        const hot = this.isHot(id);
        const by = hot ? 668.5 : 670;
        fillRR(
          c,
          bx,
          by,
          w,
          28,
          6,
          hot ? (col === "#d6a44a" ? "#f0c56d" : "#2d5a76") : col,
        );
        this.strokeHotRR(c, bx, by, w, 28, 6, hot, "#9be0ff", 1.5);
        c.textAlign = "center";
        c.font = `700 11px ${FONT_UI}`;
        c.fillStyle = col === "#d6a44a" ? "#0f1e26" : "#d8e6ec";
        c.fillText(lbl, bx + w / 2, by + 14.5);
        this.addHit(id, bx, 670, w, 28, lbl, fn);
        bx -= 6;
      }
      return;
    }

    // Mode 2: Native GLSL CRT Cassette Visualizer & Queue View
    fillRR(c, 668, 262, 658, 198, 10, "#152936");

    // Cover Art + Spinning VHS Hub
    const coverImg = this.getCover(track.coverUrl);
    c.save();
    c.beginPath();
    c.roundRect(682, 276, 152, 152, 8);
    c.clip();
    if (coverImg) {
      c.drawImage(coverImg, 682, 276, 152, 152);
    } else {
      fillRR(c, 682, 276, 152, 152, 8, "#203d50");
    }
    c.restore();

    // Spinning VHS Reel indicator badge
    circle(c, 822, 416, 16, "#10212b");
    c.save();
    c.translate(822, 416);
    if (st.isPlaying) c.rotate(nowSec * 2.6);
    c.strokeStyle = "#e0b35c";
    c.lineWidth = 2.2;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      line(c, 0, 0, Math.cos(a) * 10, Math.sin(a) * 10, "#e0b35c", 2.2);
    }
    c.restore();

    // Track metadata & AI Match Reasons
    c.textAlign = "left";
    c.font = `800 16px ${FONT_UI}`;
    c.fillStyle = "#e2eef3";
    c.fillText(this.clipText(c, track.title, 355), 850, 292);

    // Mode switch back to Live MV
    const toMvHot = this.isHot("deck-to-mv");
    fillRR(c, 1214, 274, 100, 28, 6, toMvHot ? "#499ad2" : "#3578a8");
    c.textAlign = "center";
    c.font = `700 11px ${FONT_UI}`;
    c.fillStyle = "#eef6fa";
    c.fillText("XEM MV GỐC", 1264, 288.5);
    this.addHit("deck-to-mv", 1214, 274, 100, 28, "Xem video YouTube ngay trên màn hình TV", () =>
      st.setPlayerVisualMode("video"),
    );

    c.textAlign = "left";
    c.font = `600 11.5px ${FONT_UI}`;
    c.fillStyle = "#8eabba";
    c.fillText(
      this.clipText(
        c,
        `[${GAME_META[track.game ?? "genshin"].shortLabel}] ${vocalMeta.label} • ${track.region} • ${track.album}`,
        455,
      ),
      850,
      318,
    );

    c.font = `500 11px ${FONT_UI}`;
    c.fillStyle = "#7693a1";
    const creditLine =
      track.vocalists.length > 0
        ? `Trình bày: ${track.vocalists.join(", ")} • Sáng tác: ${track.composers.join(", ")}`
        : `Sáng tác: ${track.composers.join(", ")} • Mood: ${MOOD_MAP[track.primaryMood].name}`;
    c.fillText(this.clipText(c, creditLine, 455), 850, 340);

    if (activeScored) {
      let rx = 850;
      const badge = `${activeScored.matchPercent}% HỢP GU`;
      fillRR(c, rx, 356, 92, 22, 5, "#2b4d3e");
      c.textAlign = "center";
      c.font = `700 10.5px ${FONT_MONO}`;
      c.fillStyle = "#6ee0a8";
      c.fillText(badge, rx + 46, 367.5);
      rx += 98;

      c.font = `600 10.5px ${FONT_UI}`;
      for (const reason of activeScored.reasons.slice(0, 2)) {
        const clipped = this.clipText(c, reason, 170);
        const rw = c.measureText(clipped).width + 16;
        if (rx + rw <= 1314) {
          fillRR(c, rx, 356, rw, 22, 5, "#1d3849");
          c.fillStyle = "#b5cbd5";
          c.fillText(clipped, rx + rw / 2, 367.5);
          rx += rw + 6;
        }
      }
    }

    // Animated Equalizer Bars + Action Buttons
    for (let b = 0; b < 14; b++) {
      const amp = st.isPlaying
        ? 0.25 + 0.75 * Math.abs(Math.sin(nowSec * 4.2 + b * 0.65))
        : 0.15;
      const bh = Math.round(6 + amp * 26);
      fillRR(c, 850 + b * 11, 424 - bh, 7, bh, 2, b % 3 === 0 ? "#d6a44a" : "#4ca0d8");
    }

    const deckButtons: Array<[string, string, number, string, () => void]> = [
      [
        "dk-like",
        liked ? "♥ Đã thích" : "♡ Thích (+Gu)",
        104,
        liked ? "#b84b59" : "#1f3d4f",
        () => st.toggleLike(track),
      ],
      ["dk-dis", "Đổi gu", 68, "#1f3d4f", () => st.dislikeTrack(track)],
      ["dk-rad", "Tạo Radio", 84, "#1f3d4f", () => st.startTrackRadio(track)],
    ];
    let dx = 1024;
    for (const [id, lbl, w, bg, fn] of deckButtons) {
      const hot = this.isHot(id);
      fillRR(c, dx, 396, w, 28, 6, hot && bg === "#1f3d4f" ? "#2c536b" : bg);
      c.textAlign = "center";
      c.font = `700 11px ${FONT_UI}`;
      c.fillStyle = "#dce8ee";
      c.fillText(lbl, dx + w / 2, 410.5);
      this.addHit(id, dx, 396, w, 28, lbl, fn);
      dx += w + 8;
    }

    // Interactive Progress Scrubber
    const dur = Math.max(1, st.duration || track.durationSec);
    const ratio = Math.min(1, st.currentTime / dur);
    const dkSeekHot = this.isHot("dk-seek");
    fillRR(c, 682, 440, 530, 8, 4, "#0d1b24");
    fillRR(c, 682, 440, Math.max(8, 530 * ratio), 8, 4, "#d6a44a");
    circle(c, 682 + 530 * ratio, 444, dkSeekHot ? 7.5 : 5, "#eef6fa");
    c.textAlign = "right";
    c.font = `600 10.5px ${FONT_MONO}`;
    c.fillStyle = "#9ab2be";
    c.fillText(`${formatDuration(st.currentTime)} / ${formatDuration(dur)}`, 1312, 444);
    this.addHit(
      "dk-seek",
      678,
      430,
      538,
      26,
      "Kéo hoặc bấm để tua tiến trình bài hát",
      (rx) => {
        const r = Math.max(0, Math.min(1, (rx - 682) / 530));
        st.requestSeek(r * dur);
      },
      true,
    );

    // Up-Next Queue Rows
    c.textAlign = "left";
    c.font = `700 11px ${FONT_UI}`;
    c.fillStyle = "#8aa5b3";
    c.fillText(
      st.lastAdaptationNotice
        ? `⚡ ${st.lastAdaptationNotice}`
        : `TIẾP THEO TRONG CUỘN BĂNG (${st.queue.length} BÀI):`,
      670,
      478,
    );

    const startIdx = Math.max(0, st.queueIndex);
    const slice = st.queue.slice(startIdx, startIdx + 5);
    slice.forEach((item, i) => {
      const qIdx = startIdx + i;
      const ry = 492 + i * 40;
      const isCur = qIdx === st.queueIndex;
      const hot = this.isHot(`q-${qIdx}`);
      fillRR(
        c,
        670,
        ry,
        656,
        35,
        6,
        isCur ? "#234760" : hot ? "#1c384a" : "#142734",
      );
      c.textAlign = "left";
      c.font = `700 11.5px ${FONT_UI}`;
      c.fillStyle = isCur ? "#e6be6a" : "#c7d9e1";
      c.fillText(
        this.clipText(c, `${isCur ? "▶" : `${qIdx + 1}.`} ${item.track.title}`, 420),
        684,
        ry + 18,
      );
      c.textAlign = "right";
      c.font = `600 10.5px ${FONT_UI}`;
      c.fillStyle = "#829eab";
      c.fillText(
        `${VOCAL_TYPE_META[item.track.vocalType].shortLabel} • ${item.track.region} • ${formatDuration(item.track.durationSec)}`,
        1312,
        ry + 18,
      );
      this.addHit(`q-${qIdx}`, 670, ry, 656, 35, `Phát: ${item.track.title}`, () =>
        st.jumpToQueueIndex(qIdx),
      );
    });
  }

  private renderLibraryScreen(c: CanvasRenderingContext2D) {
    const st = useAppStore.getState();

    const playableCount = st.tracks.filter(
      (t) => Boolean(t.youtubeId) && matchesGameFilter(t, this.libraryGame),
    ).length;
    const scopedAlbumCount = st.albums.filter(
      (a) => this.libraryGame === "all" || (a.game ?? "genshin") === this.libraryGame,
    ).length;

    // Sub-tabs
    const subTabs: Array<[LibrarySubTab, string]> = [
      ["tracks", `BĂNG LẺ (${playableCount})`],
      ["mixes", "5 AUTO MIX"],
      ["albums", `ALBUM (${scopedAlbumCount})`],
      ["saved", `ĐÃ LƯU (${st.savedPlaylists.length})`],
    ];
    let tx = 670;
    for (const [id, lbl] of subTabs) {
      const w = 136;
      const active = this.librarySubTab === id;
      const hot = this.isHot(`ltab-${id}`);
      fillRR(c, tx, 260, w, 26, 6, active ? "#3979a8" : hot ? "#214054" : "#162c3a");
      this.strokeHotRR(c, tx, 260, w, 26, 6, hot && !active, "#7ec8f2", 1.4);
      c.textAlign = "center";
      c.font = `700 11px ${FONT_UI}`;
      c.fillStyle = active ? "#eef6fa" : "#a9c0cb";
      c.fillText(lbl, tx + w / 2, 273.5);
      this.addHit(`ltab-${id}`, tx, 260, w, 26, lbl, () => {
        this.librarySubTab = id;
        this.libraryOffset = 0;
        this.onNeedRedraw();
      });
      tx += w + 8;
    }

    const scopedRegions = Array.from(
      new Set(
        st.tracks
          .filter((t) => matchesGameFilter(t, this.libraryGame))
          .map((t) => t.region),
      ),
    );
    const allRegions = ["Tất cả vùng", ...scopedRegions];
    const activeReg = allRegions[this.libraryRegionIdx % allRegions.length] ?? "Tất cả vùng";

    if (this.librarySubTab === "tracks" || this.librarySubTab === "albums") {
      // Search Box (670..958) + Game Filter (964..1084) + Region Cycler (1090..1208) + Vocal Cycler (1214..1326)
      const sHot = this.isHot("lib-search");
      fillRR(c, 670, 294, 288, 28, 6, st.searchInputOpen || sHot ? "#102330" : "#0e1d27");
      c.strokeStyle = st.searchInputOpen ? "#d6a44a" : sHot ? "#58b4f5" : "#27475b";
      c.lineWidth = 1.4;
      c.strokeRect(670, 294, 288, 28);
      c.textAlign = "left";
      c.font = `600 10.5px ${FONT_UI}`;
      c.fillStyle = st.libraryQuery ? "#dce9ef" : "#708c9a";
      c.fillText(
        this.clipText(
          c,
          st.libraryQuery ? `Tìm: ${st.libraryQuery}` : "Tìm Moon Halo, Rubia, Wildfire, Sweden...",
          268,
        ),
        680,
        308.5,
      );
      this.addHit("lib-search", 670, 294, 288, 28, "Gõ từ khóa tìm kiếm", () =>
        st.setSearchInputOpen(true),
      );

      // Game Universe Cycler Pill
      const gameOrder: GameFilter[] = ["all", "genshin", "hsr", "hi3", "minecraft"];
      const gameLabels: Record<GameFilter, string> = {
        all: "Game: Tất cả",
        genshin: "✦ Genshin",
        hsr: "❖ Star Rail",
        hi3: "✿ Honkai 3rd",
        minecraft: "▣ Minecraft",
      };
      const gHot = this.isHot("lib-game");
      const gAccent =
        this.libraryGame === "all"
          ? "#d6a44a"
          : GAME_META[this.libraryGame].accentHex;
      fillRR(c, 964, 294, 120, 28, 6, gHot ? "#24475e" : "#162c3a");
      this.strokeHotRR(c, 964, 294, 120, 28, 6, gHot || this.libraryGame !== "all", gAccent, 1.4);
      c.textAlign = "center";
      c.font = `700 10.5px ${FONT_UI}`;
      c.fillStyle = gAccent;
      c.fillText(gameLabels[this.libraryGame], 1024, 308.5);
      this.addHit("lib-game", 964, 294, 120, 28, "Đổi lọc Game (Genshin / HSR / HI3 / Minecraft)", () => {
        this.libraryGame =
          gameOrder[(gameOrder.indexOf(this.libraryGame) + 1) % gameOrder.length];
        this.libraryRegionIdx = 0;
        this.libraryOffset = 0;
        this.onNeedRedraw();
      });

      const rHot = this.isHot("lib-region");
      fillRR(c, 1090, 294, 118, 28, 6, rHot ? "#234358" : "#162c3a");
      this.strokeHotRR(c, 1090, 294, 118, 28, 6, rHot, "#7ec8f2", 1.4);
      c.textAlign = "center";
      c.font = `600 10.5px ${FONT_UI}`;
      c.fillStyle = "#bfd2da";
      c.fillText(this.clipText(c, activeReg, 108), 1149, 308.5);
      this.addHit("lib-region", 1090, 294, 118, 28, "Đổi lọc Vùng đất / Hành tinh", () => {
        this.libraryRegionIdx = (this.libraryRegionIdx + 1) % allRegions.length;
        this.libraryOffset = 0;
        this.onNeedRedraw();
      });

      const vfOrder: VocalFilter[] = ["all", "vocal", "lyrical", "choral", "instrumental"];
      const vfLabels: Record<VocalFilter, string> = {
        all: "Vocal: Tất cả",
        vocal: "Có lời",
        lyrical: "Ca khúc",
        choral: "Hợp xướng",
        instrumental: "Không lời",
      };
      const vHot = this.isHot("lib-vf");
      fillRR(c, 1214, 294, 112, 28, 6, vHot ? "#234358" : "#162c3a");
      this.strokeHotRR(c, 1214, 294, 112, 28, 6, vHot, "#e0b35c", 1.4);
      c.font = `700 10.5px ${FONT_UI}`;
      c.fillStyle = "#e0b35c";
      c.fillText(vfLabels[this.libraryVocal], 1270, 308.5);
      this.addHit("lib-vf", 1214, 294, 112, 28, "Đổi lọc Có lời / Không lời", () => {
        this.libraryVocal = vfOrder[(vfOrder.indexOf(this.libraryVocal) + 1) % vfOrder.length];
        this.libraryOffset = 0;
        this.onNeedRedraw();
      });
    }

    const q = st.libraryQuery.trim().toLowerCase();

    if (this.librarySubTab === "tracks") {
      const list = st.tracks.filter((t) => {
        if (!t.youtubeId) return false;
        if (!matchesGameFilter(t, this.libraryGame)) return false;
        if (!matchesVocalFilter(t, this.libraryVocal)) return false;
        if (activeReg && activeReg !== "Tất cả vùng" && t.region !== activeReg) return false;
        if (q) {
          const gLabel = GAME_META[t.game ?? "genshin"].label;
          const hay = `${t.title} ${t.altTitle ?? ""} ${t.album} ${t.region} ${gLabel} ${t.composers.join(" ")} ${t.vocalists.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const pageSize = 7;
      const maxOffset = Math.max(0, list.length - pageSize);
      const offset = Math.min(this.libraryOffset, maxOffset);
      const visible = list.slice(offset, offset + pageSize);

      visible.forEach((t, i) => {
        const ry = 332 + i * 45;
        const isCur = st.currentTrack?.id === t.id;
        const hot = this.isHot(`trk-${t.id}`);
        const gMeta = GAME_META[t.game ?? "genshin"];
        fillRR(c, 670, ry, 616, 40, 6, isCur ? "#254962" : hot ? "#214258" : "#142734");
        this.strokeHotRR(c, 670, ry, 616, 40, 6, hot, gMeta.accentHex, 1.5);
        c.textAlign = "left";
        c.font = `700 12px ${FONT_UI}`;
        c.fillStyle = isCur ? "#e7be6c" : hot ? "#f0f8fc" : "#d0e0e7";
        c.fillText(this.clipText(c, t.title, 340), 684, ry + 15);
        c.font = `500 10px ${FONT_UI}`;
        c.fillStyle = "#809ca9";
        c.fillText(
          this.clipText(
            c,
            `[${gMeta.shortLabel}] ${VOCAL_TYPE_META[t.vocalType].shortLabel} • ${t.region} • ${t.album}`,
            395,
          ),
          684,
          ry + 30,
        );
        if (hot) {
          fillRR(c, 1188, ry + 8, 88, 24, 5, "#d6a44a");
          c.textAlign = "center";
          c.font = `800 10px ${FONT_UI}`;
          c.fillStyle = "#0e1c24";
          c.fillText("▶ ĐÚT BĂNG", 1232, ry + 20.5);
        } else {
          c.textAlign = "right";
          c.font = `600 10.5px ${FONT_MONO}`;
          c.fillStyle = "#91abb7";
          c.fillText(formatDuration(t.durationSec), 1274, ry + 21);
        }

        this.addHit(`trk-${t.id}`, 670, ry, 616, 40, `Đút băng: ${t.title}`, () =>
          st.insertTapeAndPlayTrack(t),
        );
      });

      // Scroll buttons on right
      fillRR(c, 1294, 332, 32, 145, 6, this.isHot("scr-up") ? "#26485e" : "#162c3a");
      fillRR(c, 1294, 486, 32, 161, 6, this.isHot("scr-dn") ? "#26485e" : "#162c3a");
      c.textAlign = "center";
      c.font = `800 14px ${FONT_UI}`;
      c.fillStyle = "#bfd2da";
      c.fillText("▲", 1310, 404);
      c.fillText("▼", 1310, 566);
      this.addHit("scr-up", 1294, 332, 32, 145, "Cuộn lên", () => {
        this.libraryOffset = Math.max(0, offset - 6);
        this.onNeedRedraw();
      });
      this.addHit("scr-dn", 1294, 486, 32, 161, "Cuộn xuống", () => {
        this.libraryOffset = Math.min(maxOffset, offset + 6);
        this.onNeedRedraw();
      });

      c.textAlign = "left";
      c.font = `600 10.5px ${FONT_MONO}`;
      c.fillStyle = "#7b96a3";
      c.fillText(
        `Hiển thị ${list.length ? offset + 1 : 0}–${Math.min(list.length, offset + pageSize)} / ${list.length} băng (Cuộn chuột để lướt nhanh)`,
        670,
        668,
      );
      return;
    }

    if (this.librarySubTab === "mixes") {
      st.autoMixes.slice(0, 5).forEach((mix, i) => {
        const ry = 298 + i * 74;
        const hot = this.isHot(`mix-${mix.id}`);
        fillRR(c, 670, ry, 656, 66, 8, hot ? "#203f53" : "#152936");
        c.textAlign = "left";
        c.font = `800 13px ${FONT_UI}`;
        c.fillStyle = "#dfebef";
        c.fillText(this.clipText(c, mix.title, 480), 686, ry + 24);
        c.font = `500 11px ${FONT_UI}`;
        c.fillStyle = "#87a3b1";
        c.fillText(this.clipText(c, mix.subtitle, 490), 686, ry + 46);

        fillRR(c, 1204, ry + 17, 108, 32, 6, "#d6a44a");
        c.textAlign = "center";
        c.font = `800 11px ${FONT_UI}`;
        c.fillStyle = "#0f1e26";
        c.fillText("▶ ĐÚT BĂNG", 1258, ry + 33.5);

        this.addHit(`mix-${mix.id}`, 670, ry, 656, 66, `Đút băng: ${mix.title}`, () =>
          st.insertTapeAndPlayList(mix.tracks, 0, mix.title),
        );
      });
      return;
    }

    if (this.librarySubTab === "albums") {
      const albs = st.albums.filter((a) => {
        if (this.libraryGame !== "all" && (a.game ?? "genshin") !== this.libraryGame) return false;
        if (activeReg && activeReg !== "Tất cả vùng" && a.primaryRegion !== activeReg) return false;
        if (q && !`${a.title} ${a.primaryRegion}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const pageSize = 7;
      const maxOffset = Math.max(0, albs.length - pageSize);
      const offset = Math.min(this.libraryOffset, maxOffset);
      albs.slice(offset, offset + pageSize).forEach((alb, i) => {
        const ry = 332 + i * 45;
        const hot = this.isHot(`alb-${alb.id}`);
        const gMeta = GAME_META[alb.game ?? "genshin"];
        fillRR(c, 670, ry, 616, 40, 6, hot ? "#203e52" : "#142734");
        this.strokeHotRR(c, 670, ry, 616, 40, 6, hot, gMeta.accentHex, 1.5);
        c.textAlign = "left";
        c.font = `700 12px ${FONT_UI}`;
        c.fillStyle = "#d5e4ea";
        c.fillText(this.clipText(c, alb.title, 410), 684, ry + 15);
        c.font = `500 10px ${FONT_UI}`;
        c.fillStyle = "#829eab";
        c.fillText(
          `[${gMeta.shortLabel}] ${alb.primaryRegion} • ${alb.trackCount} bài (${alb.vocalCount} có lời)`,
          684,
          ry + 30,
        );
        c.textAlign = "right";
        c.font = `700 10.5px ${FONT_UI}`;
        c.fillStyle = "#e0b35c";
        c.fillText("ĐÚT ALBUM ▶", 1272, ry + 21);

        this.addHit(`alb-${alb.id}`, 670, ry, 616, 40, `Đút băng Album: ${alb.title}`, () => {
          const albTracks = st.tracks
            .filter((t) => t.albumId === alb.id && Boolean(t.youtubeId))
            .sort((a, b) => a.disc - b.disc || a.trackNumber - b.trackNumber);
          if (albTracks.length) {
            const scored = albTracks.map((t) =>
              scoreTrack(
                t,
                { moodId: st.settings.activeMood, discoveryDial: st.settings.discoveryDial },
                st.tasteProfile,
              ),
            );
            st.insertTapeAndPlayList(scored, 0, alb.title);
          }
        });
      });

      fillRR(c, 1294, 332, 32, 145, 6, "#162c3a");
      fillRR(c, 1294, 486, 32, 161, 6, "#162c3a");
      c.textAlign = "center";
      c.font = `800 14px ${FONT_UI}`;
      c.fillStyle = "#bfd2da";
      c.fillText("▲", 1310, 404);
      c.fillText("▼", 1310, 566);
      this.addHit("ascr-up", 1294, 332, 32, 145, "Cuộn lên", () => {
        this.libraryOffset = Math.max(0, offset - 6);
        this.onNeedRedraw();
      });
      this.addHit("ascr-dn", 1294, 486, 32, 161, "Cuộn xuống", () => {
        this.libraryOffset = Math.min(maxOffset, offset + 6);
        this.onNeedRedraw();
      });
      return;
    }

    // Saved playlists
    if (st.savedPlaylists.length === 0) {
      c.textAlign = "center";
      c.font = `600 13px ${FONT_UI}`;
      c.fillStyle = "#8aa5b3";
      c.fillText(
        "Chưa có băng nào được lưu. Bấm '+ LƯU BĂNG' ở CH-01 để cất băng yêu thích!",
        998,
        460,
      );
      return;
    }

    st.savedPlaylists.slice(0, 6).forEach((pl, i) => {
      const ry = 298 + i * 62;
      const resolved = pl.trackIds
        .map((id) => st.tracksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t));
      fillRR(c, 670, ry, 580, 54, 7, this.isHot(`sv-${pl.id}`) ? "#203e52" : "#152936");
      c.textAlign = "left";
      c.font = `700 12.5px ${FONT_UI}`;
      c.fillStyle = "#dde9ef";
      c.fillText(this.clipText(c, pl.title, 440), 686, ry + 20);
      c.font = `500 10.5px ${FONT_UI}`;
      c.fillStyle = "#85a0ae";
      c.fillText(`${resolved.length} bài • Lưu trong trình duyệt`, 686, ry + 38);
      this.addHit(`sv-${pl.id}`, 670, ry, 580, 54, `Phát: ${pl.title}`, () =>
        st.playTrackList(resolved, 0),
      );

      fillRR(c, 1258, ry, 68, 54, 7, "#3a2229");
      c.textAlign = "center";
      c.font = `700 11px ${FONT_UI}`;
      c.fillStyle = "#e4939b";
      c.fillText("XÓA", 1292, ry + 28);
      this.addHit(`del-${pl.id}`, 1258, ry, 68, 54, `Xóa ${pl.title}`, () => {
        void st.deleteSavedPlaylist(pl.id);
      });
    });
  }

  private renderDnaScreen(c: CanvasRenderingContext2D) {
    const st = useAppStore.getState();
    const tp = st.tasteProfile;

    // Left Box: 8D Oscilloscope Radar
    fillRR(c, 668, 260, 326, 360, 8, "#132632");

    const scopes: Array<["global" | MoodId, string]> = [
      ["global", "Gu Tổng Thể (Global)"],
      ...MOODS.map((m): [MoodId, string] => [m.id, `Mood: ${m.name}`]),
    ];
    const [scopeKey, scopeLabel] = scopes[this.dnaScopeIdx % scopes.length];

    fillRR(c, 680, 270, 302, 26, 5, this.isHot("dna-scope") ? "#224459" : "#193344");
    c.textAlign = "center";
    c.font = `700 11px ${FONT_UI}`;
    c.fillStyle = "#6ce0a6";
    c.fillText(`${scopeLabel} ▾`, 831, 283.5);
    this.addHit("dna-scope", 680, 270, 302, 26, "Đổi phạm vi biểu đồ Radar 8 chiều", () => {
      this.dnaScopeIdx = (this.dnaScopeIdx + 1) % scopes.length;
      this.onNeedRedraw();
    });

    const vec: AudioFeatures =
      scopeKey === "global" ? tp.globalVector : tp.moodVectors[scopeKey];
    const refVec: AudioFeatures | undefined =
      scopeKey === "global" ? undefined : MOOD_MAP[scopeKey].centroid;

    const rcx = 831;
    const rcy = 456;
    const maxR = 96;
    for (const ringR of [0.25, 0.5, 0.75, 1]) {
      c.beginPath();
      FEATURE_KEYS.forEach((_, idx) => {
        const a = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
        const px = rcx + Math.cos(a) * maxR * ringR;
        const py = rcy + Math.sin(a) * maxR * ringR;
        if (idx === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.closePath();
      c.strokeStyle = "rgba(108, 224, 166, 0.18)";
      c.lineWidth = 1;
      c.stroke();
    }

    FEATURE_KEYS.forEach((k, idx) => {
      const a = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
      line(
        c,
        rcx,
        rcy,
        rcx + Math.cos(a) * maxR,
        rcy + Math.sin(a) * maxR,
        "rgba(108, 224, 166, 0.16)",
        1,
      );
      const lx = rcx + Math.cos(a) * (maxR + 24);
      const ly = rcy + Math.sin(a) * (maxR + 18);
      c.font = `600 9.5px ${FONT_UI}`;
      c.fillStyle = "#95b0bd";
      c.textAlign = Math.abs(lx - rcx) < 12 ? "center" : lx > rcx ? "left" : "right";
      c.fillText(FEATURE_LABELS_VI[k].replace(" (Acoustic)", ""), lx, ly);
    });

    if (refVec) {
      c.beginPath();
      FEATURE_KEYS.forEach((k, idx) => {
        const a = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
        const px = rcx + Math.cos(a) * maxR * refVec[k];
        const py = rcy + Math.sin(a) * maxR * refVec[k];
        if (idx === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.closePath();
      c.setLineDash([4, 4]);
      c.strokeStyle = "rgba(210, 228, 236, 0.45)";
      c.lineWidth = 1.4;
      c.stroke();
      c.setLineDash([]);
    }

    c.beginPath();
    FEATURE_KEYS.forEach((k, idx) => {
      const a = (Math.PI * 2 * idx) / FEATURE_KEYS.length - Math.PI / 2;
      const px = rcx + Math.cos(a) * maxR * vec[k];
      const py = rcy + Math.sin(a) * maxR * vec[k];
      if (idx === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    });
    c.closePath();
    c.fillStyle = "rgba(108, 224, 166, 0.24)";
    c.fill();
    c.strokeStyle = "#6ce0a6";
    c.lineWidth = 2.2;
    c.stroke();

    // Right Column: Vocal Ratio + Regions + Recent Signals
    fillRR(c, 1004, 260, 322, 102, 8, "#132632");
    const vDist = getVocalPreferenceDistribution(tp);
    c.textAlign = "left";
    c.font = `700 11px ${FONT_UI}`;
    c.fillStyle = "#b8cdd6";
    c.fillText("TỶ LỆ CÓ LỜI / KHÔNG LỜI ĐÃ HỌC", 1016, 278);

    const barW = 298;
    const wLyr = barW * vDist.lyrical;
    const wCho = barW * vDist.choral;
    const wIns = barW * vDist.instrumental;
    fillRR(c, 1016, 294, barW, 14, 4, "#0d1b24");
    c.fillStyle = "#e0b35c";
    c.fillRect(1016, 294, wLyr, 14);
    c.fillStyle = "#9c7ce0";
    c.fillRect(1016 + wLyr, 294, wCho, 14);
    c.fillStyle = "#4fa4dc";
    c.fillRect(1016 + wLyr + wCho, 294, wIns, 14);

    c.font = `600 10px ${FONT_MONO}`;
    c.fillStyle = "#e0b35c";
    c.fillText(`Ca khúc ${Math.round(vDist.lyrical * 100)}%`, 1016, 326);
    c.fillStyle = "#b59df0";
    c.fillText(`Hợp xướng ${Math.round(vDist.choral * 100)}%`, 1114, 326);
    c.fillStyle = "#6bb7e8";
    c.fillText(`Không lời ${Math.round(vDist.instrumental * 100)}%`, 1226, 326);

    c.font = `500 10px ${FONT_UI}`;
    c.fillStyle = "#7e9aa7";
    c.fillText(`Đã học ${tp.totalEvents} tín hiệu (chu kỳ suy giảm 14 ngày)`, 1016, 347);

    // Recent Signal Log + Top Regions
    fillRR(c, 1004, 370, 322, 250, 8, "#132632");
    c.textAlign = "left";
    c.font = `700 11px ${FONT_UI}`;
    c.fillStyle = "#6ce0a6";
    c.fillText(`NHẬT KÝ TÍN HIỆU HỌC (${st.recentEvents.length})`, 1016, 389);

    if (st.recentEvents.length === 0) {
      c.font = `500 11px ${FONT_UI}`;
      c.fillStyle = "#7c97a4";
      c.fillText("Hãy thả tim, nghe trọn bài hoặc skip", 1016, 424);
      c.fillText("để thuật toán học gu riêng của bạn!", 1016, 444);
    } else {
      st.recentEvents.slice(0, 6).forEach((ev, idx) => {
        const ey = 412 + idx * 32;
        const trk = st.tracksById[ev.trackId];
        const w = SIGNAL_WEIGHTS[ev.type];
        c.textAlign = "left";
        c.font = `600 10.5px ${FONT_UI}`;
        c.fillStyle = "#cde0e8";
        c.fillText(this.clipText(c, trk?.title ?? ev.trackId, 230), 1016, ey);
        c.font = `500 9.5px ${FONT_UI}`;
        c.fillStyle = "#7b97a4";
        c.fillText(SIGNAL_LABELS_VI[ev.type], 1016, ey + 13);

        c.textAlign = "right";
        c.font = `700 10.5px ${FONT_MONO}`;
        c.fillStyle = w >= 0 ? "#6ce0a6" : "#e5828b";
        c.fillText(w >= 0 ? `+${w.toFixed(2)}` : w.toFixed(2), 1314, ey + 6);
      });
    }

    // Bottom Backup & Reset Controls
    const dnaBtns: Array<[string, string, number, string, () => void]> = [
      ["dna-exp", "XUẤT BACKUP (.JSON)", 210, "#1d3d50", () => this.callbacks.onExportJson()],
      ["dna-imp", "NHẬP BACKUP (.JSON)", 210, "#1d3d50", () => this.callbacks.onImportJson()],
      [
        "dna-rst",
        this.confirmReset ? "XÁC NHẬN XÓA AI?" : "ĐẶT LẠI DỮ LIỆU HỌC",
        216,
        this.confirmReset ? "#9e3844" : "#2c2633",
        () => {
          if (!this.confirmReset) {
            this.confirmReset = true;
            this.onNeedRedraw();
          } else {
            this.confirmReset = false;
            void st.resetLearning();
          }
        },
      ],
    ];

    let bx = 668;
    for (const [id, lbl, w, bg, fn] of dnaBtns) {
      const hot = this.isHot(id);
      const by = hot ? 632.5 : 634;
      fillRR(c, bx, by, w, 38, 7, hot ? "#2f607d" : bg);
      this.strokeHotRR(c, bx, by, w, 38, 7, hot, "#7fe2b0", 1.6);
      c.textAlign = "center";
      c.font = `700 11px ${FONT_UI}`;
      c.fillStyle = "#d9e7ed";
      c.fillText(lbl, bx + w / 2, by + 19.5);
      this.addHit(id, bx, 634, w, 38, lbl, fn);
      bx += w + 10;
    }
  }

  private renderCompanionScreen(c: CanvasRenderingContext2D) {
    const st = useAppStore.getState();
    const activeId: CompanionId = st.settings.companionId ?? "furina";
    const activeSeat: CompanionSeat = st.settings.companionSeat ?? "center";
    const activeSpec = activeId !== "none" ? COMPANION_MAP[activeId] : null;

    // 1. Top Filter Pills (Left) + Seat Position Pills & POV Settings (Right)
    const filterPills: Array<["all" | "genshin" | "hsr", string, number, string]> = [
      ["all", "Tất cả (18)", 78, "#d6a44a"],
      ["genshin", "✦ Genshin", 80, "#56B4F5"],
      ["hsr", "❖ Star Rail", 84, "#E8B858"],
    ];

    let fx = 668;
    for (const [fid, lbl, fw, accent] of filterPills) {
      const isCur = this.companionGameFilter === fid;
      const hot = this.isHot(`comp-gf-${fid}`);
      fillRR(c, fx, 256, fw, 25, 6, isCur ? accent : hot ? "#24475d" : "#152b39");
      this.strokeHotRR(c, fx, 256, fw, 25, 6, hot && !isCur, accent, 1.4);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `700 9.8px ${FONT_UI}`;
      c.fillStyle = isCur ? "#0d1a22" : hot ? "#eef6fa" : "#b9ced8";
      c.fillText(lbl, fx + fw / 2, 269);
      this.addHit(`comp-gf-${fid}`, fx, 256, fw, 25, `Lọc nhân vật: ${lbl}`, () => {
        this.companionGameFilter = fid;
        this.onNeedRedraw();
      });
      fx += fw + 4;
    }

    // Solo / Turn-off Companion pill
    const soloActive = activeId === "none";
    const soloHot = this.isHot("comp-none");
    const soloW = 84;
    fillRR(
      c,
      fx,
      256,
      soloW,
      25,
      6,
      soloActive ? "#d9776c" : soloHot ? "#3a2b34" : "#1b2833",
    );
    this.strokeHotRR(c, fx, 256, soloW, 25, 6, soloHot && !soloActive, "#f29d94", 1.4);
    c.font = `700 9.5px ${FONT_UI}`;
    c.fillStyle = soloActive ? "#160d10" : soloHot ? "#ffe8e5" : "#b2c4ce";
    c.fillText("✕ Một mình", fx + soloW / 2, 269);
    this.addHit("comp-none", fx, 256, soloW, 25, "Tắt nhân vật đồng hành (Ngồi một mình)", () =>
      st.setCompanionId("none"),
    );

    // Seat Position Toggles + Live POV Settings Button (Right)
    const seatPills: Array<[CompanionSeat, string, number]> = [
      ["left", "Nép trái", 58],
      ["center", "Giữa lòng", 66],
      ["right", "Nép phải", 58],
    ];
    let sx = 1040;
    for (const [seatId, lbl, sw] of seatPills) {
      const isCur = activeSeat === seatId;
      const hot = this.isHot(`comp-seat-${seatId}`);
      fillRR(c, sx, 256, sw, 25, 6, isCur ? "#68cc9c" : hot ? "#234759" : "#142936");
      this.strokeHotRR(c, sx, 256, sw, 25, 6, hot && !isCur, "#68cc9c", 1.4);
      c.font = `700 9.5px ${FONT_UI}`;
      c.fillStyle = isCur ? "#0c1e18" : hot ? "#eaf8f2" : "#9fb8c4";
      c.fillText(lbl, sx + sw / 2, 269);
      this.addHit(`comp-seat-${seatId}`, sx, 256, sw, 25, `Đổi vị trí ngồi: ${lbl}`, () =>
        st.setCompanionSeat(seatId),
      );
      sx += sw + 4;
    }

    const povOpen = st.companionConfigOpen;
    const povHot = this.isHot("comp-pov-cfg");
    const povW = 88;
    const povX = 1326 - povW;
    fillRR(
      c,
      povX,
      256,
      povW,
      25,
      6,
      povOpen ? "#58b8f5" : povHot ? "#294d66" : "#183346",
    );
    this.strokeHotRR(c, povX, 256, povW, 25, 6, true, "#74c7ff", 1.4);
    c.font = `800 9.5px ${FONT_UI}`;
    c.fillStyle = povOpen ? "#081926" : "#dff3ff";
    c.fillText("⚙ Chỉnh POV", povX + povW / 2, 269);
    this.addHit(
      "comp-pov-cfg",
      povX,
      256,
      povW,
      25,
      "Mở bảng chỉnh Độ cao, Kích thước, Độ sáng 2D & tương tác nhân vật",
      () => st.setCompanionConfigOpen(!st.companionConfigOpen),
    );

    // 2. 18-Character Curated Portrait Grid (6 cols x 3 rows)
    const visibleList = COMPANION_ROSTER.filter(
      (item) => this.companionGameFilter === "all" || item.game === this.companionGameFilter,
    );

    const cardW = 103;
    const cardH = 104;
    const gapX = 8;
    const gapY = 8;

    visibleList.slice(0, 18).forEach((spec, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const x = 668 + col * (cardW + gapX);
      const y = 290 + row * (cardH + gapY);
      const selected = activeId === spec.id;
      const hot = this.isHot(`comp-pick-${spec.id}`);
      const cy = hot && !selected ? y - 1.5 : y;

      fillRR(
        c,
        x,
        cy,
        cardW,
        cardH,
        8,
        selected ? "#214359" : hot ? "#1e3c50" : "#142734",
      );
      c.strokeStyle = selected ? spec.accentHex : hot ? spec.accentHex : "#223d4e";
      c.lineWidth = selected ? 2.2 : hot ? 1.7 : 1.1;
      c.beginPath();
      c.roundRect(x, cy, cardW, cardH, 8);
      c.stroke();

      // Portrait thumbnail (54x54)
      const imgSize = 54;
      const ix = x + (cardW - imgSize) / 2;
      const iy = cy + 8;
      fillRR(c, ix, iy, imgSize, imgSize, 10, "#0e1d27");

      const avatarImg = this.getCover(encodeCdnPath(spec.avatarPath));
      if (avatarImg) {
        c.save();
        c.beginPath();
        c.roundRect(ix, iy, imgSize, imgSize, 10);
        c.clip();
        c.drawImage(avatarImg, ix, iy, imgSize, imgSize);
        c.restore();
      } else {
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = `800 16px ${FONT_UI}`;
        c.fillStyle = spec.accentHex;
        c.fillText(spec.shortName.slice(0, 2).toUpperCase(), ix + imgSize / 2, iy + imgSize / 2);
      }

      // Game glyph top-right + Active indicator top-left
      c.textAlign = "right";
      c.font = `700 10px ${FONT_UI}`;
      c.fillStyle = spec.game === "hsr" ? "#E8B858" : "#56B4F5";
      c.fillText(spec.game === "hsr" ? "❖" : "✦", x + cardW - 7, cy + 14);

      if (selected) {
        circle(c, x + 11, cy + 12, 4, spec.accentHex);
      }

      // Character Name & Faction
      c.textAlign = "center";
      c.font = `700 10.5px ${FONT_UI}`;
      c.fillStyle = selected || hot ? "#f2f9fc" : "#c4d6df";
      c.fillText(this.clipText(c, spec.shortName, cardW - 10), x + cardW / 2, cy + 75);

      c.font = `500 8.8px ${FONT_UI}`;
      c.fillStyle = selected ? spec.accentHex : "#7b96a4";
      c.fillText(this.clipText(c, spec.faction, cardW - 10), x + cardW / 2, cy + 91);

      this.addHit(
        `comp-pick-${spec.id}`,
        x,
        y,
        cardW,
        cardH,
        `Mời ${spec.name} (${spec.game === "hsr" ? "Honkai: Star Rail" : "Genshin Impact"}) ngồi nghe nhạc cùng bạn`,
        () => st.setCompanionId(spec.id),
      );
    });

    // 3. Bottom Companion POV Status & Multi-Interaction Bar
    fillRR(c, 668, 626, 658, 56, 8, "#122430");
    if (activeSpec) {
      const posture = st.settings.companionPosture ?? "tv";
      const isFurina = activeSpec.id === "furina";
      const hatOff = Boolean(st.settings.companionHatOff);
      const postureTag =
        posture === "chat"
          ? "Đang ngắm bạn"
          : posture === "sleep"
            ? "Tựa ngực ngủ êm"
            : "Tựa lưng xem TV";

      circle(c, 682, 645, 4.5, activeSpec.accentHex);
      c.textAlign = "left";
      c.font = `800 10.5px ${FONT_UI}`;
      c.fillStyle = "#eef7fb";
      c.fillText(
        this.clipText(
          c,
          `${isFurina ? "♥ Vợ yêu Furina" : activeSpec.shortName} • ${postureTag}`,
          216,
        ),
        692,
        645,
      );
      c.font = `500 9px ${FONT_UI}`;
      c.fillStyle = "#88a4b2";
      c.fillText(
        isFurina
          ? "Xoa đầu, nựng má, chọc chỏm tóc • Alt+Kéo dời chỗ"
          : "Giữ kéo để xoa đầu • Alt+Kéo chỉnh vị trí ngồi",
        692,
        664,
      );

      const playCompanionSong = () => {
        if (isFurina) {
          const vaguelette = st.tracks.find(
            (t) => Boolean(t.youtubeId) && t.title.toLowerCase().includes("vaguelette"),
          );
          if (vaguelette) {
            st.insertTapeAndPlayTrack(vaguelette);
            return;
          }
        }
        const favRegs = activeSpec.favoriteRegions ?? [];
        const candidates = st.tracks.filter(
          (t) =>
            Boolean(t.youtubeId) &&
            (t.game ?? "genshin") === activeSpec.game &&
            (favRegs.length === 0 || favRegs.some((r) => t.region.includes(r))),
        );
        const fallback =
          candidates.length >= 5
            ? candidates
            : st.tracks.filter(
                (t) => Boolean(t.youtubeId) && (t.game ?? "genshin") === activeSpec.game,
              );
        if (fallback.length > 0) {
          const scored = fallback
            .map((t) =>
              scoreTrack(
                t,
                {
                  moodId: st.settings.activeMood,
                  vocalFilter: st.settings.vocalFilter,
                  energyOffset: st.settings.energyOffset,
                  discoveryDial: st.settings.discoveryDial,
                },
                st.tasteProfile,
              ),
            )
            .sort((a, b) => b.score - a.score)
            .slice(0, 25);
          st.insertTapeAndPlayList(
            scored,
            0,
            `Tuyển tập ${activeSpec.faction} cùng ${activeSpec.shortName}`,
          );
        }
      };

      const actBtns: Array<{
        id: string;
        label: string;
        w: number;
        active: boolean;
        gold?: boolean;
        tip: string;
        fn: () => void;
      }> = isFurina
        ? [
            {
              id: "comp-act-caress",
              label: "♥ Nựng má",
              w: 76,
              active: false,
              tip: "Nựng má cưng chiều vợ yêu Furina",
              fn: () => this.callbacks.onTriggerCompanionAction?.("caress"),
            },
            {
              id: "comp-act-hat",
              label: hatOff ? "🎩 Đội mũ" : "🎩 Bỏ mũ",
              w: 74,
              active: hatOff,
              tip: hatOff ? "Đội lại mũ chóp cho Furina" : "Tháo mũ chóp để Furina xõa tóc ở nhà",
              fn: () => st.updateCompanionTuning({ companionHatOff: !hatOff }),
            },
            {
              id: "comp-act-chat",
              label: posture === "chat" ? "⇄ Xem TV" : "⇄ Ngắm bạn",
              w: 82,
              active: posture === "chat",
              tip: "Đổi giữa cùng xem TV và quay mặt ngắm nhau",
              fn: () => st.setCompanionPosture(posture === "chat" ? "tv" : "chat"),
            },
            {
              id: "comp-act-sleep",
              label: posture === "sleep" ? "☀ Dậy" : "☾ Ngủ êm",
              w: 72,
              active: posture === "sleep",
              tip: "Cho Furina nhắm mắt tựa vào ngực anh ngủ êm",
              fn: () => st.setCompanionPosture(posture === "sleep" ? "tv" : "sleep"),
            },
            {
              id: "comp-act-music",
              label: "♫ Vaguelette",
              w: 88,
              active: false,
              gold: true,
              tip: "Bật ngay bản La vaguelette để Furina khẽ hát cùng anh",
              fn: playCompanionSong,
            },
          ]
        : [
            {
              id: "comp-act-pat",
              label: "♥ Xoa đầu",
              w: 80,
              active: false,
              tip: `Xoa đầu ${activeSpec.name}`,
              fn: () => this.callbacks.onTriggerHeadPat?.(),
            },
            {
              id: "comp-act-chat",
              label: posture === "chat" ? "⇄ Xem TV" : "⇄ Quay mặt",
              w: 88,
              active: posture === "chat",
              tip:
                posture === "chat"
                  ? `Cho ${activeSpec.name} quay lại cùng xem TV`
                  : `Cho ${activeSpec.name} quay mặt lại ngắm & nghe nhạc cùng bạn`,
              fn: () => st.setCompanionPosture(posture === "chat" ? "tv" : "chat"),
            },
            {
              id: "comp-act-sleep",
              label: posture === "sleep" ? "☀ Thức dậy" : "☾ Tựa ngủ",
              w: 82,
              active: posture === "sleep",
              tip:
                posture === "sleep"
                  ? `Đánh thức ${activeSpec.name} dậy nhẹ nhàng`
                  : `Cho ${activeSpec.name} nhắm mắt tựa vào lòng bạn ngủ êm`,
              fn: () => st.setCompanionPosture(posture === "sleep" ? "tv" : "sleep"),
            },
            {
              id: "comp-act-music",
              label: "▶ Nhạc gu",
              w: 92,
              active: false,
              gold: true,
              tip: `Bật băng nhạc ${activeSpec.faction} hợp với ${activeSpec.name}`,
              fn: playCompanionSong,
            },
          ];

      const totalBtnW = actBtns.reduce((acc, b, idx) => acc + b.w + (idx > 0 ? 5 : 0), 0);
      let ax = 1318 - totalBtnW;
      for (const b of actBtns) {
        const hot = this.isHot(b.id);
        const bg = b.gold
          ? hot
            ? "#e8bd65"
            : "#d6a44a"
          : b.active
            ? activeSpec.accentHex
            : hot
              ? "#29495e"
              : "#1c3344";
        fillRR(c, ax, 637, b.w, 34, 7, bg);
        if (!b.gold) {
          this.strokeHotRR(c, ax, 637, b.w, 34, 7, hot || b.active, activeSpec.accentHex, 1.3);
        }
        c.textAlign = "center";
        c.font = `800 9.6px ${FONT_UI}`;
        c.fillStyle = b.gold || b.active ? "#0e1b24" : "#eef6fa";
        c.fillText(b.label, ax + b.w / 2, 654.5);
        this.addHit(b.id, ax, 637, b.w, 34, b.tip, b.fn);
        ax += b.w + 5;
      }
    } else {
      c.textAlign = "center";
      c.font = `700 11.5px ${FONT_UI}`;
      c.fillStyle = "#b5cad5";
      c.fillText(
        "Đang ở chế độ Ngồi một mình • Bấm vào bất kỳ nhân vật nào phía trên để mời ngồi cùng bạn!",
        997,
        654,
      );
    }
  }
}
