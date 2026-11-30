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

export interface LipSyncWeights {
  a: number;
  i: number;
  u: number;
  e: number;
  o: number;
  energy: number;
}

type VowelCode = "a" | "i" | "u" | "e" | "o" | "c";
type PlaybackListener = (active: ActiveVoicePlayback | null) => void;

// Strict organic pacing so Furina NEVER feels like a repetitive soundboard!
const GLOBAL_MIN_VOICE_GAP_MS = 42_000; // 42s natural breathing room between ordinary voice lines
const PER_LINE_COOLDOWN_MS = 180_000; // 3 full minutes before the exact same clip can ever repeat
const SONG_COMMENT_COOLDOWN_MS = 110_000;
const AMBIENT_INTERVAL_MS = 180_000;

const VOWEL_A_CHARS = /[あぁかがさざただなはばぱまやゃらわアァカガサザタダナハバパマヤャラワ]/;
const VOWEL_I_CHARS = /[いぃきぎしじちぢにひびぴみりイィキギシジチヂニヒビピミリ]/;
const VOWEL_U_CHARS = /[うぅくぐすずつづぬふぶぷむゆゅるウゥクグスズツヅヌフブプムユュルヴ]/;
const VOWEL_E_CHARS = /[えぇけげせぜてでねへべぺめれエェケゲセゼテデネヘベペメレ]/;
const VOWEL_O_CHARS = /[おぉこごそぞとどのほぼぽもよょろをオォコゴソゾトドノホボポモヨョロヲ]/;
const PAUSE_CHARS = /[んンっッ…、。！？「」『』〜ー\s]/;

function extractJapaneseVowelTrack(ja: string): VowelCode[] {
  const out: VowelCode[] = [];
  const fallbackCycle: VowelCode[] = ["a", "i", "o", "e", "u"];
  let kanjiIdx = 0;
  for (const ch of ja) {
    if (VOWEL_A_CHARS.test(ch)) out.push("a");
    else if (VOWEL_I_CHARS.test(ch)) out.push("i");
    else if (VOWEL_U_CHARS.test(ch)) out.push("u");
    else if (VOWEL_E_CHARS.test(ch)) out.push("e");
    else if (VOWEL_O_CHARS.test(ch)) out.push("o");
    else if (PAUSE_CHARS.test(ch)) out.push("c");
    else {
      // Kanji (typically 2 morae): alternate naturally without sticking on one vowel
      out.push(fallbackCycle[kanjiIdx % fallbackCycle.length]);
      kanjiIdx += 1;
    }
  }
  return out.length > 0 ? out : ["a", "o", "e", "i"];
}

const VOWEL_TRACK_CACHE = new Map<string, VowelCode[]>();
for (const v of FURINA_VOICELINES) {
  VOWEL_TRACK_CACHE.set(v.id, extractJapaneseVowelTrack(v.ja));
}

/**
 * Context-aware, organic non-spammy Japanese voice director + 5-vowel (A/I/U/E/O) WebAudio lip-sync engine.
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

  // Anti-spam & long-term memory
  private greetedThisSession = false;
  private milestoneSpokenThisSession = false;
  private sessionTouchCount = 0;
  private lastVoiceEndedOrStartedMs = -120_000;
  private lastSongVoiceMs = -180_000;
  private lastLinePlayedMs = new Map<string, number>();
  private blurredSinceMs: number | null = null;

  // Co-articulated 5-vowel lip-sync state (Disney Slow-In / Slow-Out)
  private lipState: LipSyncWeights = { a: 0, i: 0, u: 0, e: 0, o: 0, energy: 0 };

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
          this.analyser.smoothingTimeConstant = 0.5;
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
    this.lastVoiceEndedOrStartedMs = performance.now();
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
    this.lipState = { a: 0, i: 0, u: 0, e: 0, o: 0, energy: 0 };
    this.clearPlayback();
  }

  /**
   * Real-time 5-Vowel (あ・い・う・え・お) co-articulated lip-sync driven by
   * actual WebAudio RMS envelope + Japanese kana phoneme alignment!
   */
  sampleLipSync(nowSec: number, dt: number): LipSyncWeights {
    const playingAudio = Boolean(this.audio && !this.audio.paused && !this.audio.ended);
    let rawEnergy = 0;

    if (playingAudio && this.analyser && this.timeDomainBuf && this.audioCtx?.state === "running") {
      this.analyser.getByteTimeDomainData(this.timeDomainBuf);
      let sumSq = 0;
      for (let i = 0; i < this.timeDomainBuf.length; i++) {
        const norm = (this.timeDomainBuf[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / this.timeDomainBuf.length);
      rawEnergy = rms > 0.015 ? Math.min(1.0, (rms - 0.015) * 5.8) : 0;
    } else if (this.activePlayback !== null) {
      const t = this.getPlaybackSeconds();
      const inCue = this.activePlayback.line.cues.some((c) => t >= c.start && t <= c.end);
      rawEnergy = inCue
        ? Math.max(0, Math.sin(nowSec * 14.5) * 0.45 + Math.sin(nowSec * 21.0) * 0.28 + 0.15)
        : 0;
    }

    let tA = 0;
    let tI = 0;
    let tU = 0;
    let tE = 0;
    let tO = 0;

    if (rawEnergy > 0.02 && this.activePlayback) {
      const line = this.activePlayback.line;
      const track = VOWEL_TRACK_CACHE.get(line.id);
      if (track && track.length > 0) {
        const progress = Math.max(0, Math.min(0.999, this.getPlaybackSeconds() / Math.max(0.5, line.durationSec)));
        const fIdx = progress * (track.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(track.length - 1, i0 + 1);
        const blend = fIdx - i0;

        const addVowel = (v: VowelCode, w: number) => {
          const scaled = w * rawEnergy;
          if (v === "a") tA += scaled * 0.78;
          else if (v === "i") tI += scaled * 0.62;
          else if (v === "u") tU += scaled * 0.68;
          else if (v === "e") tE += scaled * 0.65;
          else if (v === "o") tO += scaled * 0.74;
          else tA += scaled * 0.18; // subtle breath parting on consonant/mora transition
        };
        addVowel(track[i0], 1 - blend);
        addVowel(track[i1], blend);
      } else {
        tA = rawEnergy * 0.65;
      }
    }

    // Asymmetric Slow-In / Slow-Out: crisp syllable attack (26), softer elastic mouth closure (16)
    const smooth = (cur: number, target: number) => {
      const rate = target > cur ? 26 : 16;
      return cur + (target - cur) * (1 - Math.exp(-dt * rate));
    };

    this.lipState.a = smooth(this.lipState.a, tA);
    this.lipState.i = smooth(this.lipState.i, tI);
    this.lipState.u = smooth(this.lipState.u, tU);
    this.lipState.e = smooth(this.lipState.e, tE);
    this.lipState.o = smooth(this.lipState.o, tO);
    this.lipState.energy = smooth(this.lipState.energy, rawEnergy);
    return this.lipState;
  }

  /** Picks a fresh, non-recently-played line from a category (never repeats within 3 minutes!). */
  private pickFreshFromCategory(cat: FurinaVoiceCategory, now: number): FurinaVoiceline | null {
    const pool = FURINA_VOICELINES.filter((v) => v.category === cat);
    if (pool.length === 0) return null;

    const fresh = pool.filter((v) => {
      const last = this.lastLinePlayedMs.get(v.id) ?? -999_999;
      return now - last >= PER_LINE_COOLDOWN_MS;
    });
    if (fresh.length === 0) return null;
    return fresh[Math.floor(Math.random() * fresh.length)];
  }

  private playLine(line: FurinaVoiceline, interrupt = false): boolean {
    if (!this.voiceEnabled) return false;
    if (this.isSpeaking && !interrupt) return false;

    const now = performance.now();
    this.lastVoiceEndedOrStartedMs = now;
    this.lastLinePlayedMs.set(line.id, now);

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

  /** Called once after user boots TV for the first time in the session. */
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

  /**
   * Organic touch reactions: physical animation ALWAYS plays,
   * while voice only speaks occasionally (40% chance, >= 42s global gap, >= 3min per-line memory!).
   */
  triggerTouch(
    kind: "pat" | "caress" | "wink" | "ahoge" | "pout" | "forgive",
  ): boolean {
    if (!this.voiceEnabled) return false;
    const now = performance.now();
    this.greetedThisSession = true;

    // Special emotional resolution: comforting her while she is pouting
    if (kind === "forgive") {
      const line = this.pickFreshFromCategory("forgive", now);
      return line ? this.playLine(line, true) : false;
    }

    if (this.isSpeaking) return false;

    this.sessionTouchCount += 1;

    // Enforce global 42-second breathing room so Furina NEVER spams on consecutive interactions!
    if (now - this.lastVoiceEndedOrStartedMs < GLOBAL_MIN_VOICE_GAP_MS) {
      return false;
    }

    // Rare heartfelt milestone confession after 5+ affectionate touches (once per session)
    if (
      (kind === "pat" || kind === "caress") &&
      this.sessionTouchCount >= 5 &&
      !this.milestoneSpokenThisSession
    ) {
      this.milestoneSpokenThisSession = true;
      const milestone = FURINA_VOICELINES_BY_ID.pat_milestone;
      if (milestone && this.playLine(milestone, false)) {
        return true;
      }
    }

    // Organic 45% speech probability so clicking isn't mechanically 1-to-1 with audio!
    if (Math.random() > 0.45) {
      return false;
    }

    const line = this.pickFreshFromCategory(kind, now);
    return line ? this.playLine(line, false) : false;
  }

  /** Outfit & Posture Transitions — strictly gated by 42s global gap + 3min per-line memory + 45% chance! */
  triggerStateTransition(
    kind: "hat_off" | "hat_on" | "posture_chat" | "posture_sleep" | "tv_power_off",
  ): boolean {
    if (!this.voiceEnabled || this.isSpeaking) return false;
    const now = performance.now();
    if (now - this.lastVoiceEndedOrStartedMs < GLOBAL_MIN_VOICE_GAP_MS) {
      return false;
    }
    if (kind !== "tv_power_off" && Math.random() > 0.48) {
      return false;
    }
    const line = this.pickFreshFromCategory(kind, now);
    return line ? this.playLine(line, false) : false;
  }

  /** Context-aware Music & VCR Reactions */
  triggerMusicEvent(event: "tape_insert" | "like_track", track: Track | null): boolean {
    if (!this.voiceEnabled || !track) return false;
    const now = performance.now();

    if (event === "like_track") {
      if (this.isSpeaking || now - this.lastVoiceEndedOrStartedMs < GLOBAL_MIN_VOICE_GAP_MS) {
        return false;
      }
      if (Math.random() > 0.45) return false;
      const line = this.pickFreshFromCategory("like_track", now);
      return line ? this.playLine(line, false) : false;
    }

    // Signature Song: La vaguelette (once every 5 minutes)
    if (track.title.toLowerCase().includes("vaguelette")) {
      const lastVag = this.lastLinePlayedMs.get("song_vaguelette") ?? -999_999;
      if (now - lastVag < 300_000) return false;
      const line = FURINA_VOICELINES_BY_ID.song_vaguelette;
      if (line && this.playLine(line, true)) {
        this.lastSongVoiceMs = now;
        return true;
      }
      return false;
    }

    if (
      this.isSpeaking ||
      now - this.lastVoiceEndedOrStartedMs < GLOBAL_MIN_VOICE_GAP_MS ||
      now - this.lastSongVoiceMs < SONG_COMMENT_COOLDOWN_MS
    ) {
      return false;
    }

    let chosenCat: FurinaVoiceCategory | null = null;
    if (track.region.toLowerCase().includes("fontaine") && Math.random() < 0.45) {
      chosenCat = "song_fontaine";
    } else if ((track.features.energy ?? 0.5) >= 0.68 && Math.random() < 0.35) {
      chosenCat = "song_energetic";
    } else if ((track.features.energy ?? 0.5) <= 0.34 && Math.random() < 0.35) {
      chosenCat = "song_calm";
    }

    if (!chosenCat) return false;
    const line = this.pickFreshFromCategory(chosenCat, now);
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
    const now = performance.now();
    if (awayMs >= 120_000) {
      const line = this.pickFreshFromCategory("welcome_back", now);
      return line ? this.playLine(line, false) : false;
    }
    return false;
  }

  /** Rare quiet whisper after >= 3 minutes of peaceful music listening together. */
  tickAmbient(isPlayingMusic: boolean, isSleeping: boolean): boolean {
    if (!this.voiceEnabled || !isPlayingMusic || isSleeping || this.isSpeaking) {
      return false;
    }
    const now = performance.now();
    if (now - this.lastVoiceEndedOrStartedMs < AMBIENT_INTERVAL_MS) {
      return false;
    }
    const line = this.pickFreshFromCategory("ambient", now);
    return line ? this.playLine(line, false) : false;
  }
}

export const furinaVoiceDirector = new FurinaVoiceDirector();
