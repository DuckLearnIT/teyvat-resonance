import {
  LinearMipmapLinearFilter,
  MathUtils,
  NoToneMapping,
  PerspectiveCamera,
  Raycaster,
  SRGBColorSpace,
  Scene,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import familyUrl from "../assets/poster-family.png";
import rightUrl from "../assets/poster-right.png";
import { MOOD_MAP, REGION_ACCENT_COLORS } from "../engine/moods";
import { matchesVocalFilter } from "../engine/recommender";
import { useAppStore } from "../store/useAppStore";
import type { ScoredTrack, Track, TvChannel, VocalFilter } from "../types/music";
import { formatDuration, VOCAL_TYPE_META } from "../utils/format";
import { buildRoom, type Room, type VcrActionId, VCR_STATUS_RECT } from "./build";
import { SCREEN_SHAPE } from "./crtMaterial";
import { CRT_MV_RECT, CrtScreenController } from "./crtRenderer";
import { DEPTH, FOCAL, P, REF_ASPECT, REF_FOV, REF_H, REF_W } from "./frame";

export interface HoverHint {
  kind: "tape" | "vcr" | "knob" | "fader" | "crt";
  title: string;
  subtitle?: string;
  badge?: string;
  accent?: string;
  clientX: number;
  clientY: number;
}

export interface MvViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface EngineOptions {
  reducedMotion: boolean;
  /** CSS pixels per reference pixel, so the HUD can scale with the scene. */
  onScale: (u: number) => void;
  onReady?: () => void;
  onHoverHint?: (hint: HoverHint | null) => void;
  onMvViewport?: (rect: MvViewportRect) => void;
  onExportJson: () => void;
  onImportJson: () => void;
}

type PowerPhase = "on" | "off" | "turningOn" | "turningOff";

interface ResolvedTapeSlot {
  slotIndex: number;
  isMoodMixBox: boolean;
  track: Track | null;
  matchPercent?: number;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
}

interface TapeFlight {
  mode: "insert" | "eject";
  slotIndex: number;
  t0: number;
  durationMs: number;
  fromPos: Vector3;
  fromVertical: boolean;
  committed: boolean;
  onCommit?: () => void;
}

interface TapeDragState {
  slotIndex: number;
  resolved: ResolvedTapeSlot;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  dragging: boolean;
}

const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

const CHANNEL_KNOB_ANGLES: Record<TvChannel, number> = {
  mood: 0.5,
  player: 1.35,
  library: 2.2,
  dna: 3.05,
};

const VOCAL_KNOB_ANGLES: Record<VocalFilter, number> = {
  all: 2.22,
  vocal: 2.85,
  lyrical: 3.45,
  choral: 4.05,
  instrumental: 1.55,
};

const VCR_LABELS: Record<VcrActionId, { title: string; subtitle: string }> = {
  power: { title: "Nguồn VCR / TV", subtitle: "Bật hoặc tắt màn hình CRT" },
  slot: { title: "Khe đút băng VHS", subtitle: "Xem băng đang phát hoặc đút băng Mix hôm nay" },
  prev: { title: "◀◀ Tua bài trước", subtitle: "Quay lại bản nhạc trước trong danh sách" },
  next: { title: "▶▶ Qua bài tiếp", subtitle: "Chuyển bài (AI ghi nhận tín hiệu học gu)" },
  shuffle: { title: "⇄ Trộn bài thông minh", subtitle: "Bật / tắt phát ngẫu nhiên theo mood" },
  eject: { title: "⏏ Nhả băng VHS", subtitle: "Rút băng ra khỏi đầu VCR và về chọn Mood" },
  play: { title: "▶ / ❚❚ Phát & Tạm dừng", subtitle: "Điều khiển đầu phát băng HOYO-MiX" },
  like: { title: "♥ Yêu thích (+2.5 AI)", subtitle: "Dạy thuật toán bạn thích màu âm thanh này" },
  dislike: { title: "✕ Đổi gu (-3.0 AI)", subtitle: "Bỏ qua & điều chỉnh lại hàng đợi tức thì" },
  radio: { title: "◎ Sóng Radio tương đồng", subtitle: "Tạo tuyển tập 25 bài gần nhất với bài đang nghe" },
  mode: { title: "MV / Băng CRT", subtitle: "Đổi giữa xem MV YouTube và giao diện Cassette CRT" },
};

async function loadFonts() {
  if (!("fonts" in document)) return;
  await Promise.allSettled([
    document.fonts.load("800 17px Poppins"),
    document.fonts.load("700 22px Poppins"),
    document.fonts.load('700 16px "Be Vietnam Pro"'),
    document.fonts.load('800 16px "Be Vietnam Pro"'),
    document.fonts.load('700 13px "JetBrains Mono"'),
    document.fonts.load('900 24px "Noto Sans SC"', "信号连接"),
  ]);
}

/** Owns the WebGL renderer, the room, interactive 3D raycasting, and VHS flight physics. */
export class RoomEngine {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(REF_FOV, REF_ASPECT, 5, 600);
  private raycaster = new Raycaster();
  private ndc = new Vector2();
  private projA = new Vector3();
  private projB = new Vector3();

  private room?: Room;
  private crtController: CrtScreenController;
  private unsubscribeStore?: () => void;

  private raf = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private last = 0;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  private power: { phase: PowerPhase; t0: number } = { phase: "on", t0: 0 };
  private connect = { t0: -1 };
  private glitch = { t0: -1 };
  private motionEnabled = true;

  private crtDirty = true;
  private vcrDirty = true;
  private lastCrtAnimDraw = 0;
  private lastVcrAnimDraw = 0;

  private hoveredTapeIndex: number | null = null;
  private insertedSlotIndex: number | null = null;
  private faderDragging = false;
  private tapeDrag: TapeDragState | null = null;
  private tapeFlight: TapeFlight | null = null;
  private lastMvRectKey = "";

  // Cached 28-tape shelf mapping
  private shelfCacheKey = "";
  private shelfSlotsCache: ResolvedTapeSlot[] = [];

  constructor(
    private container: HTMLElement,
    private options: EngineOptions,
  ) {
    this.crtController = new CrtScreenController(
      () => {
        this.crtDirty = true;
      },
      {
        onExportJson: options.onExportJson,
        onImportJson: options.onImportJson,
      },
    );

    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.setClearColor(0x0e1617, 1);

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.opacity = "0";
    canvas.style.transition = options.reducedMotion ? "none" : "opacity 700ms ease-out";
    container.appendChild(canvas);

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();

    window.addEventListener("pointermove", this.onWindowPointerMove);
    window.addEventListener("pointerup", this.onWindowPointerUp);
    document.addEventListener("pointerleave", this.onPointerLeave);
    canvas.addEventListener("pointerdown", this.onCanvasPointerDown);
    canvas.addEventListener("wheel", this.onCanvasWheel, { passive: false });

    this.unsubscribeStore = useAppStore.subscribe((state, prev) => {
      this.crtDirty = true;
      this.vcrDirty = true;
      if (state.staticFlash && !prev.staticFlash && this.isOn) {
        this.flicker();
      }
      if (state.tvPower !== prev.tvPower && state.tvPower !== this.isOn) {
        this.setPhase(
          state.tvPower
            ? this.options.reducedMotion
              ? "on"
              : "turningOn"
            : this.options.reducedMotion
              ? "off"
              : "turningOff",
        );
      }
      if (!state.currentTrack) {
        this.insertedSlotIndex = null;
      }
    });

    void this.init();
  }

  private async init() {
    const loader = new TextureLoader();
    const [family, right] = await Promise.all([
      loader.loadAsync(familyUrl),
      loader.loadAsync(rightUrl),
      loadFonts(),
    ]);
    if (this.disposed) return;
    for (const t of [family, right]) {
      t.colorSpace = SRGBColorSpace;
      t.minFilter = LinearMipmapLinearFilter;
      t.anisotropy = 8;
    }
    this.room = buildRoom({ family, right });
    this.scene.add(this.room.group);
    this.crtDirty = true;
    this.vcrDirty = true;

    if (!this.options.reducedMotion) this.setPhase("turningOn", performance.now() + 250);
    this.raf = requestAnimationFrame(this.frame);
    requestAnimationFrame(() => {
      this.renderer.domElement.style.opacity = "1";
      this.options.onReady?.();
    });
  }

  private resize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const tanV = REF_H / 2 / FOCAL;
    const tanH = REF_W / 2 / FOCAL;
    const half = aspect >= REF_ASPECT ? tanH / aspect : Math.max(tanV, 700 / FOCAL / aspect);
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(half));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.options.onScale(h / (2 * half * FOCAL));
    this.lastMvRectKey = "";
  };

  private getShelfSlots(): ResolvedTapeSlot[] {
    const st = useAppStore.getState();
    const key = [
      st.tracks.length,
      st.queue.length,
      st.queue[0]?.track.id ?? "",
      st.previewMoodPlaylist?.id ?? "",
      st.settings.activeMood,
      st.settings.vocalFilter,
      st.shelfPage,
    ].join("|");

    if (key === this.shelfCacheKey && this.shelfSlotsCache.length === 29) {
      return this.shelfSlotsCache;
    }

    const slots: ResolvedTapeSlot[] = [];
    const primary: ScoredTrack[] =
      st.queue.length > 0 ? st.queue : (st.previewMoodPlaylist?.tracks ?? []);
    const seen = new Set<string>();
    const combined: Array<{ track: Track; matchPercent?: number }> = [];

    for (const item of primary) {
      if (item.track.youtubeId && !seen.has(item.track.id)) {
        seen.add(item.track.id);
        combined.push({ track: item.track, matchPercent: item.matchPercent });
      }
    }

    for (const t of st.tracks) {
      if (t.youtubeId && !seen.has(t.id) && matchesVocalFilter(t, st.settings.vocalFilter)) {
        seen.add(t.id);
        combined.push({ track: t });
      }
    }

    if (combined.length < 28) {
      for (const t of st.tracks) {
        if (t.youtubeId && !seen.has(t.id)) {
          seen.add(t.id);
          combined.push({ track: t });
          if (combined.length >= 28) break;
        }
      }
    }

    const totalPages = Math.max(1, Math.ceil(combined.length / 28));
    const safePage = ((st.shelfPage % totalPages) + totalPages) % totalPages;
    const start = safePage * 28;

    for (let i = 0; i < 28; i++) {
      const entry = combined[(start + i) % Math.max(1, combined.length)];
      if (entry) {
        const { track, matchPercent } = entry;
        const vMeta = VOCAL_TYPE_META[track.vocalType];
        slots.push({
          slotIndex: i,
          isMoodMixBox: false,
          track,
          matchPercent,
          title: track.title,
          subtitle: `${track.album} • ${track.region}`,
          badge: `${vMeta.shortLabel}${matchPercent ? ` • ${matchPercent}% hợp gu` : ""} • Bấm/Kéo đút băng`,
          accent: REGION_ACCENT_COLORS[track.region] ?? "#49A5E8",
        });
      } else {
        slots.push({
          slotIndex: i,
          isMoodMixBox: false,
          track: null,
          title: `Băng HOYO-MiX #${i + 1}`,
          subtitle: "Đang nạp kho băng Genshin Impact...",
          badge: "VHS HI-FI",
          accent: "#49A5E8",
        });
      }
    }

    // Slot 28: flat yellow/orange tape box resting on top of the left speaker
    const moodMeta = MOOD_MAP[st.settings.activeMood];
    slots.push({
      slotIndex: 28,
      isMoodMixBox: true,
      track: null,
      title: `Hộp Băng Mix: ${moodMeta.name}`,
      subtitle: `${st.previewMoodPlaylist?.tracks.length ?? 25} bài chọn lọc theo tâm trạng hôm nay`,
      badge: "Bấm hoặc kéo vào khe VCR để phát ngay",
      accent: moodMeta.accentHex,
    });

    this.shelfCacheKey = key;
    this.shelfSlotsCache = slots;
    return slots;
  }

  private setNdcFromEvent(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  }

  private worldPointToRefPixel(pt: Vector3): { x: number; y: number } {
    const dep = Math.max(-pt.z, 1e-3);
    return {
      x: REF_W / 2 + (FOCAL * pt.x) / dep,
      y: REF_H / 2 - (FOCAL * pt.y) / dep,
    };
  }

  private screenWorldToCrtPixel(pt: Vector3): { x: number; y: number } | null {
    if (!this.room) return null;
    const raw = this.worldPointToRefPixel(pt);
    const sx = Math.max(this.room.crt.uniforms.uSquashX.value, 1e-3);
    const sy = Math.max(this.room.crt.uniforms.uSquashY.value, 1e-3);
    const srcX = SCREEN_SHAPE.cx + (raw.x - SCREEN_SHAPE.cx) / sx;
    const srcY = SCREEN_SHAPE.cy + (raw.y - SCREEN_SHAPE.cy) / sy;
    return { x: srcX, y: srcY };
  }

  private updateFaderFromClientY(clientY: number) {
    if (!this.setNdcFromEvent(window.innerWidth * 0.5, clientY)) return;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const d = DEPTH.tv - 0.45;
    const t = (-d - this.raycaster.ray.origin.z) / this.raycaster.ray.direction.z;
    if (!Number.isFinite(t) || t <= 0) return;
    const worldY = this.raycaster.ray.origin.y + this.raycaster.ray.direction.y * t;
    const refY = REF_H / 2 - (FOCAL * worldY) / d;
    const vol = Math.round(clamp01((724 - refY) / (724 - 562)) * 100);
    const st = useAppStore.getState();
    st.setVolume(vol);
    st.showOsd(`ÂM LƯỢNG TV: ${vol}%`);
  }

  private clientToRefAtDepth(clientX: number, clientY: number, depth: number): Vector3 {
    this.setNdcFromEvent(clientX, clientY);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const t = (-depth - this.raycaster.ray.origin.z) / this.raycaster.ray.direction.z;
    return new Vector3(
      this.raycaster.ray.origin.x + this.raycaster.ray.direction.x * t,
      this.raycaster.ray.origin.y + this.raycaster.ray.direction.y * t,
      -depth,
    );
  }

  private launchTapeInsertion(
    slotIndex: number,
    resolved: ResolvedTapeSlot,
    customStartPos?: Vector3,
  ) {
    if (!this.room) return;
    const handle = this.room.tapeHandles[slotIndex];
    const startPos = customStartPos ? customStartPos.clone() : handle.homePos.clone();

    this.room.updateFlyingCassetteLabel(resolved.title, resolved.subtitle, resolved.accent);
    this.room.flyingCassette.visible = true;
    this.room.flyingCassette.position.copy(startPos);

    if (!this.isOn) {
      this.setPhase(this.options.reducedMotion ? "on" : "turningOn");
    }

    this.insertedSlotIndex = slotIndex < 28 ? slotIndex : null;
    this.tapeFlight = {
      mode: "insert",
      slotIndex,
      t0: performance.now(),
      durationMs: customStartPos ? 380 : 640,
      fromPos: startPos,
      fromVertical: !customStartPos && !handle.isFlatSpeakerTape,
      committed: false,
      onCommit: () => {
        const st = useAppStore.getState();
        this.flicker();
        if (resolved.isMoodMixBox) {
          st.generateAndPlayMood();
        } else if (resolved.track) {
          st.insertTapeAndPlayTrack(resolved.track);
        }
      },
    };
  }

  private launchTapeEject() {
    const st = useAppStore.getState();
    if (!this.room || !st.currentTrack) {
      st.ejectTape();
      return;
    }

    const targetSlot = this.insertedSlotIndex ?? 0;
    const handle = this.room.tapeHandles[targetSlot] ?? this.room.tapeHandles[0];
    this.room.updateFlyingCassetteLabel(
      st.currentTrack.title,
      st.currentTrack.album,
      REGION_ACCENT_COLORS[st.currentTrack.region] ?? "#49A5E8",
    );
    this.room.flyingCassette.visible = true;

    this.insertedSlotIndex = null;
    st.ejectTape();
    this.flicker();

    this.tapeFlight = {
      mode: "eject",
      slotIndex: targetSlot,
      t0: performance.now(),
      durationMs: 480,
      fromPos: handle.homePos.clone(),
      fromVertical: !handle.isFlatSpeakerTape,
      committed: true,
    };
  }

  private handleVcrAction(action: VcrActionId) {
    const st = useAppStore.getState();
    switch (action) {
      case "power": {
        const next = this.togglePower();
        if (st.tvPower !== next) st.toggleTvPower();
        break;
      }
      case "slot": {
        if (!this.isOn) {
          this.togglePower();
          if (!st.tvPower) st.toggleTvPower();
        }
        if (st.currentTrack) {
          st.setTvChannel("player");
        } else {
          st.generateAndPlayMood();
        }
        break;
      }
      case "prev":
        st.prevTrack();
        break;
      case "next":
        st.nextTrack("manual");
        break;
      case "shuffle":
        st.toggleShuffle();
        st.showOsd(
          useAppStore.getState().settings.shuffle ? "TRỘN BÀI: BẬT" : "TRỘN BÀI: TẮT",
        );
        break;
      case "eject":
        this.launchTapeEject();
        break;
      case "play":
        if (!this.isOn) {
          this.togglePower();
          if (!st.tvPower) st.toggleTvPower();
        }
        st.togglePlayPause();
        break;
      case "like":
        if (st.currentTrack) st.toggleLike(st.currentTrack);
        else st.pushToast("Hãy đút băng bài hát trước khi thả tim.", "info");
        break;
      case "dislike":
        if (st.currentTrack) st.dislikeTrack(st.currentTrack);
        break;
      case "radio":
        if (st.currentTrack) st.startTrackRadio(st.currentTrack);
        else st.generateAndPlayMood();
        break;
      case "mode":
        if (!st.tvBooted || st.tvChannel !== "player") {
          st.setTvChannel("player");
        } else {
          st.setPlayerVisualMode(st.playerVisualMode === "video" ? "deck" : "video");
        }
        break;
    }
  }

  private onWindowPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch") {
      this.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }

    if (this.faderDragging) {
      this.updateFaderFromClientY(e.clientY);
      return;
    }

    if (this.tapeDrag && this.room) {
      this.tapeDrag.clientX = e.clientX;
      this.tapeDrag.clientY = e.clientY;
      const dist = Math.hypot(
        e.clientX - this.tapeDrag.startX,
        e.clientY - this.tapeDrag.startY,
      );
      if (!this.tapeDrag.dragging && dist > 8) {
        this.tapeDrag.dragging = true;
        this.room.updateFlyingCassetteLabel(
          this.tapeDrag.resolved.title,
          this.tapeDrag.resolved.subtitle,
          this.tapeDrag.resolved.accent,
        );
        this.room.flyingCassette.visible = true;
        this.vcrDirty = true;
      }
      if (this.tapeDrag.dragging) {
        const pos = this.clientToRefAtDepth(e.clientX, e.clientY, 82);
        this.room.flyingCassette.position.copy(pos);
        this.room.flyingCassette.rotation.set(0.24, -0.12, 0.04);
        this.renderer.domElement.style.cursor = "grabbing";
        this.options.onHoverHint?.({
          kind: "tape",
          title: this.tapeDrag.resolved.title,
          subtitle: "Thả vào đầu máy VCR hoặc màn hình TV để đút băng!",
          badge: "ĐANG CẦM BĂNG VHS",
          accent: this.tapeDrag.resolved.accent,
          clientX: e.clientX,
          clientY: e.clientY,
        });
        return;
      }
    }

    this.performHoverRaycast(e.clientX, e.clientY);
  };

  private performHoverRaycast(clientX: number, clientY: number) {
    if (!this.room || !this.setNdcFromEvent(clientX, clientY)) return;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.room.interactiveMeshes, false);
    const top = hits.find((h) => h.object.visible);

    let nextTapeHover: number | null = null;
    let nextCrtHover: string | null = null;
    let hint: HoverHint | null = null;
    let cursor = "default";

    if (top) {
      const ud = top.object.userData as {
        kind: "tape" | "knob" | "fader" | "crt" | "vcr";
        tapeIndex?: number;
        knobIndex?: number;
        action?: VcrActionId;
      };

      if (ud.kind === "tape" && typeof ud.tapeIndex === "number") {
        nextTapeHover = ud.tapeIndex;
        cursor = "grab";
        const slots = this.getShelfSlots();
        const slot = slots[ud.tapeIndex];
        if (slot) {
          hint = {
            kind: "tape",
            title: slot.title,
            subtitle: slot.subtitle,
            badge: slot.badge,
            accent: slot.accent,
            clientX,
            clientY,
          };
        }
      } else if (ud.kind === "crt" && this.isOn) {
        const crtPt = this.screenWorldToCrtPixel(top.point);
        if (crtPt) {
          for (let i = this.crtController.hits.length - 1; i >= 0; i--) {
            const r = this.crtController.hits[i];
            if (crtPt.x >= r.x0 && crtPt.x <= r.x1 && crtPt.y >= r.y0 && crtPt.y <= r.y1) {
              nextCrtHover = r.id;
              cursor = "pointer";
              hint = {
                kind: "crt",
                title: r.label,
                subtitle: "Màn hình CRT TV",
                clientX,
                clientY,
              };
              break;
            }
          }
        }
      } else if (ud.kind === "knob") {
        cursor = "pointer";
        const st = useAppStore.getState();
        if (ud.knobIndex === 0) {
          hint = {
            kind: "knob",
            title: "Núm xoay Kênh TV (CH-01 → CH-04)",
            subtitle: `Hiện tại: ${st.tvChannel.toUpperCase()} • Bấm hoặc lăn chuột để chuyển kênh`,
            accent: "#d6a44a",
            clientX,
            clientY,
          };
        } else {
          hint = {
            kind: "knob",
            title: "Núm lọc Nhạc Có Lời / Không Lời",
            subtitle: `Đang lọc: ${st.settings.vocalFilter.toUpperCase()} • Bấm để đổi chế độ`,
            accent: "#65c998",
            clientX,
            clientY,
          };
        }
      } else if (ud.kind === "fader") {
        cursor = "ns-resize";
        const st = useAppStore.getState();
        hint = {
          kind: "fader",
          title: `Cần gạt Âm lượng TV: ${st.settings.muted ? 0 : st.settings.volume}%`,
          subtitle: "Giữ kéo lên / xuống hoặc lăn chuột để chỉnh âm lượng",
          accent: "#e26d5a",
          clientX,
          clientY,
        };
      } else if (ud.kind === "vcr" && ud.action) {
        cursor = "pointer";
        const meta = VCR_LABELS[ud.action];
        hint = {
          kind: "vcr",
          title: meta.title,
          subtitle: meta.subtitle,
          accent: "#68cc9c",
          clientX,
          clientY,
        };
      }
    }

    this.hoveredTapeIndex = nextTapeHover;
    if (this.crtController.hoveredHitId !== nextCrtHover) {
      this.crtController.hoveredHitId = nextCrtHover;
      this.crtDirty = true;
    }
    this.renderer.domElement.style.cursor = cursor;
    this.options.onHoverHint?.(hint);
  }

  private onCanvasPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !this.room || !this.setNdcFromEvent(e.clientX, e.clientY)) return;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.room.interactiveMeshes, false);
    const top = hits.find((h) => h.object.visible);
    if (!top) return;

    const ud = top.object.userData as {
      kind: "tape" | "knob" | "fader" | "crt" | "vcr";
      tapeIndex?: number;
      knobIndex?: number;
      action?: VcrActionId;
    };

    if (ud.kind === "fader") {
      this.faderDragging = true;
      this.updateFaderFromClientY(e.clientY);
      return;
    }

    if (ud.kind === "tape" && typeof ud.tapeIndex === "number") {
      const resolved = this.getShelfSlots()[ud.tapeIndex];
      if (!resolved) return;
      this.tapeDrag = {
        slotIndex: ud.tapeIndex,
        resolved,
        startX: e.clientX,
        startY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        dragging: false,
      };
      return;
    }

    if (ud.kind === "knob") {
      const st = useAppStore.getState();
      if (!this.isOn) {
        this.togglePower();
        if (!st.tvPower) st.toggleTvPower();
      }
      if (ud.knobIndex === 0) st.cycleTvChannel();
      else st.cycleVocalFilter();
      return;
    }

    if (ud.kind === "vcr" && ud.action) {
      this.handleVcrAction(ud.action);
      return;
    }

    if (ud.kind === "crt") {
      const st = useAppStore.getState();
      if (!this.isOn) {
        this.togglePower();
        if (!st.tvPower) st.toggleTvPower();
        return;
      }
      const crtPt = this.screenWorldToCrtPixel(top.point);
      if (!crtPt) return;
      for (let i = this.crtController.hits.length - 1; i >= 0; i--) {
        const r = this.crtController.hits[i];
        if (crtPt.x >= r.x0 && crtPt.x <= r.x1 && crtPt.y >= r.y0 && crtPt.y <= r.y1) {
          if (!st.tvBooted) this.pressPlay();
          r.onClick(crtPt.x, crtPt.y);
          this.crtDirty = true;
          return;
        }
      }
    }
  };

  private onWindowPointerUp = (e: PointerEvent) => {
    if (this.faderDragging) {
      this.faderDragging = false;
      return;
    }

    if (this.tapeDrag && this.room) {
      const drag = this.tapeDrag;
      this.tapeDrag = null;
      this.vcrDirty = true;

      if (drag.dragging) {
        const worldAtVcr = this.clientToRefAtDepth(e.clientX, e.clientY, DEPTH.vcr);
        const refPx = this.worldPointToRefPixel(worldAtVcr);
        // Dropped onto TV or VCR area -> insert into VCR!
        if (refPx.x > 520 && refPx.y > 140) {
          this.launchTapeInsertion(
            drag.slotIndex,
            drag.resolved,
            this.room.flyingCassette.position.clone(),
          );
        } else {
          // Put back on shelf
          this.room.flyingCassette.visible = false;
          useAppStore.getState().showOsd("ĐÃ ĐẶT LẠI BĂNG LÊN KỆ");
        }
      } else {
        // Simple click -> smoothly pull out of shelf and slide into VCR!
        this.launchTapeInsertion(drag.slotIndex, drag.resolved);
      }
      this.performHoverRaycast(e.clientX, e.clientY);
    }
  };

  private onCanvasWheel = (e: WheelEvent) => {
    if (!this.room || !this.setNdcFromEvent(e.clientX, e.clientY)) return;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.room.interactiveMeshes, false);
    const top = hits.find((h) => h.object.visible);
    if (!top) return;

    const ud = top.object.userData as {
      kind: "tape" | "knob" | "fader" | "crt" | "vcr";
      knobIndex?: number;
    };
    const st = useAppStore.getState();

    if (ud.kind === "crt" && this.crtController.scroll(e.deltaY)) {
      e.preventDefault();
      return;
    }

    if (ud.kind === "tape") {
      e.preventDefault();
      const totalPages = Math.max(1, Math.ceil(Math.max(28, st.tracks.length) / 28));
      const nextPage =
        (((st.shelfPage + (e.deltaY > 0 ? 1 : -1)) % totalPages) + totalPages) % totalPages;
      st.setShelfPage(nextPage);
      st.showOsd(`KỆ BĂNG VHS • TRANG ${nextPage + 1}/${totalPages}`);
      this.performHoverRaycast(e.clientX, e.clientY);
      return;
    }

    if (ud.kind === "fader") {
      e.preventDefault();
      const step = e.deltaY < 0 ? 5 : -5;
      const vol = Math.max(0, Math.min(100, st.settings.volume + step));
      st.setVolume(vol);
      st.showOsd(`ÂM LƯỢNG TV: ${vol}%`);
      return;
    }

    if (ud.kind === "knob") {
      e.preventDefault();
      if (ud.knobIndex === 0) st.cycleTvChannel();
      else st.cycleVocalFilter();
    }
  };

  private onPointerLeave = () => {
    this.pointer.tx = 0;
    this.pointer.ty = 0;
    this.hoveredTapeIndex = null;
    if (this.crtController.hoveredHitId !== null) {
      this.crtController.hoveredHitId = null;
      this.crtDirty = true;
    }
    this.options.onHoverHint?.(null);
  };

  private setPhase(phase: PowerPhase, t0 = performance.now()) {
    this.power = { phase, t0 };
    this.vcrDirty = true;
  }

  get isOn() {
    return this.power.phase === "on" || this.power.phase === "turningOn";
  }

  /** Toggles the set with a CRT collapse / warm-up. Returns the new state. */
  togglePower() {
    if (this.isOn) {
      this.setPhase(this.options.reducedMotion ? "off" : "turningOff");
      this.connect.t0 = -1;
      return false;
    }
    this.setPhase(this.options.reducedMotion ? "on" : "turningOn");
    return true;
  }

  /** "Press to Play": pulses Wi-Fi on title screen and opens CH-01 Mood screen. */
  pressPlay() {
    if (!this.isOn) {
      this.togglePower();
    }
    this.connect.t0 = performance.now();
    if (!this.options.reducedMotion) this.glitch.t0 = performance.now();
  }

  /** Re-sync: burst of static + connection pulse. */
  resync() {
    if (!this.isOn) return;
    this.glitch.t0 = performance.now();
    this.connect.t0 = performance.now() + 250;
  }

  /** Settings toggle for ambient camera drift / pointer parallax. */
  setMotion(on: boolean) {
    this.motionEnabled = on;
    return on;
  }

  /** Short burst of static. */
  flicker() {
    if (this.isOn) this.glitch.t0 = performance.now();
  }

  private updateTapeAndControlMeshes(now: number, dt: number) {
    const room = this.room!;
    const st = useAppStore.getState();
    const lerpFast = 1 - Math.exp(-dt * 14);

    // 1. Update 28 shelf tapes + speaker mix box
    for (const h of room.tapeHandles) {
      if (h.isFlatSpeakerTape) {
        const targetOp = this.hoveredTapeIndex === h.index ? 0.22 : 0;
        h.material.opacity += (targetOp - h.material.opacity) * lerpFast;
        continue;
      }

      const isDraggedOut =
        this.tapeDrag?.dragging && this.tapeDrag.slotIndex === h.index;
      const isInserted =
        this.insertedSlotIndex === h.index && Boolean(st.currentTrack);
      const isFlyingThis =
        this.tapeFlight !== null && this.tapeFlight.slotIndex === h.index;

      h.mesh.visible = !(isDraggedOut || isInserted || isFlyingThis);

      const isHot = this.hoveredTapeIndex === h.index;
      const targetPos = isHot
        ? P(h.refCenter.x, h.refCenter.y, h.refCenter.d - 3.6)
        : h.homePos;
      const targetScale = isHot ? 1.035 : 1;
      h.mesh.position.lerp(targetPos, lerpFast);
      const nextScale = h.mesh.scale.x + (targetScale - h.mesh.scale.x) * lerpFast;
      h.mesh.scale.setScalar(nextScale);
    }

    // 2. Update 3D VHS Flight Animation (shelf <-> VCR slot mouth)
    if (this.tapeFlight) {
      const f = this.tapeFlight;
      const p = clamp01((now - f.t0) / f.durationMs);
      const mouthFront = P(1168, 924, DEPTH.vcr - 4.4);
      const mouthInside = P(1168, 924, DEPTH.vcr + 7.5);

      if (f.mode === "insert") {
        if (p < 0.62) {
          const k = easeInOut(p / 0.62);
          room.flyingCassette.position.lerpVectors(f.fromPos, mouthFront, k);
          // Arc forward in Z so the tape clears the speaker box cleanly
          room.flyingCassette.position.z += Math.sin(k * Math.PI) * 14;
          const rotZ = f.fromVertical ? (1 - k) * (Math.PI * 0.5) : 0;
          const rotX = (1 - k) * 0.25 + 0.06;
          room.flyingCassette.rotation.set(rotX, (1 - k) * -0.18, rotZ);
        } else {
          if (!f.committed) {
            f.committed = true;
            f.onCommit?.();
          }
          const k = easeIn((p - 0.62) / 0.38);
          room.flyingCassette.position.lerpVectors(mouthFront, mouthInside, k);
          room.flyingCassette.rotation.set(0.03 * (1 - k), 0, 0);
        }
        if (p >= 1) {
          room.flyingCassette.visible = false;
          this.tapeFlight = null;
        }
      } else {
        // Eject back to shelf
        if (p < 0.42) {
          const k = easeOut(p / 0.42);
          room.flyingCassette.position.lerpVectors(mouthInside, mouthFront, k);
          room.flyingCassette.rotation.set(0.04 * k, 0, 0);
        } else {
          const k = easeInOut((p - 0.42) / 0.58);
          room.flyingCassette.position.lerpVectors(mouthFront, f.fromPos, k);
          room.flyingCassette.position.z += Math.sin(k * Math.PI) * 12;
          const rotZ = f.fromVertical ? k * (Math.PI * 0.5) : 0;
          room.flyingCassette.rotation.set(0.06 + k * 0.16, 0, rotZ);
        }
        if (p >= 1) {
          room.flyingCassette.visible = false;
          this.tapeFlight = null;
        }
      }
    }

    // 3. Smoothly rotate 3D TV Knobs & slide Volume Fader Cap
    if (room.knobGroups.length >= 2) {
      const targetCh = -(CHANNEL_KNOB_ANGLES[st.tvChannel] ?? 0.5);
      const targetVo = -(VOCAL_KNOB_ANGLES[st.settings.vocalFilter] ?? 2.22);
      room.knobGroups[0].rotation.z += (targetCh - room.knobGroups[0].rotation.z) * lerpFast;
      room.knobGroups[1].rotation.z += (targetVo - room.knobGroups[1].rotation.z) * lerpFast;
    }

    const effectiveVol = st.settings.muted ? 0 : st.settings.volume;
    const faderRefY = 724 - (effectiveVol / 100) * (724 - 562);
    const targetFaderPos = P(1550, faderRefY, DEPTH.tv - 0.45);
    room.faderCapMesh.position.lerp(targetFaderPos, lerpFast);
  }

  private updateVcrStatusTexture(now: number) {
    const room = this.room!;
    const st = useAppStore.getState();
    const dragging = Boolean(this.tapeDrag?.dragging);
    const needAnim = this.isOn && st.isPlaying && Boolean(st.currentTrack);

    if (!this.vcrDirty && !(needAnim && now - this.lastVcrAnimDraw > 65)) {
      return;
    }
    this.vcrDirty = false;
    this.lastVcrAnimDraw = now;

    const c = room.vcrStatusCtx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, room.vcrStatusCanvas.width, room.vcrStatusCanvas.height);

    if ((!this.isOn || !st.tvBooted) && !dragging) {
      c.restore();
      room.vcrStatusTex.needsUpdate = true;
      return;
    }

    c.setTransform(2, 0, 0, 2, -VCR_STATUS_RECT.x0 * 2, -VCR_STATUS_RECT.y0 * 2);

    if (dragging) {
      c.strokeStyle = "rgba(232, 186, 98, 0.9)";
      c.lineWidth = 2.2;
      c.setLineDash([8, 5]);
      c.strokeRect(880, 900, 578, 54);
      c.setLineDash([]);
      c.fillStyle = "rgba(232, 186, 98, 0.14)";
      c.fillRect(880, 900, 578, 54);
      c.font = '800 13px "Be Vietnam Pro", Poppins, sans-serif';
      c.fillStyle = "#f2cb7c";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("▼ THẢ CUỘN BĂNG VÀO KHE VCR ĐỂ XEM ▼", 1169, 927);
    } else if (st.currentTrack) {
      // Loaded cassette spine glow + VFD timecode inside VCR window
      c.fillStyle = "rgba(18, 38, 36, 0.72)";
      c.fillRect(884, 908, 568, 38);
      c.fillStyle = st.isPlaying ? "#5ad896" : "#d6a44a";
      c.beginPath();
      c.arc(902, 927, 4.2, 0, Math.PI * 2);
      c.fill();

      c.font = '700 11.5px "JetBrains Mono", monospace';
      c.fillStyle = "#7fe2b0";
      c.textAlign = "left";
      c.textBaseline = "middle";
      const timeStr = `${formatDuration(st.currentTime)} / ${formatDuration(st.duration || st.currentTrack.durationSec)}`;
      c.fillText(st.isPlaying ? `PLAY  ${timeStr}` : `PAUSE ${timeStr}`, 915, 927.5);

      c.textAlign = "right";
      c.font = '600 11px "Be Vietnam Pro", Poppins, sans-serif';
      c.fillStyle = "#9ec0cb";
      const shortTitle =
        st.currentTrack.title.length > 34
          ? `${st.currentTrack.title.slice(0, 33)}…`
          : st.currentTrack.title;
      c.fillText(shortTitle, 1442, 927.5);

      // Animated 8x5 VU level cells on right VCR grille [1633..1798, 905..952]
      const tSec = now / 1000;
      for (let col = 0; col < 8; col++) {
        const level = st.isPlaying
          ? Math.min(
              5,
              Math.max(
                1,
                Math.round(
                  2.4 +
                    1.6 * Math.sin(tSec * 6.5 + col * 0.85) +
                    1.1 * Math.cos(tSec * 10.2 - col * 1.3),
                ),
              ),
            )
          : 1;
        for (let row = 0; row < 5; row++) {
          const fromBottom = 4 - row;
          if (fromBottom >= level) continue;
          c.fillStyle =
            fromBottom >= 4
              ? "rgba(226, 109, 90, 0.78)"
              : fromBottom >= 3
                ? "rgba(214, 164, 74, 0.75)"
                : "rgba(90, 216, 150, 0.72)";
          c.fillRect(1633 + col * 21, 905 + row * 10, 17, 6);
        }
      }
    }

    c.restore();
    room.vcrStatusTex.needsUpdate = true;
  }

  private updateMvViewportProjection() {
    if (!this.options.onMvViewport) return;
    const st = useAppStore.getState();
    const visible =
      this.power.phase === "on" &&
      st.tvBooted &&
      st.tvChannel === "player" &&
      st.playerVisualMode === "video" &&
      Boolean(st.currentTrack?.youtubeId);

    if (!visible) {
      if (this.lastMvRectKey !== "hidden") {
        this.lastMvRectKey = "hidden";
        this.options.onMvViewport({ left: 0, top: 0, width: 0, height: 0, visible: false });
      }
      return;
    }

    const cw = this.container.clientWidth;
    const ch = this.container.clientHeight;
    if (!cw || !ch) return;

    this.projA.copy(P(CRT_MV_RECT.x0, CRT_MV_RECT.y0, DEPTH.screen)).project(this.camera);
    this.projB.copy(P(CRT_MV_RECT.x1, CRT_MV_RECT.y1, DEPTH.screen)).project(this.camera);

    const left = (this.projA.x * 0.5 + 0.5) * cw;
    const top = (-this.projA.y * 0.5 + 0.5) * ch;
    const right = (this.projB.x * 0.5 + 0.5) * cw;
    const bottom = (-this.projB.y * 0.5 + 0.5) * ch;
    const width = Math.max(0, right - left);
    const height = Math.max(0, bottom - top);

    const key = `${left.toFixed(1)}|${top.toFixed(1)}|${width.toFixed(1)}|${height.toFixed(1)}`;
    if (key !== this.lastMvRectKey) {
      this.lastMvRectKey = key;
      this.options.onMvViewport({ left, top, width, height, visible: true });
    }
  }

  private updateScreen(now: number) {
    const room = this.room!;
    const st = useAppStore.getState();

    // Redraw dynamic 2D CRT texture when dirty or when cassette visualizer is animating
    const animPlayer =
      this.isOn &&
      st.tvBooted &&
      st.tvChannel === "player" &&
      st.playerVisualMode === "deck" &&
      st.isPlaying;

    if (this.crtDirty || (animPlayer && now - this.lastCrtAnimDraw > 33)) {
      this.crtDirty = false;
      this.lastCrtAnimDraw = now;
      const isTitle = this.crtController.render(room.crtCanvas, room.crtCtx, now / 1000);
      room.crt.uniforms.uTitleOverlay.value = isTitle ? 1 : 0;
      room.crtTexture.needsUpdate = true;
    }

    const u = room.crt.uniforms;
    const { phase, t0 } = this.power;
    const e = Math.max(0, (now - t0) / 1000);
    let squashX = 1;
    let squashY = 1;
    let bright = 1;
    let picture = 1;
    let noise = 0;
    let led = 1;

    if (phase === "off") {
      picture = 0;
      led = 0;
    } else if (phase === "turningOff") {
      const k = clamp01(e / 0.5);
      if (k < 0.55) {
        const s = k / 0.55;
        squashY = 1 - 0.994 * easeIn(s);
        bright = 1 + 1.8 * s;
      } else {
        const s = (k - 0.55) / 0.45;
        squashY = 0.006;
        squashX = 1 - easeIn(s);
        bright = 2.8 - 1.2 * s;
      }
      led = 1 - k;
      if (k >= 1) this.setPhase("off");
    } else if (phase === "turningOn") {
      if (now < t0) {
        picture = 0;
        led = 0;
      } else {
        const k = clamp01(e / 0.95);
        if (k < 0.2) {
          const s = k / 0.2;
          squashX = easeOut(s);
          squashY = 0.006;
          bright = 3;
        } else if (k < 0.58) {
          const s = (k - 0.2) / 0.38;
          squashY = 0.006 + 0.994 * easeOut(s);
          bright = 3 - 1.9 * s;
        } else {
          const s = (k - 0.58) / 0.42;
          bright = 1.1 - 0.1 * s;
          noise = 0.22 * (1 - s);
        }
        led = clamp01(k * 4);
        if (k >= 1) this.setPhase("on");
      }
    }

    if (this.glitch.t0 > 0) {
      const g = (now - this.glitch.t0) / 1000;
      if (g > 0.7) this.glitch.t0 = -1;
      else if (g > 0) {
        noise = Math.max(noise, 0.5 * Math.exp(-g * 7));
        bright *= 1 + 0.25 * Math.exp(-g * 9) * Math.sin(g * 90);
      }
    }

    let connect = 0;
    if (this.connect.t0 > 0) {
      const c = (now - this.connect.t0) / 1000;
      if (c > 4.2) this.connect.t0 = -1;
      else if (c > 0) connect = clamp01(c / 0.3) * clamp01((4.2 - c) / 0.6);
    }

    u.uSquashX.value = squashX;
    u.uSquashY.value = squashY;
    u.uBright.value = bright;
    u.uPicture.value = picture;
    u.uNoise.value = noise;
    u.uConnect.value = connect;
    u.uTime.value = now / 1000;
    room.led.opacity = led;
    return connect;
  }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.room) return;

    const t = now / 1000;
    const dt = Math.min(0.05, Math.max(0, t - this.last));
    this.last = t;

    const connect = this.updateScreen(now);
    this.updateTapeAndControlMeshes(now, dt);
    this.updateVcrStatusTexture(now);

    const motion = this.options.reducedMotion || !this.motionEnabled ? 0 : 1;
    const follow = 1 - Math.exp(-dt * 2.5);
    this.pointer.x += (this.pointer.tx * motion - this.pointer.x) * follow;
    this.pointer.y += (this.pointer.ty * motion - this.pointer.y) * follow;
    const idleX = motion * (Math.sin(t * 0.23) * 0.35 + Math.sin(t * 0.11 + 2) * 0.2);
    const idleY = motion * Math.sin(t * 0.17 + 1.3) * 0.18;
    const push = motion * 3.2 * Math.sin((Math.PI / 2) * connect);
    this.camera.position.set(idleX + this.pointer.x * 1.5, idleY - this.pointer.y * 0.7, -push);
    this.camera.lookAt(0, 0, -105);

    this.renderer.render(this.scene, this.camera);
    this.updateMvViewportProjection();
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unsubscribeStore?.();
    this.resizeObserver.disconnect();
    window.removeEventListener("pointermove", this.onWindowPointerMove);
    window.removeEventListener("pointerup", this.onWindowPointerUp);
    document.removeEventListener("pointerleave", this.onPointerLeave);
    this.renderer.domElement.removeEventListener("pointerdown", this.onCanvasPointerDown);
    this.renderer.domElement.removeEventListener("wheel", this.onCanvasWheel);
    this.room?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
