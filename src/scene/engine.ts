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
import { matchesGameFilter, matchesVocalFilter } from "../engine/recommender";
import { furinaVoiceDirector } from "../player/furinaVoiceDirector";
import { useAppStore } from "../store/useAppStore";
import type { ScoredTrack, Track, TvChannel, VocalFilter } from "../types/music";
import { formatDuration, GAME_META, VOCAL_TYPE_META } from "../utils/format";
import { playHoverTick, playTapeGrab } from "../utils/vhsSfx";
import { buildRoom, type Room, type VcrActionId, VCR_STATUS_RECT } from "./build";
import { CompanionController, type HitZone } from "./companionController";
import { SCREEN_SHAPE } from "./crtMaterial";
import { CRT_MV_RECT, CrtScreenController, type CrtHitRegion } from "./crtRenderer";
import { DEPTH, FOCAL, P, REF_ASPECT, REF_FOV, REF_H, REF_W } from "./frame";

export interface HoverHint {
  kind: "tape" | "vcr" | "knob" | "fader" | "crt" | "companion";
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
  onPowerSaveChange?: (ecoActive: boolean) => void;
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
  vocalLabel: string;
  brandHeader?: string;
  coverUrl?: string;
}

interface TapeFlight {
  mode: "insert" | "eject";
  slotIndex: number;
  t0: number;
  durationMs: number;
  fromPos: Vector3;
  fromRot: Vector3;
  shelfClearPos: Vector3;
  fromShelf: boolean;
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
  downTime: number;
  dragging: boolean;
  springPos: Vector3;
  springVel: Vector3;
  rot: Vector3;
}

const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function quadBezier3(out: Vector3, a: Vector3, b: Vector3, c: Vector3, t: number): Vector3 {
  const u = 1 - t;
  out.set(
    u * u * a.x + 2 * u * t * b.x + t * t * c.x,
    u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    u * u * a.z + 2 * u * t * b.z + t * t * c.z,
  );
  return out;
}

const CHANNEL_KNOB_ANGLES: Record<TvChannel, number> = {
  mood: 0.5,
  player: 1.35,
  library: 2.2,
  dna: 3.05,
  companion: 3.9,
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
  eject: { title: "⏏ Nhả băng VHS", subtitle: "Đẩy băng khỏi đầu VCR bay ngược về kệ" },
  play: { title: "▶ / ❚❚ Phát & Tạm dừng", subtitle: "Điều khiển đầu phát băng HOYO-MiX" },
  like: { title: "♥ Yêu thích (+2.5 AI)", subtitle: "Dạy thuật toán bạn thích màu âm thanh này" },
  dislike: { title: "✕ Đổi gu (-3.0 AI)", subtitle: "Bỏ qua & điều chỉnh lại hàng đợi tức thì" },
  radio: { title: "◎ Sóng Radio tương đồng", subtitle: "Tạo tuyển tập 25 bài gần nhất với bài đang nghe" },
  mode: { title: "MV / Băng CRT", subtitle: "Đổi giữa xem MV gốc và giao diện Cassette CRT" },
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

/** Owns the WebGL renderer, tactile 3D hover/press states, and spring-physics VHS handling. */
export class RoomEngine {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(REF_FOV, REF_ASPECT, 5, 600);
  private raycaster = new Raycaster();
  private ndc = new Vector2();
  private projA = new Vector3();
  private projB = new Vector3();
  private tmpVecA = new Vector3();
  private tmpVecB = new Vector3();

  private room?: Room;
  private companionController: CompanionController;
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

  // Zero-GPU Background Hibernation & Adaptive On-Demand Frame Scheduler
  private pageHidden = typeof document !== "undefined" ? document.hidden : false;
  private windowFocused = typeof document !== "undefined" ? document.hasFocus() : true;
  private activeUntil = 0;
  private needsSingleFrame = true;
  private lastRenderMs = 0;
  public renderCount = 0;

  // Tactile 3D hover & press tracking
  private visibleBottomPy = 1200;
  private hoveredTapeIndex: number | null = null;
  private hoveredVcrAction: VcrActionId | null = null;
  private pressedVcrAction: VcrActionId | null = null;
  private hoveredKnobIndex: number | null = null;
  private hoveredFader = false;
  private hoveredCompanionZone: HitZone | null = null;
  private companionPointerDown: {
    zone: HitZone;
    mode: "interact" | "reposition";
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startOffsetX: number;
    startOffsetY: number;
    downMs: number;
    dragged: boolean;
  } | null = null;
  private lastCompanionClickMs = 0;
  private lastHoverSoundKey = "";

  private insertedSlotIndex: number | null = null;
  private faderDragging = false;
  private crtDraggingHit: CrtHitRegion | null = null;
  private tapeDrag: TapeDragState | null = null;
  private tapeFlight: TapeFlight | null = null;
  private reelSpinAngle = 0;
  private lastMvRectKey = "";

  // Cached 28-tape shelf mapping
  private shelfCacheKey = "";
  private shelfSlotsCache: ResolvedTapeSlot[] = [];

  constructor(
    private container: HTMLElement,
    private options: EngineOptions,
  ) {
    this.companionController = new CompanionController(this.scene, () => {
      if (!this.pageHidden && this.windowFocused) {
        this.wakeLoop(2600);
      }
    });

    this.crtController = new CrtScreenController(
      () => {
        this.crtDirty = true;
        this.needsSingleFrame = true;
        this.ensureLoop();
      },
      {
        onExportJson: options.onExportJson,
        onImportJson: options.onImportJson,
        onTriggerHeadPat: () => this.triggerCompanionPat(),
        onTriggerCompanionAction: (kind) => this.triggerCompanionAction(kind),
      },
    );

    const dpr = window.devicePixelRatio || 1;
    this.renderer = new WebGLRenderer({
      antialias: dpr < 1.35,
      powerPreference: "low-power",
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(dpr, 1.5));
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

    (window as unknown as { __ROOM_ENGINE__?: RoomEngine }).__ROOM_ENGINE__ = this;

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();

    window.addEventListener("pointermove", this.onWindowPointerMove);
    window.addEventListener("pointerup", this.onWindowPointerUp);
    window.addEventListener("focus", this.onWindowFocus);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    document.addEventListener("pointerleave", this.onPointerLeave);
    canvas.addEventListener("pointerdown", this.onCanvasPointerDown);
    canvas.addEventListener("wheel", this.onCanvasWheel, { passive: false });

    this.unsubscribeStore = useAppStore.subscribe((state, prev) => {
      furinaVoiceDirector.configure({
        enabled: state.settings.companionVoiceEnabled ?? true,
        volume: state.settings.companionVoiceVolume ?? 0.9,
        globalMuted: state.settings.muted,
      });

      const isFurinaActive = (state.settings.companionId ?? "furina") === "furina";

      if (!state.currentTrack) {
        this.insertedSlotIndex = null;
      }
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
      if (!state.tvPower && prev.tvPower && isFurinaActive && this.windowFocused) {
        if (furinaVoiceDirector.triggerStateTransition("tv_power_off")) {
          this.wakeLoop(6500);
        }
      }
      if (state.tvBooted && !prev.tvBooted && isFurinaActive && this.windowFocused) {
        window.setTimeout(() => {
          const cur = useAppStore.getState();
          if ((cur.settings.companionId ?? "furina") === "furina" && this.windowFocused) {
            if (furinaVoiceDirector.trySessionGreeting()) {
              this.companionController.triggerAutonomousVoiceGesture(performance.now() / 1000);
              this.wakeLoop(7000);
            }
          }
        }, 1050);
      }

      if (
        isFurinaActive &&
        Boolean(state.settings.companionHatOff) !== Boolean(prev.settings.companionHatOff) &&
        !prev.isLoading
      ) {
        if (
          furinaVoiceDirector.triggerStateTransition(
            state.settings.companionHatOff ? "hat_off" : "hat_on",
          )
        ) {
          this.wakeLoop(6500);
        }
      }

      if (
        isFurinaActive &&
        state.settings.companionPosture !== prev.settings.companionPosture &&
        !prev.isLoading
      ) {
        if (state.settings.companionPosture === "chat") {
          if (furinaVoiceDirector.triggerStateTransition("posture_chat")) {
            this.wakeLoop(6500);
          }
        } else if (state.settings.companionPosture === "sleep") {
          if (furinaVoiceDirector.triggerStateTransition("posture_sleep")) {
            this.wakeLoop(6500);
          }
        }
      }

      if (
        state.settings.companionId !== prev.settings.companionId ||
        state.settings.companionSeat !== prev.settings.companionSeat ||
        state.settings.companionPosture !== prev.settings.companionPosture
      ) {
        this.companionController.setCompanion(
          state.settings.companionId ?? "furina",
          state.settings.companionSeat ?? "center",
          state.settings.companionPosture ?? "tv",
        );
        this.companionController.setSeat(state.settings.companionSeat ?? "center");
        this.companionController.setPosture(state.settings.companionPosture ?? "tv");
      }

      if (state.currentTrack && state.currentTrack !== prev.currentTrack && this.windowFocused) {
        const msg = this.companionController.triggerRoomMusicEvent(
          "tape_insert",
          state.currentTrack,
          performance.now() / 1000,
        );
        if (msg) {
          window.setTimeout(() => useAppStore.getState().showOsd(msg), 650);
        }
      }

      // Check if ONLY playback currentTime/duration ticked so we don't wake GPU 4x/sec!
      const onlyProgressChanged =
        state.currentTime !== prev.currentTime &&
        state.currentTrack === prev.currentTrack &&
        state.isPlaying === prev.isPlaying &&
        state.tvChannel === prev.tvChannel &&
        state.tvBooted === prev.tvBooted &&
        state.playerVisualMode === prev.playerVisualMode &&
        state.osdBanner === prev.osdBanner &&
        state.settings === prev.settings &&
        state.queue === prev.queue &&
        state.tasteProfile === prev.tasteProfile &&
        state.libraryQuery === prev.libraryQuery &&
        state.searchInputOpen === prev.searchInputOpen &&
        state.shelfPage === prev.shelfPage;

      if (onlyProgressChanged) {
        // When hidden or unfocused in another app, spend 0% GPU on timecode ticks!
        if (this.pageHidden || !this.windowFocused) return;
        if (Math.floor(state.currentTime) === Math.floor(prev.currentTime)) return;
        this.vcrDirty = true;
        if (state.tvBooted && state.tvChannel === "player") {
          this.crtDirty = true;
        }
        this.needsSingleFrame = true;
        this.ensureLoop();
        return;
      }

      this.crtDirty = true;
      this.vcrDirty = true;
      this.needsSingleFrame = true;
      if (!this.pageHidden && this.windowFocused) {
        this.ensureLoop();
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
    const initSettings = useAppStore.getState().settings;
    furinaVoiceDirector.configure({
      enabled: initSettings.companionVoiceEnabled ?? true,
      volume: initSettings.companionVoiceVolume ?? 0.9,
      globalMuted: initSettings.muted,
    });
    this.companionController.setCompanion(
      initSettings.companionId ?? "furina",
      initSettings.companionSeat ?? "center",
      initSettings.companionPosture ?? "tv",
    );
    this.crtDirty = true;
    this.vcrDirty = true;
    this.needsSingleFrame = true;

    if (!this.options.reducedMotion) this.setPhase("turningOn", performance.now() + 250);
    this.wakeLoop(1800);
    requestAnimationFrame(() => {
      this.renderer.domElement.style.opacity = "1";
      this.options.onReady?.();
    });
  }

  private ensureLoop() {
    if (
      this.disposed ||
      this.pageHidden ||
      (!this.windowFocused && this.renderCount > 0) ||
      this.raf !== 0
    ) {
      return;
    }
    this.last = performance.now() / 1000;
    this.raf = requestAnimationFrame(this.frame);
  }

  private stopLoop() {
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private wakeLoop(boostMs = 1500) {
    this.needsSingleFrame = true;
    this.activeUntil = Math.max(this.activeUntil, performance.now() + boostMs);
    this.ensureLoop();
  }

  private onVisibilityChange = () => {
    this.pageHidden = document.hidden;
    if (this.pageHidden) {
      // Tab switched to background -> 0.0% WebGL & 2D Canvas GPU!
      this.stopLoop();
      this.activeUntil = 0;
      if (this.lastMvRectKey !== "hidden") {
        this.lastMvRectKey = "hidden";
        this.options.onMvViewport?.({ left: 0, top: 0, width: 0, height: 0, visible: false });
      }
      this.options.onPowerSaveChange?.(true);
    } else {
      this.windowFocused = document.hasFocus();
      this.crtDirty = true;
      this.vcrDirty = true;
      this.lastMvRectKey = "";
      this.options.onPowerSaveChange?.(!this.windowFocused);
      this.wakeLoop(1400);
    }
  };

  private onWindowFocus = () => {
    this.windowFocused = true;
    this.crtDirty = true;
    this.vcrDirty = true;
    this.options.onPowerSaveChange?.(false);
    const st = useAppStore.getState();
    if ((st.settings.companionId ?? "furina") === "furina") {
      if (furinaVoiceDirector.notifyWindowFocus()) {
        this.companionController.triggerAutonomousVoiceGesture(performance.now() / 1000);
        this.wakeLoop(6500);
        return;
      }
    }
    this.wakeLoop(1400);
  };

  private onWindowBlur = () => {
    furinaVoiceDirector.notifyWindowBlur();
    this.windowFocused = false;
    this.activeUntil = 0;
    this.connect.t0 = -1;
    this.glitch.t0 = -1;
    this.hoveredTapeIndex = null;
    this.hoveredVcrAction = null;
    this.hoveredKnobIndex = null;
    this.hoveredFader = false;
    this.options.onHoverHint?.(null);
    this.options.onPowerSaveChange?.(true);
    // Stop continuous WebGL rendering immediately when user Alt-Tabs away!
    this.stopLoop();
  };

  private resize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const tanV = REF_H / 2 / FOCAL;
    const tanH = REF_W / 2 / FOCAL;
    const half = aspect >= REF_ASPECT ? tanH / aspect : Math.max(tanV, 700 / FOCAL / aspect);
    this.visibleBottomPy = REF_H / 2 + half * FOCAL;
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(half));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.options.onScale(h / (2 * half * FOCAL));
    this.lastMvRectKey = "";
    if (!this.pageHidden && this.windowFocused) {
      this.needsSingleFrame = true;
      this.ensureLoop();
    }
  };

  private getShelfSlots(): ResolvedTapeSlot[] {
    const st = useAppStore.getState();
    const gFilter = st.settings.gameFilter ?? "all";
    const key = [
      st.tracks.length,
      st.queue.length,
      st.queue[0]?.track.id ?? "",
      st.previewMoodPlaylist?.id ?? "",
      gFilter,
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
      if (
        item.track.youtubeId &&
        !seen.has(item.track.id) &&
        matchesGameFilter(item.track, gFilter)
      ) {
        seen.add(item.track.id);
        combined.push({ track: item.track, matchPercent: item.matchPercent });
      }
    }

    for (const t of st.tracks) {
      if (
        t.youtubeId &&
        !seen.has(t.id) &&
        matchesGameFilter(t, gFilter) &&
        matchesVocalFilter(t, st.settings.vocalFilter)
      ) {
        seen.add(t.id);
        combined.push({ track: t });
      }
    }

    if (combined.length < 28) {
      for (const t of st.tracks) {
        if (t.youtubeId && !seen.has(t.id) && matchesGameFilter(t, gFilter)) {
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
        const gMeta = GAME_META[track.game ?? "genshin"];
        slots.push({
          slotIndex: i,
          isMoodMixBox: false,
          track,
          matchPercent,
          title: track.title,
          subtitle: `[${gMeta.shortLabel}] ${track.album} • ${track.region}`,
          badge: `${vMeta.shortLabel}${matchPercent ? ` • ${matchPercent}% hợp gu` : ""} • Cầm kéo / Bấm đút băng`,
          accent: REGION_ACCENT_COLORS[track.region] ?? gMeta.accentHex,
          vocalLabel: vMeta.shortLabel.toUpperCase(),
          brandHeader: gMeta.cassetteBrand,
          coverUrl: track.coverUrl,
        });
      } else {
        slots.push({
          slotIndex: i,
          isMoodMixBox: false,
          track: null,
          title: `Băng OST #${i + 1}`,
          subtitle: "Đang nạp kho băng Genshin • HSR • HI3 • Minecraft...",
          badge: "VHS HI-FI",
          accent: "#49A5E8",
          vocalLabel: "VHS HI-FI",
        });
      }
    }

    const moodMeta = MOOD_MAP[st.settings.activeMood];
    const firstCover = st.previewMoodPlaylist?.tracks[0]?.track.coverUrl;
    slots.push({
      slotIndex: 28,
      isMoodMixBox: true,
      track: null,
      title: `Hộp Băng Mix: ${moodMeta.name}`,
      subtitle: `${st.previewMoodPlaylist?.tracks.length ?? 25} bài chọn lọc theo tâm trạng hôm nay`,
      badge: "Cầm kéo hoặc bấm để đút vào khe VCR",
      accent: moodMeta.accentHex,
      vocalLabel: "AUTO MIX",
      coverUrl: firstCover,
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

  private engageDragHold(drag: TapeDragState) {
    if (drag.dragging || !this.room) return;
    drag.dragging = true;
    const st = useAppStore.getState();
    playTapeGrab(st.sfxEnabled);

    this.room.updateFlyingCassetteLabel({
      title: drag.resolved.title,
      subtitle: drag.resolved.subtitle,
      accent: drag.resolved.accent,
      vocalLabel: drag.resolved.vocalLabel,
      brandHeader: drag.resolved.brandHeader,
      coverUrl: drag.resolved.coverUrl,
    });

    const handle = this.room.tapeHandles[drag.slotIndex];
    drag.springPos.copy(handle.homePos);
    drag.springVel.set(0, 0, 18); // Initial forward pop out of shelf!
    drag.rot.set(
      handle.isFlatSpeakerTape ? 0.35 : 0.2,
      0,
      handle.isFlatSpeakerTape ? 0 : Math.PI * 0.5,
    );
    this.room.flyingCassette.position.copy(drag.springPos);
    this.room.flyingCassette.rotation.set(drag.rot.x, drag.rot.y, drag.rot.z);
    this.room.flyingCassette.visible = true;
    this.vcrDirty = true;
  }

  private launchTapeInsertion(
    slotIndex: number,
    resolved: ResolvedTapeSlot,
    customStart?: { pos: Vector3; rot: Vector3 },
  ) {
    if (!this.room) return;
    const handle = this.room.tapeHandles[slotIndex];
    const st = useAppStore.getState();

    if (!customStart) {
      playTapeGrab(st.sfxEnabled);
    }

    this.room.updateFlyingCassetteLabel({
      title: resolved.title,
      subtitle: resolved.subtitle,
      accent: resolved.accent,
      vocalLabel: resolved.vocalLabel,
      brandHeader: resolved.brandHeader,
      coverUrl: resolved.coverUrl,
    });

    const fromPos = customStart ? customStart.pos.clone() : handle.homePos.clone();
    const fromVertical = !customStart && !handle.isFlatSpeakerTape;
    const fromRot = customStart
      ? customStart.rot.clone()
      : new Vector3(0.08, 0, fromVertical ? Math.PI * 0.5 : 0);

    const shelfClearPos = handle.isFlatSpeakerTape
      ? P(handle.refCenter.x + 40, handle.refCenter.y - 45, handle.refCenter.d - 12)
      : P(handle.refCenter.x + 28, handle.refCenter.y - 6, handle.refCenter.d - 14);

    this.room.flyingCassette.visible = true;
    this.room.flyingCassette.position.copy(fromPos);
    this.room.flyingCassette.rotation.set(fromRot.x, fromRot.y, fromRot.z);

    if (!this.isOn) {
      this.setPhase(this.options.reducedMotion ? "on" : "turningOn");
    }

    this.insertedSlotIndex = slotIndex < 28 ? slotIndex : null;
    this.tapeFlight = {
      mode: "insert",
      slotIndex,
      t0: performance.now(),
      durationMs: customStart ? 560 : 920,
      fromPos,
      fromRot,
      shelfClearPos,
      fromShelf: !customStart,
      fromVertical,
      committed: false,
      onCommit: () => {
        const cur = useAppStore.getState();
        this.flicker();
        if (resolved.isMoodMixBox) {
          cur.generateAndPlayMood();
        } else if (resolved.track) {
          cur.insertTapeAndPlayTrack(resolved.track);
        }
      },
    };
    this.wakeLoop(1400);
  }

  private launchTapeEject() {
    const st = useAppStore.getState();
    if (!this.room || !st.currentTrack) {
      st.ejectTape();
      return;
    }

    const targetSlot = this.insertedSlotIndex ?? 0;
    const handle = this.room.tapeHandles[targetSlot] ?? this.room.tapeHandles[0];
    this.room.updateFlyingCassetteLabel({
      title: st.currentTrack.title,
      subtitle: `${st.currentTrack.album} • ${st.currentTrack.region}`,
      accent: REGION_ACCENT_COLORS[st.currentTrack.region] ?? "#49A5E8",
      vocalLabel: VOCAL_TYPE_META[st.currentTrack.vocalType].shortLabel.toUpperCase(),
      coverUrl: st.currentTrack.coverUrl,
    });
    this.room.flyingCassette.visible = true;

    const shelfClearPos = handle.isFlatSpeakerTape
      ? P(handle.refCenter.x + 40, handle.refCenter.y - 45, handle.refCenter.d - 12)
      : P(handle.refCenter.x + 28, handle.refCenter.y - 6, handle.refCenter.d - 14);

    this.insertedSlotIndex = null;
    st.ejectTape();
    this.flicker();

    this.tapeFlight = {
      mode: "eject",
      slotIndex: targetSlot,
      t0: performance.now(),
      durationMs: 780,
      fromPos: handle.homePos.clone(),
      fromRot: new Vector3(0, 0, 0),
      shelfClearPos,
      fromShelf: true,
      fromVertical: !handle.isFlatSpeakerTape,
      committed: true,
    };
    this.wakeLoop(1200);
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
          this.launchTapeInsertion(28, this.getShelfSlots()[28]);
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
        if (st.currentTrack) {
          const wasLiked = Boolean(st.tasteProfile.trackStats[st.currentTrack.id]?.liked);
          st.toggleLike(st.currentTrack);
          if (!wasLiked) {
            const msg = this.companionController.triggerRoomMusicEvent(
              "like_track",
              st.currentTrack,
              performance.now() / 1000,
            );
            if (msg) {
              window.setTimeout(() => useAppStore.getState().showOsd(msg), 550);
            }
            this.wakeLoop(3000);
          }
        } else {
          st.pushToast("Hãy đút băng bài hát trước khi thả tim.", "info");
        }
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
    if (this.pageHidden) return;
    if (!this.windowFocused) this.windowFocused = true;
    this.wakeLoop(1400);
    if (e.pointerType !== "touch") {
      this.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }

    if (this.faderDragging) {
      this.updateFaderFromClientY(e.clientY);
      return;
    }

    if (this.companionPointerDown) {
      const cp = this.companionPointerDown;
      const dx = e.clientX - cp.lastX;
      cp.lastX = e.clientX;
      cp.lastY = e.clientY;
      if (Math.hypot(e.clientX - cp.startX, e.clientY - cp.startY) > 6) {
        cp.dragged = true;
        this.renderer.domElement.style.cursor = cp.mode === "reposition" ? "move" : "grabbing";
        const spec = this.companionController.currentSpec;
        if (cp.mode === "reposition") {
          const rect = this.renderer.domElement.getBoundingClientRect();
          const pxPerClient = rect.width > 0 ? REF_W / rect.width : 1;
          const nextOx = Math.round(
            clamp(cp.startOffsetX + (e.clientX - cp.startX) * pxPerClient, -600, 600),
          );
          const nextOy = Math.round(
            clamp(cp.startOffsetY - (e.clientY - cp.startY) * pxPerClient, -260, 260),
          );
          useAppStore.getState().updateCompanionTuning({
            companionOffsetX: nextOx,
            companionOffsetY: nextOy,
          });
          if (spec) {
            this.options.onHoverHint?.({
              kind: "companion",
              title: `✥ Đang chỉnh vị trí ngồi của ${spec.shortName}`,
              subtitle: `Ngang: ${nextOx >= 0 ? `+${nextOx}` : nextOx} • Độ cao: ${nextOy >= 0 ? `+${nextOy}` : nextOy}`,
              badge: "ALT + KÉO CHUỘT",
              accent: spec.accentHex,
              clientX: e.clientX,
              clientY: e.clientY,
            });
          }
        } else {
          this.companionController.updateHeadRub(dx);
          if (spec) {
            this.options.onHoverHint?.({
              kind: "companion",
              title:
                spec.id === "furina"
                  ? "♥ Đang xoa đầu cưng chiều vợ yêu Furina~"
                  : `♥ Đang xoa đầu ${spec.name}~`,
              subtitle: "Di nhẹ chuột trái/phải • Nhả chuột để xem biểu cảm",
              badge: "TƯƠNG TÁC THÂN MẬT",
              accent: spec.accentHex,
              clientX: e.clientX,
              clientY: e.clientY,
            });
          }
        }
      }
      return;
    }

    if (this.crtDraggingHit && this.room && this.setNdcFromEvent(e.clientX, e.clientY)) {
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const hits = this.raycaster.intersectObject(this.room.screenMesh, false);
      if (hits.length > 0) {
        const crtPt = this.screenWorldToCrtPixel(hits[0].point);
        if (crtPt) {
          this.crtDraggingHit.onClick(crtPt.x, crtPt.y);
          this.crtDirty = true;
        }
      }
      return;
    }

    if (this.tapeDrag && this.room) {
      this.tapeDrag.clientX = e.clientX;
      this.tapeDrag.clientY = e.clientY;
      const dist = Math.hypot(
        e.clientX - this.tapeDrag.startX,
        e.clientY - this.tapeDrag.startY,
      );
      if (!this.tapeDrag.dragging && dist > 5) {
        this.engageDragHold(this.tapeDrag);
      }
      if (this.tapeDrag.dragging) {
        this.renderer.domElement.style.cursor = "grabbing";
        const worldAtVcr = this.clientToRefAtDepth(e.clientX, e.clientY, DEPTH.vcr);
        const refPx = this.worldPointToRefPixel(worldAtVcr);
        const overSlot =
          refPx.x > 740 && refPx.x < 1580 && refPx.y > 740 && refPx.y < 1050;
        this.options.onHoverHint?.({
          kind: "tape",
          title: this.tapeDrag.resolved.title,
          subtitle: overSlot
            ? "✓ Đã khớp khe đọc VCR — Thả chuột để máy nuốt băng!"
            : "Đưa cuộn băng lại gần khe đầu máy VCR bên dưới TV...",
          badge: overSlot ? "SẴN SÀNG ĐÚT BĂNG" : "ĐANG CẦM BĂNG TRÊN TAY",
          accent: overSlot ? "#68cc9c" : this.tapeDrag.resolved.accent,
          clientX: e.clientX,
          clientY: e.clientY,
        });
        return;
      }
    }

    if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

    this.performHoverRaycast(e.clientX, e.clientY);
  };

  public triggerCompanionPat() {
    this.triggerCompanionAction("pat");
  }

  public triggerCompanionAction(kind: "pat" | "caress" | "ahoge" | "pout") {
    const nowSec = performance.now() / 1000;
    let line: string | null = null;
    let pitch = 1.35;
    if (kind === "caress") {
      line = this.companionController.triggerCheekCaress(nowSec);
      pitch = 1.42;
    } else if (kind === "ahoge") {
      line = this.companionController.triggerAhogeBoing(nowSec);
      pitch = 1.55;
    } else if (kind === "pout") {
      line = this.companionController.triggerCutePout(nowSec);
      pitch = 0.96;
    } else {
      line = this.companionController.triggerHeadPat(nowSec);
    }
    const st = useAppStore.getState();
    playHoverTick(st.sfxEnabled, pitch);
    if (line) {
      st.showOsd(`♥ ${line}`);
    }
    this.wakeLoop(5500);
  }

  private performHoverRaycast(clientX: number, clientY: number) {
    if (!this.room || !this.setNdcFromEvent(clientX, clientY)) return;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.room.interactiveMeshes, false);
    const top = hits.find((h) => h.object.visible);
    const compHits =
      !this.tapeDrag?.dragging && this.companionController.headHitMesh.visible
        ? this.raycaster.intersectObjects(this.companionController.hitMeshes, false)
        : [];

    let nextTapeHover: number | null = null;
    let nextVcrHover: VcrActionId | null = null;
    let nextKnobHover: number | null = null;
    let nextFaderHover = false;
    let nextCompanionZone: HitZone | null = null;
    let nextCrtHover: string | null = null;
    let hint: HoverHint | null = null;
    let cursor = "default";
    let soundKey = "";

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
        soundKey = `tape-${ud.tapeIndex}`;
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
              cursor = r.draggable ? "ew-resize" : "pointer";
              soundKey = `crt-${r.id}`;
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
      } else if (ud.kind === "knob" && typeof ud.knobIndex === "number") {
        nextKnobHover = ud.knobIndex;
        cursor = "pointer";
        soundKey = `knob-${ud.knobIndex}`;
        const st = useAppStore.getState();
        if (ud.knobIndex === 0) {
          hint = {
            kind: "knob",
            title: "Núm xoay Kênh TV (CH-01 → CH-04)",
            subtitle: `Hiện tại: ${st.tvChannel.toUpperCase()} • Bấm hoặc lăn chuột để chuyển kênh`,
            badge: "XOAY CƠ HỌC",
            accent: "#f2cb7c",
            clientX,
            clientY,
          };
        } else {
          hint = {
            kind: "knob",
            title: "Núm lọc Nhạc Có Lời / Không Lời",
            subtitle: `Đang lọc: ${st.settings.vocalFilter.toUpperCase()} • Bấm hoặc lăn chuột`,
            badge: "BỘ LỌC ÂM SẮC",
            accent: "#6ad09f",
            clientX,
            clientY,
          };
        }
      } else if (ud.kind === "fader") {
        nextFaderHover = true;
        cursor = "ns-resize";
        soundKey = "fader";
        const st = useAppStore.getState();
        hint = {
          kind: "fader",
          title: `Cần gạt Âm lượng TV: ${st.settings.muted ? 0 : st.settings.volume}%`,
          subtitle: "Giữ kéo lên / xuống hoặc lăn chuột để chỉnh âm lượng",
          badge: "VOLUME FADER",
          accent: "#f2a67c",
          clientX,
          clientY,
        };
      } else if (ud.kind === "vcr" && ud.action) {
        nextVcrHover = ud.action;
        cursor = "pointer";
        soundKey = `vcr-${ud.action}`;
        const meta = VCR_LABELS[ud.action];
        hint = {
          kind: "vcr",
          title: meta.title,
          subtitle: meta.subtitle,
          badge: "PHÍM CƠ ĐẦU VCR",
          accent: ud.action === "like" ? "#ff7a8a" : "#68cc9c",
          clientX,
          clientY,
        };
      }
    }

    // Foreground POV Companion Hover (Smart Passive Hover: NEVER turns head automatically on hover!)
    const compSpec = this.companionController.currentSpec;
    if (
      compHits.length > 0 &&
      compSpec &&
      nextCrtHover === null &&
      nextTapeHover === null &&
      nextKnobHover === null &&
      !nextFaderHover &&
      (nextVcrHover === null || nextVcrHover === "slot")
    ) {
      const hitZone =
        (compHits[0].object.userData.zone as HitZone | undefined) ?? "head";
      nextVcrHover = null;
      nextCompanionZone = hitZone;
      cursor = hitZone === "head" ? "grab" : "pointer";
      const posture = useAppStore.getState().settings.companionPosture ?? "tv";
      const isFurina = compSpec.id === "furina";
      hint = {
        kind: "companion",
        title:
          hitZone === "ahoge"
            ? isFurina
              ? "★ Chỏm tóc xoăn của Furina • Bấm chọc nhẹ xem phản ứng!"
              : `★ Chỏm tóc của ${compSpec.shortName} • Bấm chọc nhẹ`
            : hitZone === "head"
              ? isFurina
                ? "♥ Vợ yêu Furina • Giữ kéo xoa đầu / Bấm tương tác"
                : `${compSpec.name} • Giữ chuột xoa đầu / Bấm gọi`
              : isFurina
                ? "♥ Bờ vai Furina • Chạm dựa sát ngực / Đổi tư thế"
                : `${compSpec.name} • Chạm vai / Đổi tư thế`,
        subtitle:
          hitZone === "ahoge"
            ? "Chọc chỏm tóc vểnh • Alt + Kéo để chỉnh vị trí ngồi"
            : posture === "chat"
              ? "Nhấp đúp quay xem TV • Giữ kéo xoa đầu & nựng má • Alt+Kéo đổi chỗ"
              : "Giữ chuột kéo xoa đầu • Nhấp đúp quay mặt ngắm • Alt+Kéo đổi chỗ",
        badge: isFurina ? "VỢ YÊU ĐỒNG HÀNH POV" : "BẠN ĐỒNG HÀNH POV",
        accent: compSpec.accentHex,
        clientX,
        clientY,
      };
    }

    if (soundKey && soundKey !== this.lastHoverSoundKey) {
      const st = useAppStore.getState();
      const pitch = nextTapeHover !== null ? 0.92 + (nextTapeHover % 7) * 0.035 : 1.12;
      playHoverTick(st.sfxEnabled, pitch);
    }
    this.lastHoverSoundKey = soundKey;

    this.hoveredTapeIndex = nextTapeHover;
    this.hoveredVcrAction = nextVcrHover;
    this.hoveredKnobIndex = nextKnobHover;
    this.hoveredFader = nextFaderHover;
    this.hoveredCompanionZone = nextCompanionZone;

    if (this.crtController.hoveredHitId !== nextCrtHover) {
      this.crtController.hoveredHitId = nextCrtHover;
      this.crtDirty = true;
    }
    this.renderer.domElement.style.cursor = cursor;
    this.options.onHoverHint?.(hint);
  }

  private onCanvasPointerDown = (e: PointerEvent) => {
    if (
      (e.button !== 0 && e.button !== 1) ||
      !this.room ||
      !this.setNdcFromEvent(e.clientX, e.clientY)
    ) {
      return;
    }
    this.wakeLoop(1800);

    if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

    this.performHoverRaycast(e.clientX, e.clientY);
    if (this.hoveredCompanionZone !== null) {
      if (e.button === 1) e.preventDefault();
      const st = useAppStore.getState();
      const reposition = e.altKey || e.button === 1;
      this.companionPointerDown = {
        zone: this.hoveredCompanionZone,
        mode: reposition ? "reposition" : "interact",
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startOffsetX: st.settings.companionOffsetX ?? 0,
        startOffsetY: st.settings.companionOffsetY ?? 0,
        downMs: performance.now(),
        dragged: false,
      };
      if (!reposition) {
        this.companionController.beginHeadRub();
      }
      return;
    }
    if (e.button !== 0) return;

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
      const handle = this.room.tapeHandles[ud.tapeIndex];
      this.tapeDrag = {
        slotIndex: ud.tapeIndex,
        resolved,
        startX: e.clientX,
        startY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        downTime: performance.now(),
        dragging: false,
        springPos: handle.homePos.clone(),
        springVel: new Vector3(),
        rot: new Vector3(0.15, 0, handle.isFlatSpeakerTape ? 0 : Math.PI * 0.5),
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
      this.pressedVcrAction = ud.action;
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
          if (r.draggable) {
            this.crtDraggingHit = r;
          }
          this.crtDirty = true;
          return;
        }
      }
    }
  };

  private onWindowPointerUp = (e: PointerEvent) => {
    this.wakeLoop(1400);
    this.pressedVcrAction = null;
    this.crtDraggingHit = null;

    if (this.faderDragging) {
      this.faderDragging = false;
      return;
    }

    if (this.companionPointerDown) {
      const cp = this.companionPointerDown;
      this.companionPointerDown = null;
      const nowMs = performance.now();
      const nowSec = nowMs / 1000;
      const st = useAppStore.getState();

      if (cp.mode === "reposition") {
        if (cp.dragged) {
          st.showOsd("✓ ĐÃ LƯU VỊ TRÍ NGỒI POV");
        }
        if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

    this.performHoverRaycast(e.clientX, e.clientY);
        return;
      }

      const rubLine = this.companionController.endHeadRub(nowSec);

      if (cp.dragged) {
        if (rubLine) {
          playHoverTick(st.sfxEnabled, 1.38);
          st.showOsd(`♥ ${rubLine}`);
        }
        this.wakeLoop(3800);
      } else if (nowMs - this.lastCompanionClickMs < 340) {
        // Double-click: toggle between Watching TV together ("tv") & Facing Viewer ("chat")!
        this.lastCompanionClickMs = 0;
        const curPosture = st.settings.companionPosture ?? "tv";
        st.setCompanionPosture(curPosture === "chat" ? "tv" : "chat");
        this.wakeLoop(3200);
      } else {
        // Intentional single click: varied smart tap reaction!
        this.lastCompanionClickMs = nowMs;
        const tapLine = this.companionController.triggerSmartTap(cp.zone, nowSec);
        if (tapLine) {
          playHoverTick(st.sfxEnabled, cp.zone === "ahoge" ? 1.52 : 1.28);
          st.showOsd(`♥ ${tapLine}`);
        }
        this.wakeLoop(3800);
      }
      if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

    this.performHoverRaycast(e.clientX, e.clientY);
      return;
    }

    if (this.tapeDrag && this.room) {
      const drag = this.tapeDrag;
      this.tapeDrag = null;
      this.vcrDirty = true;

      if (drag.dragging) {
        const worldAtVcr = this.clientToRefAtDepth(e.clientX, e.clientY, DEPTH.vcr);
        const refPx = this.worldPointToRefPixel(worldAtVcr);
        if (refPx.x > 520 && refPx.y > 140) {
          this.launchTapeInsertion(drag.slotIndex, drag.resolved, {
            pos: this.room.flyingCassette.position.clone(),
            rot: new Vector3(
              this.room.flyingCassette.rotation.x,
              this.room.flyingCassette.rotation.y,
              this.room.flyingCassette.rotation.z,
            ),
          });
        } else {
          this.room.flyingCassette.visible = false;
          this.room.cassetteShadowMesh.visible = false;
          useAppStore.getState().showOsd("ĐÃ ĐẶT LẠI BĂNG LÊN KỆ");
        }
      } else {
        this.launchTapeInsertion(drag.slotIndex, drag.resolved);
      }
      if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

    this.performHoverRaycast(e.clientX, e.clientY);
    }
  };

  private onCanvasWheel = (e: WheelEvent) => {
    if (!this.room || !this.setNdcFromEvent(e.clientX, e.clientY)) return;
    this.wakeLoop(1400);
    this.raycaster.setFromCamera(this.ndc, this.camera);

    // Alt + Wheel over companion: live scale adjustment!
    if (e.altKey && this.companionController.headHitMesh.visible) {
      const compHits = this.raycaster.intersectObjects(this.companionController.hitMeshes, false);
      if (compHits.length > 0) {
        e.preventDefault();
        const st = useAppStore.getState();
        const curScale = st.settings.companionScale ?? 1;
        const nextScale = Math.round(clamp(curScale + (e.deltaY < 0 ? 0.04 : -0.04), 0.65, 1.65) * 100) / 100;
        st.updateCompanionTuning({ companionScale: nextScale });
        st.showOsd(`KÍCH THƯỚC POV: ${Math.round(nextScale * 100)}%`);
        return;
      }
    }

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
      if (e.target !== this.renderer.domElement) {
      this.clearSceneHover();
      return;
    }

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

  private clearSceneHover() {
    if (
      this.hoveredTapeIndex !== null ||
      this.hoveredVcrAction !== null ||
      this.hoveredKnobIndex !== null ||
      this.hoveredFader ||
      this.hoveredCompanionZone !== null ||
      this.crtController.hoveredHitId !== null
    ) {
      this.hoveredTapeIndex = null;
      this.hoveredVcrAction = null;
      this.hoveredKnobIndex = null;
      this.hoveredFader = false;
      this.hoveredCompanionZone = null;
      this.lastHoverSoundKey = "";
      if (this.crtController.hoveredHitId !== null) {
        this.crtController.hoveredHitId = null;
        this.crtDirty = true;
      }
      this.options.onHoverHint?.(null);
    }
  }

  private onPointerLeave = () => {
    this.pointer.tx = 0;
    this.pointer.ty = 0;
    this.hoveredTapeIndex = null;
    this.hoveredVcrAction = null;
    this.pressedVcrAction = null;
    this.hoveredKnobIndex = null;
    this.hoveredFader = false;
    this.hoveredCompanionZone = null;
    this.lastHoverSoundKey = "";
    if (this.crtController.hoveredHitId !== null) {
      this.crtController.hoveredHitId = null;
      this.crtDirty = true;
    }
    this.options.onHoverHint?.(null);
    if (this.windowFocused && !this.pageHidden) {
      this.wakeLoop(400);
    }
  };

  private setPhase(phase: PowerPhase, t0 = performance.now()) {
    this.power = { phase, t0 };
    this.vcrDirty = true;
    this.wakeLoop(1200);
  }

  get isOn() {
    return this.power.phase === "on" || this.power.phase === "turningOn";
  }

  togglePower() {
    if (this.isOn) {
      this.setPhase(this.options.reducedMotion ? "off" : "turningOff");
      this.connect.t0 = -1;
      return false;
    }
    this.setPhase(this.options.reducedMotion ? "on" : "turningOn");
    return true;
  }

  pressPlay() {
    if (!this.isOn) {
      this.togglePower();
    }
    this.connect.t0 = performance.now();
    if (!this.options.reducedMotion) this.glitch.t0 = performance.now();
    this.wakeLoop(4400);
  }

  resync() {
    if (!this.isOn) return;
    this.glitch.t0 = performance.now();
    this.connect.t0 = performance.now() + 250;
    this.wakeLoop(4600);
  }

  setMotion(on: boolean) {
    this.motionEnabled = on;
    this.wakeLoop(800);
    return on;
  }

  flicker() {
    if (this.isOn) {
      this.glitch.t0 = performance.now();
      this.wakeLoop(800);
    }
  }

  private updateTapeAndControlMeshes(now: number, dt: number) {
    const room = this.room!;
    const st = useAppStore.getState();
    const lerpFast = 1 - Math.exp(-dt * 16);
    const lerpSnap = 1 - Math.exp(-dt * 24);
    const slots = this.getShelfSlots();

    // Auto-pick-up if pressing and holding a tape for > 165ms!
    if (this.tapeDrag && !this.tapeDrag.dragging && now - this.tapeDrag.downTime > 165) {
      this.engageDragHold(this.tapeDrag);
    }

    const hoveredHandle =
      this.hoveredTapeIndex !== null ? room.tapeHandles[this.hoveredTapeIndex] : null;

    // 1. Update 28 3D Shelf Tapes (Pull-Out + Tilt + Rim Glow + Neighbor Riffle!) + Speaker Box
    for (const h of room.tapeHandles) {
      const isDraggedOut =
        this.tapeDrag?.dragging && this.tapeDrag.slotIndex === h.index;
      const isInserted =
        this.insertedSlotIndex === h.index && Boolean(st.currentTrack);
      const isFlyingThis =
        this.tapeFlight !== null && this.tapeFlight.slotIndex === h.index;

      h.mesh.visible = !(isDraggedOut || isInserted || isFlyingThis);

      const isHot = this.hoveredTapeIndex === h.index && !this.tapeDrag?.dragging;
      const isNeighbor =
        !isHot &&
        !h.isFlatSpeakerTape &&
        hoveredHandle &&
        !hoveredHandle.isFlatSpeakerTape &&
        hoveredHandle.row === h.row &&
        Math.abs(hoveredHandle.index - h.index) === 1;

      if (h.isFlatSpeakerTape) {
        const targetPos = isHot
          ? P(h.refCenter.x, h.refCenter.y - 11, h.refCenter.d - 3.4)
          : h.homePos;
        h.mesh.position.lerp(targetPos, lerpFast);
        const targetRx = isHot ? -0.09 : 0;
        const targetRz = isHot ? 0.016 : 0;
        h.mesh.rotation.x += (targetRx - h.mesh.rotation.x) * lerpFast;
        h.mesh.rotation.z += (targetRz - h.mesh.rotation.z) * lerpFast;
        const ts = isHot ? 1.04 : 1;
        h.mesh.scale.setScalar(h.mesh.scale.x + (ts - h.mesh.scale.x) * lerpFast);
        h.rimMat.opacity += ((isHot ? 0.85 : 0) - h.rimMat.opacity) * lerpFast;
        continue;
      }

      const pullUnits = isHot ? 6.2 : isNeighbor ? 2.1 : 0;
      const targetPos =
        pullUnits > 0
          ? P(h.refCenter.x, h.refCenter.y, h.refCenter.d - pullUnits)
          : this.tmpVecA.copy(h.homePos);
      if (pullUnits > 0) {
        targetPos.z -= h.boxHalfDepth;
      }
      h.mesh.position.lerp(targetPos, lerpFast);

      const targetRx = isHot ? 0.065 : isNeighbor ? 0.022 : 0;
      const targetRy = isHot ? 0.085 : 0;
      h.mesh.rotation.x += (targetRx - h.mesh.rotation.x) * lerpFast;
      h.mesh.rotation.y += (targetRy - h.mesh.rotation.y) * lerpFast;

      const targetScale = isHot ? 1.035 : 1;
      h.mesh.scale.setScalar(h.mesh.scale.x + (targetScale - h.mesh.scale.x) * lerpFast);

      const slotMeta = slots[h.index];
      if (slotMeta && isHot) {
        h.rimMat.color.set(slotMeta.accent);
      }
      const targetRim = isHot ? 0.88 : isNeighbor ? 0.2 : 0;
      h.rimMat.opacity += (targetRim - h.rimMat.opacity) * lerpFast;
    }

    // 2. Hand-Held Spring Physics While Dragging a VHS Cassette
    let flapOpenTarget = 0;
    let cassetteShadowActive = false;

    if (this.tapeDrag?.dragging) {
      const drag = this.tapeDrag;
      const handDepth = 75;
      const cursorWorld = this.clientToRefAtDepth(drag.clientX, drag.clientY, handDepth);
      const vcrProbe = this.clientToRefAtDepth(drag.clientX, drag.clientY, DEPTH.vcr);
      const refPx = this.worldPointToRefPixel(vcrProbe);

      // Magnetic alignment zone around VCR slot [856..1479, 882..974]
      const dxSlot = Math.max(0, Math.abs(refPx.x - 1168) - 220);
      const dySlot = Math.max(0, Math.abs(refPx.y - 926) - 90);
      const slotDist = Math.hypot(dxSlot, dySlot);
      const slotMagnet = clamp01(1 - slotDist / 210);

      if (slotMagnet > 0.05) {
        const slotAlignPos = P(1168, 926, DEPTH.vcr - 7.0);
        cursorWorld.lerp(slotAlignPos, slotMagnet * 0.42);
        flapOpenTarget = -1.18 * easeOut(slotMagnet);
      }

      // Critically-damped spring simulation
      const stiffness = 240;
      const damping = 24;
      const ax = (cursorWorld.x - drag.springPos.x) * stiffness - drag.springVel.x * damping;
      const ay = (cursorWorld.y - drag.springPos.y) * stiffness - drag.springVel.y * damping;
      const az = (cursorWorld.z - drag.springPos.z) * stiffness - drag.springVel.z * damping;

      drag.springVel.x += ax * dt;
      drag.springVel.y += ay * dt;
      drag.springVel.z += az * dt;
      drag.springPos.x += drag.springVel.x * dt;
      drag.springPos.y += drag.springVel.y * dt;
      drag.springPos.z += drag.springVel.z * dt;

      room.flyingCassette.position.copy(drag.springPos);

      // Natural hand tilt + velocity banking + smooth horizontal leveling at the VCR mouth
      const sway = Math.sin(now * 0.0034) * 0.022;
      const basePitch = MathUtils.lerp(0.54, 0.09, slotMagnet);
      const velPitch = clamp(drag.springVel.y * 0.0045, -0.26, 0.26) * (1 - slotMagnet * 0.6);
      const velRoll = clamp(-drag.springVel.x * 0.0065, -0.44, 0.44) * (1 - slotMagnet * 0.75);
      const velYaw = clamp(-drag.springVel.x * 0.0038, -0.3, 0.3) * (1 - slotMagnet * 0.8);

      drag.rot.x += (basePitch + velPitch + sway - drag.rot.x) * lerpFast;
      drag.rot.y += (velYaw - drag.rot.y) * lerpFast;
      drag.rot.z += (velRoll - drag.rot.z) * lerpFast;
      room.flyingCassette.rotation.set(drag.rot.x, drag.rot.y, drag.rot.z);

      const speed = drag.springVel.length();
      this.reelSpinAngle += (0.8 + speed * 0.06) * dt;
      cassetteShadowActive = true;
    }

    // 3. 4-Stage Realistic Pull-Out + Flip-In-Hand + Roller-Catch + Motorized VCR Drop Animation
    if (this.tapeFlight) {
      const f = this.tapeFlight;
      const p = clamp01((now - f.t0) / f.durationMs);

      const mouthAlign = P(1168, 926, DEPTH.vcr - 6.8);
      const rollerCatch = P(1168, 926, DEPTH.vcr - 1.1);
      const drumInside = P(1168, 938, DEPTH.vcr + 8.0);
      const midHandArc = P(740, 745, 71);

      if (f.mode === "insert") {
        if (f.fromShelf) {
          if (p < 0.22) {
            // Stage 1: Pull straight out of shelf slot & tip top forward
            const k = easeOut(p / 0.22);
            room.flyingCassette.position.lerpVectors(f.fromPos, f.shelfClearPos, k);
            const rz = f.fromVertical ? Math.PI * 0.5 * (1 - k * 0.12) : 0;
            room.flyingCassette.rotation.set(0.08 + k * 0.22, k * -0.14, rz);
            this.reelSpinAngle += dt * 1.5;
          } else if (p < 0.60) {
            // Stage 2: Flip horizontal in hand across room, showcasing spinning reels & label!
            const k = easeInOut((p - 0.22) / 0.38);
            quadBezier3(
              room.flyingCassette.position,
              f.shelfClearPos,
              midHandArc,
              mouthAlign,
              k,
            );
            const showTilt = Math.sin(k * Math.PI) * 0.48;
            const rz = f.fromVertical ? Math.PI * 0.5 * 0.88 * (1 - easeOut(k)) : 0;
            const rx = MathUtils.lerp(0.3, 0.05, k) + showTilt;
            const ry = Math.sin(k * Math.PI) * -0.18;
            room.flyingCassette.rotation.set(rx, ry, rz);
            flapOpenTarget = -1.2 * clamp01((k - 0.35) / 0.65);
            this.reelSpinAngle += dt * 4.2;
          } else if (p < 0.78) {
            // Stage 3: Push halfway into VCR mouth until motorized rollers catch!
            const k = easeOut((p - 0.60) / 0.18);
            if (p >= 0.66 && !f.committed) {
              f.committed = true;
              f.onCommit?.();
            }
            room.flyingCassette.position.lerpVectors(mouthAlign, rollerCatch, k);
            room.flyingCassette.rotation.set(0.05 * (1 - k), 0, 0);
            flapOpenTarget = -1.22;
            this.reelSpinAngle += dt * 5.5;
          } else {
            // Stage 4: Motorized carriage pulls cassette inward & drops onto drum heads!
            if (!f.committed) {
              f.committed = true;
              f.onCommit?.();
            }
            const k = easeInOut((p - 0.78) / 0.22);
            room.flyingCassette.position.lerpVectors(rollerCatch, drumInside, k);
            room.flyingCassette.rotation.set(0, 0, 0);
            flapOpenTarget = -1.22 * (1 - easeIn(k));
            this.reelSpinAngle += dt * 7.0;
          }
        } else {
          // Released from hand-drag near VCR -> smooth 3-stage align, catch & motorized pull-in!
          if (p < 0.36) {
            const k = easeOut(p / 0.36);
            room.flyingCassette.position.lerpVectors(f.fromPos, mouthAlign, k);
            room.flyingCassette.rotation.set(
              MathUtils.lerp(f.fromRot.x, 0.05, k),
              MathUtils.lerp(f.fromRot.y, 0, k),
              MathUtils.lerp(f.fromRot.z, 0, k),
            );
            flapOpenTarget = -1.2;
            this.reelSpinAngle += dt * 3.5;
          } else if (p < 0.66) {
            const k = easeOut((p - 0.36) / 0.30);
            if (p >= 0.45 && !f.committed) {
              f.committed = true;
              f.onCommit?.();
            }
            room.flyingCassette.position.lerpVectors(mouthAlign, rollerCatch, k);
            room.flyingCassette.rotation.set(0.05 * (1 - k), 0, 0);
            flapOpenTarget = -1.22;
            this.reelSpinAngle += dt * 5.5;
          } else {
            if (!f.committed) {
              f.committed = true;
              f.onCommit?.();
            }
            const k = easeInOut((p - 0.66) / 0.34);
            room.flyingCassette.position.lerpVectors(rollerCatch, drumInside, k);
            room.flyingCassette.rotation.set(0, 0, 0);
            flapOpenTarget = -1.22 * (1 - easeIn(k));
            this.reelSpinAngle += dt * 7.0;
          }
        }

        cassetteShadowActive = p < 0.85;
        if (p >= 1) {
          room.flyingCassette.visible = false;
          room.cassetteShadowMesh.visible = false;
          this.tapeFlight = null;
        }
      } else {
        // Motorized Eject: VCR spits tape halfway out -> brief pause -> arc back into shelf slot!
        if (p < 0.30) {
          const k = easeOut(p / 0.30);
          room.flyingCassette.position.lerpVectors(drumInside, mouthAlign, k);
          room.flyingCassette.rotation.set(0.05 * k, 0, 0);
          flapOpenTarget = -1.22 * Math.sin(k * Math.PI * 0.5);
          this.reelSpinAngle -= dt * 6.0;
        } else if (p < 0.78) {
          const k = easeInOut((p - 0.30) / 0.48);
          quadBezier3(
            room.flyingCassette.position,
            mouthAlign,
            midHandArc,
            f.shelfClearPos,
            k,
          );
          const showTilt = Math.sin(k * Math.PI) * 0.42;
          const rz = f.fromVertical ? Math.PI * 0.5 * easeInOut(k) : 0;
          room.flyingCassette.rotation.set(0.08 + showTilt, Math.sin(k * Math.PI) * -0.15, rz);
          flapOpenTarget = -1.22 * Math.max(0, 1 - k * 3);
          this.reelSpinAngle -= dt * 3.0;
        } else {
          const k = easeInOut((p - 0.78) / 0.22);
          room.flyingCassette.position.lerpVectors(f.shelfClearPos, f.fromPos, k);
          const rz = f.fromVertical ? Math.PI * 0.5 : 0;
          room.flyingCassette.rotation.set(0.1 * (1 - k), 0, rz);
        }

        cassetteShadowActive = p < 0.75;
        if (p >= 1) {
          room.flyingCassette.visible = false;
          room.cassetteShadowMesh.visible = false;
          this.tapeFlight = null;
        }
      }
    }

    // Spin the 3D white VHS reels inside the smoked acrylic window
    for (const rMesh of room.cassetteReels) {
      rMesh.rotation.z = this.reelSpinAngle;
    }

    // Update contact shadow behind flying/dragged cassette
    if (cassetteShadowActive && room.flyingCassette.visible) {
      room.cassetteShadowMesh.visible = true;
      const cp = room.flyingCassette.position;
      const shadowZ = -(DEPTH.vcr - 0.35);
      const distToSurface = Math.max(0, cp.z - shadowZ);
      const proximity = clamp01(1 - distToSurface / 22);
      room.cassetteShadowMesh.position.set(cp.x + 0.5, cp.y - 1.4, shadowZ);
      room.cassetteShadowMesh.scale.setScalar(0.85 + (1 - proximity) * 0.35);
      room.cassetteShadowMat.opacity = proximity * 0.55;
    } else {
      room.cassetteShadowMesh.visible = false;
    }

    // Hinged VCR Slot Dust-Flap rotation
    if (this.hoveredVcrAction === "slot" && !st.currentTrack && flapOpenTarget === 0) {
      flapOpenTarget = -0.35;
    }
    room.vcrFlapGroup.rotation.x += (flapOpenTarget - room.vcrFlapGroup.rotation.x) * lerpSnap;

    // 4. Tactile 3D VCR Button Caps (Hover Rim + Mechanical Press-Inward Travel!)
    const isLiked = Boolean(
      st.currentTrack && st.tasteProfile.trackStats[st.currentTrack.id]?.liked,
    );
    for (const btn of room.vcrButtonHandles) {
      const isHot = this.hoveredVcrAction === btn.action;
      const isDown = this.pressedVcrAction === btn.action;
      const activeGlow =
        (btn.action === "shuffle" && st.settings.shuffle) ||
        (btn.action === "like" && isLiked)
          ? 0.45
          : 0;

      const targetRim = isDown ? 1.0 : isHot ? 0.85 : activeGlow;
      btn.rimMat.opacity += (targetRim - btn.rimMat.opacity) * lerpSnap;

      const targetBtnPos = isDown
        ? P(btn.refCenter.x, btn.refCenter.y + 1.4, btn.refCenter.d + 0.55)
        : isHot
          ? P(btn.refCenter.x, btn.refCenter.y - 0.7, btn.refCenter.d - 0.28)
          : this.tmpVecB.copy(btn.homePos);
      btn.capMesh.position.lerp(targetBtnPos, lerpSnap);
    }

    const slotHot =
      this.hoveredVcrAction === "slot" || Boolean(this.tapeDrag?.dragging);
    room.vcrSlotRimMat.opacity += ((slotHot ? 0.78 : 0) - room.vcrSlotRimMat.opacity) * lerpFast;

    // 5. Smoothly rotate 3D TV Knobs + Hover Rings & Volume Fader Cap
    if (room.knobGroups.length >= 2) {
      const targetCh = -(CHANNEL_KNOB_ANGLES[st.tvChannel] ?? 0.5);
      const targetVo = -(VOCAL_KNOB_ANGLES[st.settings.vocalFilter] ?? 2.22);
      room.knobGroups[0].rotation.z += (targetCh - room.knobGroups[0].rotation.z) * lerpFast;
      room.knobGroups[1].rotation.z += (targetVo - room.knobGroups[1].rotation.z) * lerpFast;

      for (let i = 0; i < 2; i++) {
        const kHot = this.hoveredKnobIndex === i;
        room.knobRingMats[i].opacity += ((kHot ? 0.85 : 0) - room.knobRingMats[i].opacity) * lerpFast;
        const ks = kHot ? 1.06 : 1;
        room.knobGroups[i].scale.setScalar(
          room.knobGroups[i].scale.x + (ks - room.knobGroups[i].scale.x) * lerpFast,
        );
      }
    }

    const effectiveVol = st.settings.muted ? 0 : st.settings.volume;
    const faderRefY = 724 - (effectiveVol / 100) * (724 - 562);
    const fHot = this.hoveredFader || this.faderDragging;
    const targetFaderPos = P(1550, faderRefY, DEPTH.tv - (fHot ? 0.75 : 0.45));
    room.faderCapMesh.position.lerp(targetFaderPos, lerpFast);
    const fs = fHot ? 1.07 : 1;
    room.faderCapMesh.scale.setScalar(
      room.faderCapMesh.scale.x + (fs - room.faderCapMesh.scale.x) * lerpFast,
    );
    room.faderRimMat.opacity += ((fHot ? 0.9 : 0) - room.faderRimMat.opacity) * lerpFast;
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
      c.strokeStyle = "rgba(242, 203, 124, 0.95)";
      c.lineWidth = 2.4;
      c.setLineDash([8, 5]);
      c.strokeRect(880, 900, 578, 54);
      c.setLineDash([]);
      c.fillStyle = "rgba(242, 203, 124, 0.16)";
      c.fillRect(880, 900, 578, 54);
      c.font = '800 13px "Be Vietnam Pro", Poppins, sans-serif';
      c.fillStyle = "#ffe09e";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("▼ ĐƯA CUỘN BĂNG VÀO KHE VCR ĐỂ MÁY TỰ HÚT ▼", 1169, 927);
    } else if (st.currentTrack) {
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

    // Only animate CRT CanvasTexture continuously when watching the Cassette Equalizer ("deck") in a focused tab!
    const animDeckEqualizer =
      this.windowFocused &&
      this.isOn &&
      st.tvBooted &&
      st.tvChannel === "player" &&
      st.playerVisualMode === "deck" &&
      st.isPlaying;

    if (this.crtDirty || (animDeckEqualizer && now - this.lastCrtAnimDraw > 75)) {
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
    this.raf = 0;
    if (this.disposed || this.pageHidden || (!this.windowFocused && this.renderCount > 0)) {
      return;
    }
    if (!this.room) {
      this.raf = requestAnimationFrame(this.frame);
      return;
    }

    const st = useAppStore.getState();
    const isInteractiveActive =
      now < this.activeUntil ||
      this.power.phase === "turningOn" ||
      this.power.phase === "turningOff" ||
      this.glitch.t0 > 0 ||
      this.connect.t0 > 0 ||
      this.tapeFlight !== null ||
      Boolean(this.tapeDrag?.dragging) ||
      this.companionController.isAnimatingReaction ||
      this.faderDragging ||
      this.crtDraggingHit !== null;

    const isFocusedDeckEqualizer =
      this.windowFocused &&
      this.isOn &&
      st.tvBooted &&
      st.tvChannel === "player" &&
      st.playerVisualMode === "deck" &&
      st.isPlaying;

    const isFocusedCompanionListening =
      this.windowFocused &&
      this.isOn &&
      st.isPlaying &&
      this.companionController.hasVisibleCompanion;

    // Frame-rate cap: 60 FPS when interacting, 24 FPS anime cadence for companion music sway, 14 FPS for equalizer
    const minIntervalMs = isInteractiveActive
      ? 15.5
      : isFocusedCompanionListening
        ? 41
        : 70;
    if (!this.needsSingleFrame && now - this.lastRenderMs < minIntervalMs) {
      this.raf = requestAnimationFrame(this.frame);
      return;
    }

    this.needsSingleFrame = false;
    this.lastRenderMs = now;

    const t = now / 1000;
    const dt = Math.min(0.05, Math.max(0.001, t - this.last));
    this.last = t;

    const connect = this.updateScreen(now);
    this.updateTapeAndControlMeshes(now, dt);
    this.updateVcrStatusTexture(now);

    const motion =
      this.options.reducedMotion || !this.motionEnabled || !this.windowFocused ? 0 : 1;
    const follow = 1 - Math.exp(-dt * 3.2);
    this.pointer.x += (this.pointer.tx * motion - this.pointer.x) * follow;
    this.pointer.y += (this.pointer.ty * motion - this.pointer.y) * follow;
    const idleX = motion * (Math.sin(t * 0.23) * 0.35 + Math.sin(t * 0.11 + 2) * 0.2);
    const idleY = motion * Math.sin(t * 0.17 + 1.3) * 0.18;
    const push = motion * 3.2 * Math.sin((Math.PI / 2) * connect);
    this.camera.position.set(idleX + this.pointer.x * 1.5, idleY - this.pointer.y * 0.7, -push);
    this.camera.lookAt(0, 0, -105);

    const moodAccent =
      (st.currentTrack && REGION_ACCENT_COLORS[st.currentTrack.region]) ||
      MOOD_MAP[st.settings.activeMood]?.accentHex ||
      "#6ec4f0";

    if ((st.settings.companionId ?? "furina") === "furina" && this.windowFocused) {
      furinaVoiceDirector.tickAmbient(
        st.isPlaying && this.isOn,
        (st.settings.companionPosture ?? "tv") === "sleep",
      );
    }

    const mvVideoVisible =
      this.power.phase === "on" &&
      st.tvBooted &&
      st.tvChannel === "player" &&
      st.playerVisualMode === "video" &&
      Boolean(st.currentTrack?.youtubeId);

    this.companionController.update({
      nowSec: t,
      dt,
      tvOn: this.isOn,
      tvBooted: st.tvBooted,
      mvVideoVisible,
      isPlaying: st.isPlaying,
      currentTrack: st.currentTrack,
      moodAccentHex: moodAccent,
      cameraPos: this.camera.position,
      visibleBottomPy: this.visibleBottomPy,
      holdingOrInsertingTape: Boolean(this.tapeDrag?.dragging) || this.tapeFlight !== null,
      hoveredZone: this.hoveredCompanionZone,
      offsetX: st.settings.companionOffsetX ?? 0,
      offsetY: st.settings.companionOffsetY ?? 0,
      userScale: st.settings.companionScale ?? 1,
      brightness: st.settings.companionBrightness ?? 1,
      hatOff: Boolean(st.settings.companionHatOff),
    });

    this.renderer.render(this.scene, this.camera);
    this.renderCount += 1;
    this.updateMvViewportProjection();

    // Only schedule next frame if an animation or active interaction is running!
    // When idle, unfocused, or in another tab -> 0 FPS (zero GPU usage)!
    if (isInteractiveActive || isFocusedDeckEqualizer || isFocusedCompanionListening) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  dispose() {
    this.disposed = true;
    this.stopLoop();
    this.unsubscribeStore?.();
    this.resizeObserver.disconnect();
    window.removeEventListener("pointermove", this.onWindowPointerMove);
    window.removeEventListener("pointerup", this.onWindowPointerUp);
    window.removeEventListener("focus", this.onWindowFocus);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    document.removeEventListener("pointerleave", this.onPointerLeave);
    this.renderer.domElement.removeEventListener("pointerdown", this.onCanvasPointerDown);
    this.renderer.domElement.removeEventListener("wheel", this.onCanvasWheel);
    this.companionController.dispose();
    this.room?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
