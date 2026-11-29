// Synthesized tactile mechanical Web Audio SFX (zero external audio files)

let audioCtx: AudioContext | null = null;
let unlocked = false;
let lastHoverTickMs = 0;

if (typeof window !== 'undefined') {
  const unlock = () => {
    unlocked = true;
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function getCtx(requireUnlocked = false): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (requireUnlocked && !unlocked) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended' && unlocked) {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Ultra-soft plastic riffle tick when sweeping cursor across VHS spines or hardware buttons. */
export function playHoverTick(enabled = true, pitchScale = 1): void {
  if (!enabled) return;
  const nowMs = performance.now();
  if (nowMs - lastHoverTickMs < 28) return;
  lastHoverTickMs = nowMs;

  try {
    const ctx = getCtx(true);
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(240 * pitchScale, now + 0.016);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.02);
  } catch {
    // Ignore
  }
}

/** Hollow plastic sleeve slide + grip thud when pulling a VHS cassette off the shelf. */
export function playTapeGrab(enabled = true): void {
  if (!enabled) return;
  unlocked = true;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const slide = ctx.createOscillator();
    const slideGain = ctx.createGain();
    slide.type = 'triangle';
    slide.frequency.setValueAtTime(175, now);
    slide.frequency.linearRampToValueAtTime(295, now + 0.075);
    slideGain.gain.setValueAtTime(0.055, now);
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    slide.connect(slideGain);
    slideGain.connect(ctx.destination);
    slide.start(now);
    slide.stop(now + 0.095);
  } catch {
    // Ignore
  }
}

export function playKnobClick(enabled = true): void {
  if (!enabled) return;
  unlocked = true;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.032);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } catch {
    // Ignore audio context blocks
  }
}

export function playButtonPress(enabled = true): void {
  if (!enabled) return;
  unlocked = true;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  } catch {
    // Ignore
  }
}

export function playTapeInsert(enabled = true): void {
  if (!enabled) return;
  unlocked = true;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Dust-flap clack & roller catch
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'square';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(58, now + 0.085);
    thudGain.gain.setValueAtTime(0.068, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.1);

    // 2. Motorized VCR carriage elevator whirr
    const whir = ctx.createOscillator();
    const whirGain = ctx.createGain();
    whir.type = 'sawtooth';
    whir.frequency.setValueAtTime(180, now + 0.07);
    whir.frequency.linearRampToValueAtTime(325, now + 0.22);
    whir.frequency.linearRampToValueAtTime(215, now + 0.36);
    whirGain.gain.setValueAtTime(0.001, now + 0.07);
    whirGain.gain.linearRampToValueAtTime(0.038, now + 0.15);
    whirGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    whir.connect(whirGain);
    whirGain.connect(ctx.destination);
    whir.start(now + 0.07);
    whir.stop(now + 0.39);

    // 3. Final drum-head drop latch click
    const latch = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(410, now + 0.34);
    latch.frequency.exponentialRampToValueAtTime(115, now + 0.4);
    latchGain.gain.setValueAtTime(0.06, now + 0.34);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.41);
    latch.connect(latchGain);
    latchGain.connect(ctx.destination);
    latch.start(now + 0.34);
    latch.stop(now + 0.42);
  } catch {
    // Ignore
  }
}

export function playTapeEject(enabled = true): void {
  if (!enabled) return;
  unlocked = true;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const whir = ctx.createOscillator();
    const whirGain = ctx.createGain();
    whir.type = 'sawtooth';
    whir.frequency.setValueAtTime(210, now);
    whir.frequency.linearRampToValueAtTime(340, now + 0.14);
    whirGain.gain.setValueAtTime(0.032, now);
    whirGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    whir.connect(whirGain);
    whirGain.connect(ctx.destination);
    whir.start(now);
    whir.stop(now + 0.18);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(330, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.25);
    gain.gain.setValueAtTime(0.068, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.12);
    osc.stop(now + 0.27);
  } catch {
    // Ignore
  }
}
