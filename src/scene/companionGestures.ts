import { Bone, MathUtils } from 'three';

export type HandGestureId =
  | 'idle_tv'
  | 'chat_grace'
  | 'cheek_caress'
  | 'peace_wink'
  | 'ahoge_guard'
  | 'pout_cross'
  | 'happy_clasp'
  | 'sleep_nestle';

export type FingerPreset = 'relaxed' | 'open_soft' | 'peace_v' | 'fist_cute' | 'cupped';

interface ArmAngles {
  shX: number;
  shY: number;
  shZ: number;
  uX: number;
  uY: number;
  uZ: number;
  eX: number;
  eY: number;
  eZ: number;
  wX: number;
  wY: number;
  wZ: number;
  fingers: FingerPreset;
}

interface GestureTarget {
  left: ArmAngles;
  right: ArmAngles;
}

/**
 * Right-arm reference angles in Three.js right-handed coordinates (`YXZ` Euler order):
 * - Right arm rest vector points (-X, -Y) at ~38 deg below horizontal; character faces +Z.
 * - `uY > 0` swings right arm FORWARD toward +Z; `uZ < 0` lifts arm UP toward +Y.
 * - `eZ < 0` bends forearm UPWARD toward face/chest; `eY > 0` tucks forearm inward.
 * Left arm mirrors signs on Y and Z automatically!
 */
function mirrorRightToLeft(r: ArmAngles): ArmAngles {
  return {
    shX: r.shX,
    shY: -r.shY,
    shZ: -r.shZ,
    uX: r.uX,
    uY: -r.uY,
    uZ: -r.uZ,
    eX: r.eX,
    eY: -r.eY,
    eZ: -r.eZ,
    wX: r.wX,
    wY: -r.wY,
    wZ: -r.wZ,
    fingers: r.fingers,
  };
}

const GESTURE_PRESETS: Record<HandGestureId, GestureTarget> = {
  // Relaxed seated hands resting softly in lap while watching TV
  idle_tv: {
    right: {
      shX: 0, shY: 0.04, shZ: 0.08,
      uX: 0.08, uY: 0.26, uZ: 0.36,
      eX: 0.0, eY: 0.58, eZ: -0.22,
      wX: 0.05, wY: 0.1, wZ: -0.08,
      fingers: 'relaxed',
    },
    left: mirrorRightToLeft({
      shX: 0, shY: 0.04, shZ: 0.08,
      uX: 0.08, uY: 0.26, uZ: 0.36,
      eX: 0.0, eY: 0.58, eZ: -0.22,
      wX: 0.05, wY: 0.1, wZ: -0.08,
      fingers: 'relaxed',
    }),
  },

  // Graceful theatrical Furina pose when facing you / talking / singing La vaguelette:
  // Right hand lifted gracefully near collarbone/jabot brooch, left hand softly poised lower
  chat_grace: {
    right: {
      shX: 0.06, shY: 0.12, shZ: -0.06,
      uX: 0.16, uY: 0.88, uZ: 0.18,
      eX: 0.22, eY: 1.05, eZ: -1.42,
      wX: -0.18, wY: -0.22, wZ: -0.24,
      fingers: 'open_soft',
    },
    left: mirrorRightToLeft({
      shX: 0.02, shY: 0.08, shZ: 0.04,
      uX: 0.12, uY: 0.52, uZ: 0.28,
      eX: 0.10, eY: 0.85, eZ: -0.78,
      wX: -0.08, wY: -0.10, wZ: -0.14,
      fingers: 'relaxed',
    }),
  },

  // Tender Cheek Caress: Right hand raised right up against her cheek/jaw as if cradling your palm!
  cheek_caress: {
    right: {
      shX: 0.12, shY: 0.16, shZ: -0.22,
      uX: 0.10, uY: 1.04, uZ: -0.46,
      eX: 0.16, eY: 0.48, eZ: -1.74,
      wX: -0.22, wY: 0.30, wZ: 0.18,
      fingers: 'cupped',
    },
    left: mirrorRightToLeft({
      shX: 0.04, shY: 0.12, shZ: -0.06,
      uX: 0.14, uY: 0.86, uZ: 0.10,
      eX: 0.18, eY: 1.15, eZ: -1.32,
      wX: -0.12, wY: -0.18, wZ: -0.18,
      fingers: 'open_soft',
    }),
  },

  // Playful Wink + Cute V-Sign / Peace Sign right beside her winking eye/cheek!
  peace_wink: {
    right: {
      shX: 0.14, shY: 0.12, shZ: -0.26,
      uX: 0.04, uY: 0.76, uZ: -0.62,
      eX: 0.04, eY: 0.28, eZ: -1.56,
      wX: 0.18, wY: -0.22, wZ: 0.36,
      fingers: 'peace_v',
    },
    left: mirrorRightToLeft({
      shX: 0.04, shY: 0.12, shZ: -0.04,
      uX: 0.14, uY: 0.76, uZ: 0.14,
      eX: 0.16, eY: 1.05, eZ: -1.16,
      wX: -0.10, wY: -0.12, wZ: -0.15,
      fingers: 'open_soft',
    }),
  },

  // Surprised Ahoge Guard: Both hands fly up defensively near her head/cheeks to protect her bouncing curl!
  ahoge_guard: {
    right: {
      shX: 0.12, shY: 0.14, shZ: -0.22,
      uX: 0.04, uY: 0.92, uZ: -0.42,
      eX: 0.10, eY: 0.50, eZ: -1.68,
      wX: -0.10, wY: 0.22, wZ: 0.22,
      fingers: 'open_soft',
    },
    left: mirrorRightToLeft({
      shX: 0.10, shY: 0.14, shZ: -0.18,
      uX: 0.06, uY: 0.86, uZ: -0.32,
      eX: 0.12, eY: 0.56, eZ: -1.56,
      wX: -0.12, wY: 0.20, wZ: 0.20,
      fingers: 'open_soft',
    }),
  },

  // Cute Sulky Pout: Arms folded snugly high across chest with cute closed fists!
  pout_cross: {
    right: {
      shX: 0.06, shY: 0.18, shZ: -0.04,
      uX: 0.22, uY: 0.96, uZ: 0.14,
      eX: 0.28, eY: 1.38, eZ: -1.24,
      wX: -0.10, wY: 0.15, wZ: -0.12,
      fingers: 'fist_cute',
    },
    left: mirrorRightToLeft({
      shX: 0.06, shY: 0.18, shZ: -0.02,
      uX: 0.24, uY: 0.94, uZ: 0.18,
      eX: 0.25, eY: 1.32, eZ: -1.16,
      wX: -0.10, wY: 0.15, wZ: -0.12,
      fingers: 'fist_cute',
    }),
  },

  // Happy Shy Double-Hand Clasp right below her chin/collar when head-patted or forgiven!
  happy_clasp: {
    right: {
      shX: 0.08, shY: 0.16, shZ: -0.10,
      uX: 0.16, uY: 0.96, uZ: -0.06,
      eX: 0.20, eY: 0.98, eZ: -1.52,
      wX: -0.16, wY: 0.22, wZ: 0.12,
      fingers: 'cupped',
    },
    left: mirrorRightToLeft({
      shX: 0.08, shY: 0.16, shZ: -0.10,
      uX: 0.16, uY: 0.96, uZ: -0.06,
      eX: 0.20, eY: 0.98, eZ: -1.52,
      wX: -0.16, wY: 0.22, wZ: 0.12,
      fingers: 'cupped',
    }),
  },

  // Peaceful Sleep Nestle: Soft curled hands tucked cozily near her collar/chest
  sleep_nestle: {
    right: {
      shX: 0.04, shY: 0.14, shZ: 0.04,
      uX: 0.18, uY: 0.72, uZ: 0.26,
      eX: 0.14, eY: 1.05, eZ: -1.18,
      wX: -0.15, wY: 0.18, wZ: 0.10,
      fingers: 'cupped',
    },
    left: mirrorRightToLeft({
      shX: 0.04, shY: 0.14, shZ: 0.04,
      uX: 0.18, uY: 0.72, uZ: 0.26,
      eX: 0.14, eY: 1.05, eZ: -1.18,
      wX: -0.15, wY: 0.18, wZ: 0.10,
      fingers: 'cupped',
    }),
  },
};

interface FingerCurls {
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
  vSpread: number;
}

const FINGER_CURLS: Record<FingerPreset, FingerCurls> = {
  relaxed: { thumb: 0.18, index: 0.22, middle: 0.28, ring: 0.34, pinky: 0.40, vSpread: 0 },
  open_soft: { thumb: 0.08, index: 0.10, middle: 0.14, ring: 0.20, pinky: 0.24, vSpread: 0.04 },
  cupped: { thumb: 0.24, index: 0.36, middle: 0.42, ring: 0.48, pinky: 0.54, vSpread: 0 },
  fist_cute: { thumb: 0.58, index: 0.92, middle: 0.98, ring: 1.02, pinky: 1.05, vSpread: 0 },
  peace_v: { thumb: 0.62, index: 0.04, middle: 0.05, ring: 1.04, pinky: 1.08, vSpread: 0.18 },
};

interface SmoothedArm {
  shX: number; shY: number; shZ: number;
  uX: number; uY: number; uZ: number;
  eX: number; eY: number; eZ: number;
  wX: number; wY: number; wZ: number;
  thumb: number; index: number; middle: number; ring: number; pinky: number; vSpread: number;
}

function makeInitialArm(a: ArmAngles): SmoothedArm {
  const f = FINGER_CURLS[a.fingers];
  return {
    shX: a.shX, shY: a.shY, shZ: a.shZ,
    uX: a.uX, uY: a.uY, uZ: a.uZ,
    eX: a.eX, eY: a.eY, eZ: a.eZ,
    wX: a.wX, wY: a.wY, wZ: a.wZ,
    thumb: f.thumb, index: f.index, middle: f.middle, ring: f.ring, pinky: f.pinky, vSpread: f.vSpread,
  };
}

/**
 * Smoothly animates both arms, wrists, and all 10 articulated fingers for POV companions.
 */
export class CompanionHandAnimator {
  private left: SmoothedArm = makeInitialArm(GESTURE_PRESETS.idle_tv.left);
  private right: SmoothedArm = makeInitialArm(GESTURE_PRESETS.idle_tv.right);

  reset() {
    this.left = makeInitialArm(GESTURE_PRESETS.idle_tv.left);
    this.right = makeInitialArm(GESTURE_PRESETS.idle_tv.right);
  }

  private lerpArm(cur: SmoothedArm, target: ArmAngles, k: number) {
    const f = FINGER_CURLS[target.fingers];
    cur.shX += (target.shX - cur.shX) * k;
    cur.shY += (target.shY - cur.shY) * k;
    cur.shZ += (target.shZ - cur.shZ) * k;
    cur.uX += (target.uX - cur.uX) * k;
    cur.uY += (target.uY - cur.uY) * k;
    cur.uZ += (target.uZ - cur.uZ) * k;
    cur.eX += (target.eX - cur.eX) * k;
    cur.eY += (target.eY - cur.eY) * k;
    cur.eZ += (target.eZ - cur.eZ) * k;
    cur.wX += (target.wX - cur.wX) * k;
    cur.wY += (target.wY - cur.wY) * k;
    cur.wZ += (target.wZ - cur.wZ) * k;
    cur.thumb += (f.thumb - cur.thumb) * k;
    cur.index += (f.index - cur.index) * k;
    cur.middle += (f.middle - cur.middle) * k;
    cur.ring += (f.ring - cur.ring) * k;
    cur.pinky += (f.pinky - cur.pinky) * k;
    cur.vSpread += (f.vSpread - cur.vSpread) * k;
  }

  private setEuler(bones: Map<string, Bone>, name: string, rx: number, ry: number, rz: number) {
    const b = bones.get(name);
    if (!b) return;
    b.rotation.set(rx, ry, rz, 'YXZ');
  }

  private applyFingers(bones: Map<string, Bone>, side: '左' | '右', arm: SmoothedArm, breathWave: number) {
    // Left fingers curl around -Z; Right fingers curl around +Z
    const s = side === '左' ? -1 : 1;
    const micro = breathWave * 0.035;

    // Thumb (親指0, 親指1, 親指2)
    this.setEuler(bones, `${side}親指０`, 0.15 * arm.thumb, -s * 0.35 * arm.thumb, s * 0.25 * arm.thumb);
    this.setEuler(bones, `${side}親指１`, 0.08 * arm.thumb, -s * 0.42 * arm.thumb, s * 0.32 * arm.thumb);
    this.setEuler(bones, `${side}親指２`, 0, -s * 0.38 * arm.thumb, s * 0.45 * arm.thumb);

    // Index (人指1..3) with optional V-sign spread
    const idxCurl = MathUtils.clamp(arm.index + micro, 0, 1.35);
    this.setEuler(bones, `${side}人指１`, 0, -s * arm.vSpread, s * idxCurl * 0.92);
    this.setEuler(bones, `${side}人指２`, 0, 0, s * idxCurl * 1.05);
    this.setEuler(bones, `${side}人指３`, 0, 0, s * idxCurl * 0.85);

    // Middle (中指1..3)
    const midCurl = MathUtils.clamp(arm.middle + micro, 0, 1.35);
    this.setEuler(bones, `${side}中指１`, 0, s * arm.vSpread * 0.85, s * midCurl * 0.95);
    this.setEuler(bones, `${side}中指２`, 0, 0, s * midCurl * 1.08);
    this.setEuler(bones, `${side}中指３`, 0, 0, s * midCurl * 0.88);

    // Ring (薬指1..3)
    const ringCurl = MathUtils.clamp(arm.ring + micro, 0, 1.4);
    this.setEuler(bones, `${side}薬指１`, 0, 0, s * ringCurl * 0.98);
    this.setEuler(bones, `${side}薬指２`, 0, 0, s * ringCurl * 1.12);
    this.setEuler(bones, `${side}薬指３`, 0, 0, s * ringCurl * 0.90);

    // Pinky (小指1..3)
    const pinkCurl = MathUtils.clamp(arm.pinky + micro, 0, 1.45);
    this.setEuler(bones, `${side}小指１`, 0, 0, s * pinkCurl * 1.0);
    this.setEuler(bones, `${side}小指２`, 0, 0, s * pinkCurl * 1.14);
    this.setEuler(bones, `${side}小指３`, 0, 0, s * pinkCurl * 0.92);
  }

  update(
    bones: Map<string, Bone>,
    gesture: HandGestureId,
    opts: {
      dt: number;
      nowSec: number;
      sign: 1 | -1;
      breathSin: number;
      bopBlend: number;
      musicAmp: number;
      speakingMouth: number;
    },
  ) {
    const { dt, nowSec, sign, breathSin, bopBlend, musicAmp, speakingMouth } = opts;
    const rawTarget = GESTURE_PRESETS[gesture] ?? GESTURE_PRESETS.idle_tv;

    // Mirror dominant hand gracefully if sitting on the right side of screen!
    const targetLeft = sign === 1 ? rawTarget.left : mirrorRightToLeft(rawTarget.right);
    const targetRight = sign === 1 ? rawTarget.right : mirrorRightToLeft(rawTarget.left);

    const k = 1 - Math.exp(-dt * 7.2);
    this.lerpArm(this.left, targetLeft, k);
    this.lerpArm(this.right, targetRight, k);

    // Organic alive motion: breathing shoulder lift + gentle wrist/hand music sway + speaking emphasis!
    const talkLift = speakingMouth * 0.09;
    const sway = Math.sin(nowSec * 2.1) * 0.038 * (0.35 + musicAmp);
    const wristGrace = Math.cos(nowSec * 2.4) * 0.065 * (0.3 + musicAmp) + talkLift * 0.8;

    // Left Arm
    this.setEuler(
      bones,
      '左肩',
      this.left.shX,
      this.left.shY,
      this.left.shZ + breathSin * 0.02 + bopBlend * 0.03,
    );
    this.setEuler(bones, '左腕', this.left.uX, this.left.uY, this.left.uZ + sway * 0.5);
    this.setEuler(bones, '左ひじ', this.left.eX, this.left.eY, this.left.eZ + talkLift * 0.45);
    this.setEuler(bones, '左手首', this.left.wX + wristGrace * 0.4, this.left.wY, this.left.wZ + wristGrace * 0.5);
    this.applyFingers(bones, '左', this.left, breathSin);

    // Right Arm
    this.setEuler(
      bones,
      '右肩',
      this.right.shX,
      this.right.shY,
      this.right.shZ - breathSin * 0.02 - bopBlend * 0.03,
    );
    this.setEuler(bones, '右腕', this.right.uX, this.right.uY, this.right.uZ - sway * 0.5);
    this.setEuler(bones, '右ひじ', this.right.eX, this.right.eY, this.right.eZ - talkLift * 0.65);
    this.setEuler(
      bones,
      '右手首',
      this.right.wX + wristGrace * 0.5,
      this.right.wY,
      this.right.wZ - wristGrace * 0.6,
    );
    this.applyFingers(bones, '右', this.right, breathSin);
  }
}
