import {
  FURINA_VOICELINES,
  FURINA_VOICELINES_BY_ID,
  getFurinaAudioUrl,
  type FurinaVoiceCategory,
  type FurinaVoiceline,
} from "../data/furinaVoicelines";
import type { Track } from "../types/music";

export interface ActiveVoicePlayback {
  line: FurinaVoiceline;
  startedAtMs: number;
}

type PlaybackListener = (active: ActiveVoicePlayback | null) => void;

const TOUCH_COOLDOWN_MS = 16_500;
const STATE_COOLDOWN_MS = 22_000;
const SONG_COMMENT_COOLDOWN_MS = 75_000;
const AMBIENT_INTERVAL_MS = 155_000;

/**
 * Context-aware, non-spammy Japanese voice director & WebAudio RMS lip-sync analyzer for Furina.
 */
class FurinaVoiceDirector {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private timeDomainBuf: Uint8Array<ArrayBuffer> | null = null;
  private sourceConnected = false;

  private activePlayback: ActiveVoicePlayback | null = null;
  private listeners = new Set<PlaybackListener>();
  private fallbackTimer = 0;

  private voiceEnabled = true;
  private voiceVolume = 0.9;
  private globalMuted = false;

  // Smart Cooldown & Session Memory (prevents repetitive spam!)
  private greetedThisSession = false;
  private milestoneSpokenThisSession = false;
  private sessionTouchCount = 0;
  private lastVoiceStartedMs = -60_000;
  private lastTouchVoiceMs = -60_000;
  private lastSongVoiceMs = -90_000;
  private lastCategoryMs = new Map<FurinaVoiceCategory, number>();
  private categoryCursor = new Map<FurinaVoiceCategory, number>();
  private blurredSinceMs: number | null = null;
  private smoothedMouth = 0;

  subscribe(fn: PlaybackListener): () => void {
    this.listeners.add(fn);
    fn(this.activePlayback);
    return () => {
      this.listeners.delete(fn);
    };
  }

  get currentPlayback(): ActiveVoicePlayback | null {
    return this.activePlayback;
  }

  get enabled(): boolean {
    return this.voiceEnabled;
  }

  get isSpeaking(): boolean {
    return (
      Boolean(this.audio && !this.audio.paused && !this.audio.ended) ||
      this.activePlayback !== null
    );
  }

  /**
   * Exact elapsed voice playback time in seconds (reads HTMLAudioElement.currentTime directly,
   * or wall-clock fallback if browser muted autoplay).
   */
  getPlaybackSeconds(): number {
    if (!this.activePlayback) return 0;
    if (this.audio && !this.audio.paused && !this.audio.ended && this.audio.currentTime > 0) {
      return this.audio.currentTime;
    }
    return Math.max(0, (performance.now() - this.activePlayback.startedAtMs) / 1000);
  }

  configure(opts: { enabled: boolean; volume: number; globalMuted: boolean }) {
    this.voiceEnabled = opts.enabled;
    this.voiceVolume = Math.max(0, Math.min(1, opts.volume));
    this.globalMuted = opts.globalMuted;
    this.syncGain();
    if (!this.voiceEnabled && this.isSpeaking) {
      this.stop();
    }
  }

  private syncGain() {
    const effective = !this.voiceEnabled || this.globalMuted ? 0 : this.voiceVolume;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.value = effective;
    } else if (this.audio) {
      this.audio.volume = effective;
    }
  }

  private ensureAudioGraph(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.audio) {
      const el = new Audio();
      el.preload = "auto";
      el.crossOrigin = "anonymous";
      el.addEventListener("ended", () => this.clearPlayback());
      el.addEventListener("error", () => this.clearPlayback());
      this.audio = el;
    }

    if (!this.sourceConnected) {
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          this.audioCtx = new Ctx();
          const src = this.audioCtx.createMediaElementSource(this.audio);
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 256;
          this.analyser.smoothingTimeConstant = 0.55;
          this.gainNode = this.audioCtx.createGain();
          this.timeDomainBuf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

          src.connect(this.analyser);
          this.analyser.connect(this.gainNode);
          this.gainNode.connect(this.audioCtx.destination);
          this.sourceConnected = true;
          this.audio.volume = 1;
        }
      } catch {
        // Fallback to direct HTMLAudioElement playback
      }
    }

    if (this.audioCtx && this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }
    this.syncGain();
    return this.audio;
  }

  private setPlayback(next: ActiveVoicePlayback | null) {
    this.activePlayback = next;
    for (const fn of this.listeners) {
      fn(next);
    }
  }

  private clearPlayback() {
    window.clearTimeout(this.fallbackTimer);
    if (this.activePlayback !== null) {
      this.setPlayback(null);
    }
  }

  stop() {
    window.clearTimeout(this.fallbackTimer);
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.smoothedMouth = 0;
    this.clearPlayback();
  }

  /**
   * Real-time mouth openness (0..1) driven directly by Furina's Japanese voice waveform!
   */
  sampleMouthOpenness(nowSec: number, dt: number): number {
    const playingAudio = Boolean(this.audio && !this.audio.paused && !this.audio.ended);
    let target = 0;

    if (playingAudio && this.analyser && this.timeDomainBuf && this.audioCtx?.state === "running") {
      this.analyser.getByteTimeDomainData(this.timeDomainBuf);
      let sumSq = 0;
      for (let i = 0; i < this.timeDomainBuf.length; i++) {
        const norm = (this.timeDomainBuf[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / this.timeDomainBuf.length);
      target = rms > 0.014 ? Math.min(0.92, (rms - 0.014) * 5.6) : 0;
    } else if (this.activePlayback !== null) {
      const t = this.getPlaybackSeconds();
      const inCue = this.activePlayback.line.cues.some((c) => t >= c.start && t <= c.end);
      target = inCue
        ? Math.max(0, Math.sin(nowSec * 15.5) * 0.42 + Math.sin(nowSec * 23.0) * 0.24) * 0.85
        : 0;
    }

    const rate = target > this.smoothedMouth ? 26 : 16;
    this.smoothedMouth += (target - this.smoothedMouth) * (1 - Math.exp(-dt * rate));
    return this.smoothedMouth;
  }

  private pickFromCategory(cat: FurinaVoiceCategory): FurinaVoiceline | null {
    const pool = FURINA_VOICELINES.filter((v) => v.category === cat);
    if (pool.length === 0) return null;
    const cur = this.categoryCursor.get(cat) ?? 0;
    this.categoryCursor.set(cat, cur + 1);
    return pool[cur % pool.length];
  }

  private playLine(line: FurinaVoiceline, interrupt = false): boolean {
    if (!this.voiceEnabled) return false;
    if (this.isSpeaking && !interrupt) return false;

    const now = performance.now();
    this.lastVoiceStartedMs = now;
    this.lastCategoryMs.set(line.category, now);

    window.clearTimeout(this.fallbackTimer);
    const el = this.ensureAudioGraph();
    this.setPlayback({ line, startedAtMs: now });

    const exactTimeoutMs = Math.round((line.durationSec + 0.35) * 1000);
    if (!el) {
      this.fallbackTimer = window.setTimeout(() => this.clearPlayback(), exactTimeoutMs);
      return true;
    }

    el.pause();
    el.src = getFurinaAudioUrl(line.fileName);
    el.currentTime = 0;
    this.syncGain();

    const playPromise = el.play();
    if (playPromise) {
      playPromise.catch(() => {
        this.fallbackTimer = window.setTimeout(() => this.clearPlayback(), exactTimeoutMs);
      });
    }
    this.fallbackTimer = window.setTimeout(() => this.clearPlayback(), exactTimeoutMs + 800);
    return true;
  }

  /** Called once after user boots TV or interacts for the first time in the session. */
  trySessionGreeting(): boolean {
    if (this.greetedThisSession || !this.voiceEnabled || this.isSpeaking) return false;
    this.greetedThisSession = true;
    const hour = new Date().getHours();
    const id =
      hour >= 22 || hour < 5
        ? "greet_night"
        : hour >= 17
          ? "greet_evening"
          : "greet_morning";
    const line = FURINA_VOICELINES_BY_ID[id];
    return line ? this.playLine(line, false) : false;
  }

  /** Evaluates touch interactions with strict anti-spam cooldowns & milestone progression! */
  triggerTouch(
    kind: "pat" | "caress" | "wink" | "ahoge" | "pout" | "forgive",
    opts?: { explicitButton?: boolean },
  ): boolean {
    if (!this.voiceEnabled) return false;
    const now = performance.now();
    this.greetedThisSession = true;

    if (kind === "forgive") {
      const lastForgive = this.lastCategoryMs.get("forgive") ?? -60_000;
      if (now - lastForgive < 18_000) return false;
      const line = this.pickFromCategory("forgive");
      if (line && this.playLine(line, true)) {
        this.lastTouchVoiceMs = now;
        return true;
      }
      return false;
    }

    if (this.isSpeaking) return false;

    this.sessionTouchCount += 1;
    const effectiveTouchCooldown = opts?.explicitButton ? 8_500 : TOUCH_COOLDOWN_MS;

    if (kind === "ahoge" || kind === "pout") {
      const lastCat = this.lastCategoryMs.get(kind) ?? -60_000;
      const minGap = opts?.explicitButton ? 8_500 : 19_000;
      if (now - lastCat < minGap) return false;
      const line = this.pickFromCategory(kind);
      if (line && this.playLine(line, false)) {
        this.lastTouchVoiceMs = now;
        return true;
      }
      return false;
    }

    if (now - this.lastTouchVoiceMs < effectiveTouchCooldown) {
      return false;
    }

    if (
      (kind === "pat" || kind === "caress") &&
      this.sessionTouchCount >= 4 &&
      !this.milestoneSpokenThisSession
    ) {
      this.milestoneSpokenThisSession = true;
      const milestone = FURINA_VOICELINES_BY_ID.pat_milestone;
      if (milestone && this.playLine(milestone, false)) {
        this.lastTouchVoiceMs = now;
        return true;
      }
    }

    const line = this.pickFromCategory(kind);
    if (line && this.playLine(line, false)) {
      this.lastTouchVoiceMs = now;
      return true;
    }
    return false;
  }

  /** Outfit & Posture Transitions (hat on/off, chat, sleep, TV power off) */
  triggerStateTransition(
    kind: "hat_off" | "hat_on" | "posture_chat" | "posture_sleep" | "tv_power_off",
  ): boolean {
    if (!this.voiceEnabled) return false;
    const now = performance.now();
    const lastCat = this.lastCategoryMs.get(kind) ?? -60_000;
    if (now - lastCat < STATE_COOLDOWN_MS) return false;

    const interrupt = kind === "posture_sleep" || kind === "tv_power_off";
    if (this.isSpeaking && !interrupt) return false;

    const line = this.pickFromCategory(kind);
    return line ? this.playLine(line, interrupt) : false;
  }

  /** Context-aware Music & VCR Reactions */
  triggerMusicEvent(event: "tape_insert" | "like_track", track: Track | null): boolean {
    if (!this.voiceEnabled || !track) return false;
    const now = performance.now();

    if (event === "like_track") {
      if (this.isSpeaking) return false;
      const lastLike = this.lastCategoryMs.get("like_track") ?? -90_000;
      if (now - lastLike < 50_000) return false;
      const line = this.pickFromCategory("like_track");
      return line ? this.playLine(line, false) : false;
    }

    if (track.title.toLowerCase().includes("vaguelette")) {
      const lastVag = this.lastCategoryMs.get("song_vaguelette") ?? -300_000;
      if (now - lastVag < 150_000) return false;
      const line = FURINA_VOICELINES_BY_ID.song_vaguelette;
      if (line && this.playLine(line, true)) {
        this.lastSongVoiceMs = now;
        return true;
      }
      return false;
    }

    if (this.isSpeaking || now - this.lastSongVoiceMs < SONG_COMMENT_COOLDOWN_MS) {
      return false;
    }

    let chosenCat: FurinaVoiceCategory | null = null;
    if (track.region.toLowerCase().includes("fontaine") && Math.random() < 0.68) {
      chosenCat = "song_fontaine";
    } else if ((track.features.energy ?? 0.5) >= 0.68 && Math.random() < 0.52) {
      chosenCat = "song_energetic";
    } else if ((track.features.energy ?? 0.5) <= 0.34 && Math.random() < 0.52) {
      chosenCat = "song_calm";
    }

    if (!chosenCat) return false;
    const line = this.pickFromCategory(chosenCat);
    if (line && this.playLine(line, false)) {
      this.lastSongVoiceMs = now;
      return true;
    }
    return false;
  }

  notifyWindowBlur() {
    if (this.blurredSinceMs === null) {
      this.blurredSinceMs = performance.now();
    }
  }

  notifyWindowFocus(): boolean {
    const blurredAt = this.blurredSinceMs;
    this.blurredSinceMs = null;
    if (blurredAt === null || !this.voiceEnabled || this.isSpeaking) return false;
    const awayMs = performance.now() - blurredAt;
    const lastWb = this.lastCategoryMs.get("welcome_back") ?? -300_000;
    if (awayMs >= 75_000 && performance.now() - lastWb >= 180_000) {
      const line = FURINA_VOICELINES_BY_ID.welcome_back;
      return line ? this.playLine(line, false) : false;
    }
    return false;
  }

  /** Periodic quiet check while listening to music together (~every 2.5+ min of silence). */
  tickAmbient(isPlayingMusic: boolean, isSleeping: boolean): boolean {
    if (!this.voiceEnabled || !isPlayingMusic || isSleeping || this.isSpeaking) {
      return false;
    }
    const now = performance.now();
    if (now - this.lastVoiceStartedMs < AMBIENT_INTERVAL_MS) {
      return false;
    }
    const line = this.pickFromCategory("ambient");
    return line ? this.playLine(line, false) : false;
  }
}

export const furinaVoiceDirector = new FurinaVoiceDirector();
