import {
  AmbientLight,
  Bone,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { COMPANION_MAP, type CompanionSpec } from '../data/companions';
import type { CompanionId, CompanionSeat, Track } from '../types/music';
import { P } from './frame';
import { loadPmxCharacter, type LoadedPmxCharacter } from './pmxLoader';

const SEAT_CONFIG: Record<
  CompanionSeat,
  { px: number; crownPy: number; depth: number; turnSign: 1 | -1; baseInwardYaw: number }
> = {
  center: { px: 895, crownPy: 716, depth: 26.5, turnSign: 1, baseInwardYaw: 0.28 },
  left: { px: 605, crownPy: 684, depth: 26.8, turnSign: 1, baseInwardYaw: 0.36 },
  right: { px: 1405, crownPy: 686, depth: 26.8, turnSign: -1, baseInwardYaw: 0.34 },
};

const MODEL_WORLD_SCALE = 1.04;

export interface CompanionUpdateInput {
  nowSec: number;
  dt: number;
  tvOn: boolean;
  isPlaying: boolean;
  currentTrack: Track | null;
  moodAccentHex: string;
  cameraPos: Vector3;
  holdingOrInsertingTape: boolean;
  headHovered: boolean;
}

export class CompanionController {
  readonly rootGroup = new Group();
  readonly headHitMesh: Mesh;

  private hemiLight: HemisphereLight;
  private keyLight: DirectionalLight;
  private crtBounceLight: PointLight;
  private rimLight: AmbientLight;

  private activeId: CompanionId = 'none';
  private activeSeat: CompanionSeat = 'center';
  private character: LoadedPmxCharacter | null = null;
  private abortCtrl: AbortController | null = null;
  private isLoadingModel = false;

  // Smooth procedural animation state
  private patUntilSec = -10;
  private patBlend = 0; // 0 = watching TV, 1 = turned over shoulder smiling at viewer
  private hoverBlend = 0;
  private duckBlend = 0;
  private beatPhase = 0;
  private patLineIndex = 0;

  // Natural eye-blink state
  private nextBlinkAt = 2.4;
  private blinkStartAt = -10;

  // Temporary math scratchpad (zero per-frame allocations)
  private tmpEuler = new Euler();
  private tmpQuat = new Quaternion();
  private tmpVec = new Vector3();
  private targetSeatWorld = new Vector3();
  private smoothedRootPos = new Vector3();
  private hasInitialPos = false;

  constructor(
    scene: Scene,
    private onRequestRender: () => void,
  ) {
    this.rootGroup.name = 'pov-lap-companion';
    scene.add(this.rootGroup);

    // Room-matched anime lighting (only affects MeshToonMaterial on the 3D companion;
    // existing room walls/TV/tapes use unlit ShaderMaterial & MeshBasicMaterial)
    this.hemiLight = new HemisphereLight(0x7ca6c8, 0x261a24, 1.15);
    this.keyLight = new DirectionalLight(0xfff1e2, 0.92);
    this.keyLight.position.set(8, 34, -46);
    this.crtBounceLight = new PointLight(0x6ec4f0, 1.35, 95, 1.35);
    this.crtBounceLight.position.set(0, 3, -64);
    this.rimLight = new AmbientLight(0x3a4d5c, 0.45);

    scene.add(this.hemiLight);
    scene.add(this.keyLight);
    scene.add(this.crtBounceLight);
    scene.add(this.rimLight);

    // Lightweight O(1) invisible raycast sphere tracking the character's head
    const hitGeo = new SphereGeometry(2.55, 12, 10);
    const hitMat = new MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.headHitMesh = new Mesh(hitGeo, hitMat);
    this.headHitMesh.visible = false;
    this.headHitMesh.userData = { kind: 'companion' };
    scene.add(this.headHitMesh);
  }

  get currentSpec(): CompanionSpec | null {
    if (this.activeId === 'none') return null;
    return COMPANION_MAP[this.activeId] ?? null;
  }

  get hasVisibleCompanion(): boolean {
    return this.activeId !== 'none' && this.character !== null;
  }

  get loading(): boolean {
    return this.isLoadingModel;
  }

  setSeat(seat: CompanionSeat) {
    if (this.activeSeat === seat) return;
    this.activeSeat = seat;
    this.onRequestRender();
  }

  setCompanion(id: CompanionId, seat?: CompanionSeat) {
    if (seat) this.activeSeat = seat;
    if (this.activeId === id) return;

    this.activeId = id;
    this.abortCtrl?.abort();
    this.abortCtrl = null;

    if (this.character) {
      this.rootGroup.remove(this.character.mesh);
      this.character.dispose();
      this.character = null;
    }
    this.headHitMesh.visible = false;
    this.patBlend = 0;
    this.patUntilSec = -10;
    this.hasInitialPos = false;

    if (id === 'none') {
      this.isLoadingModel = false;
      this.onRequestRender();
      return;
    }

    const spec = COMPANION_MAP[id];
    if (!spec) return;

    const ctrl = new AbortController();
    this.abortCtrl = ctrl;
    this.isLoadingModel = true;
    this.onRequestRender();

    loadPmxCharacter(
      spec.pmxDir,
      spec.pmxFile,
      () => {
        if (!ctrl.signal.aborted) {
          this.onRequestRender();
        }
      },
      ctrl.signal,
    )
      .then((loaded) => {
        if (ctrl.signal.aborted || this.activeId !== id) {
          loaded.dispose();
          return;
        }
        this.isLoadingModel = false;
        this.character = loaded;
        loaded.mesh.scale.setScalar(MODEL_WORLD_SCALE);
        this.applyBaseSeatedPose(loaded);
        this.rootGroup.add(loaded.mesh);
        this.headHitMesh.visible = true;
        // Give a brief welcoming glance back when first sitting down in your lap!
        this.patUntilSec = performance.now() / 1000 + 2.2;
        this.onRequestRender();
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        this.isLoadingModel = false;
        console.warn('[CompanionController] Failed to load PMX:', err);
        this.onRequestRender();
      });
  }

  /** Triggers an affectionate look-back & smile when head-patted; returns a Vietnamese line. */
  triggerHeadPat(nowSec: number): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    this.patUntilSec = Math.max(this.patUntilSec, nowSec + 3.6);
    const line = spec.patLines[this.patLineIndex % spec.patLines.length];
    this.patLineIndex += 1;
    this.onRequestRender();
    return line;
  }

  private setBoneEuler(
    bones: Map<string, Bone>,
    name: string,
    rx: number,
    ry: number,
    rz: number,
  ) {
    const b = bones.get(name);
    if (!b) return;
    b.rotation.set(rx, ry, rz, 'YXZ');
  }

  /** Puts the character into a cozy seated-in-lap posture (legs bent forward, arms resting in lap). */
  private applyBaseSeatedPose(char: LoadedPmxCharacter) {
    const b = char.bonesByName;
    // Thighs raised forward into lap & knees bent comfortably
    this.setBoneEuler(b, '左足', -1.28, 0.10, -0.04);
    this.setBoneEuler(b, '右足', -1.28, -0.10, 0.04);
    this.setBoneEuler(b, '左ひざ', 1.42, 0, 0);
    this.setBoneEuler(b, '右ひざ', 1.42, 0, 0);
    this.setBoneEuler(b, '左足首', 0.15, 0, 0);
    this.setBoneEuler(b, '右足首', 0.15, 0, 0);

    // Relax shoulders & lower arms from 38° A-pose down onto thighs/lap
    this.setBoneEuler(b, '左肩', 0, 0, -0.12);
    this.setBoneEuler(b, '右肩', 0, 0, 0.12);
    this.setBoneEuler(b, '左腕', -0.24, 0.18, -0.46);
    this.setBoneEuler(b, '右腕', -0.24, -0.18, 0.46);
    this.setBoneEuler(b, '左ひじ', -0.52, 0.22, 0.12);
    this.setBoneEuler(b, '右ひじ', -0.52, -0.22, -0.12);
  }

  update(input: CompanionUpdateInput) {
    const {
      nowSec,
      dt,
      tvOn,
      isPlaying,
      currentTrack,
      moodAccentHex,
      cameraPos,
      holdingOrInsertingTape,
      headHovered,
    } = input;

    // 1. Dynamic CRT TV Phosphor Bounce Light onto Hair & Shoulders
    if (!tvOn) {
      this.crtBounceLight.intensity = 0.08;
      this.hemiLight.intensity = 0.55;
      this.keyLight.intensity = 0.35;
    } else {
      this.hemiLight.intensity = 1.15;
      this.keyLight.intensity = 0.92;
      this.crtBounceLight.color.set(moodAccentHex || '#6ec4f0');
      const pulse = isPlaying ? 1 + Math.sin(nowSec * 4.4) * 0.14 : 0.85;
      this.crtBounceLight.intensity = 1.45 * pulse;
    }

    const char = this.character;
    if (!char || this.activeId === 'none') {
      this.headHitMesh.visible = false;
      return;
    }
    this.headHitMesh.visible = true;

    const seatCfg = SEAT_CONFIG[this.activeSeat] ?? SEAT_CONFIG.center;
    const sign = seatCfg.turnSign; // +1 for center/left, -1 for right

    // Smoothly blend interaction states
    const isPatActive = nowSec < this.patUntilSec;
    const patRate = isPatActive ? 5.2 : 2.6;
    this.patBlend += ((isPatActive ? 1 : 0) - this.patBlend) * (1 - Math.exp(-dt * patRate));
    this.hoverBlend += ((headHovered ? 1 : 0) - this.hoverBlend) * (1 - Math.exp(-dt * 8));
    this.duckBlend +=
      ((holdingOrInsertingTape ? 1 : 0) - this.duckBlend) * (1 - Math.exp(-dt * 7));

    // Smooth S-curve for head-turn & smile
    const patSmooth =
      this.patBlend * this.patBlend * (3 - 2 * this.patBlend);

    // 2. Compute Foreground Lap Anchor (auto-calibrated to each character's crownY!)
    const duckExtraPy = this.duckBlend * 52;
    const anchorAtCrown = P(seatCfg.px, seatCfg.crownPy + duckExtraPy, seatCfg.depth);
    const crownWorldOffset = char.metrics.crownY * MODEL_WORLD_SCALE;

    // Follow 42% of camera drift so she feels seated in YOUR lap while preserving crisp 58% 3D parallax!
    this.targetSeatWorld.set(
      anchorAtCrown.x + cameraPos.x * 0.42,
      anchorAtCrown.y - crownWorldOffset + cameraPos.y * 0.36,
      anchorAtCrown.z,
    );

    if (!this.hasInitialPos) {
      this.smoothedRootPos.copy(this.targetSeatWorld);
      this.hasInitialPos = true;
    } else {
      this.smoothedRootPos.lerp(this.targetSeatWorld, 1 - Math.exp(-dt * 10));
    }

    // 3. Music-Reactive Beat Sway & Calm Breathing
    const tempo = currentTrack?.features.tempo ?? 0.45;
    const energy = currentTrack?.features.energy ?? 0.4;
    const beatHz = isPlaying ? 0.82 + tempo * 0.95 : 0.24;
    this.beatPhase += dt * beatHz * Math.PI * 2;

    const musicAmp = isPlaying ? 0.45 + energy * 0.55 : 0.12;
    const dampDuringPat = 1 - patSmooth * 0.65;

    const breathSin = Math.sin(nowSec * 1.65);
    const swayRoll = Math.sin(this.beatPhase * 0.5) * 0.058 * musicAmp * dampDuringPat;
    const beatNod = Math.abs(Math.sin(this.beatPhase)) * 0.038 * musicAmp * dampDuringPat;
    const patNuzzleRoll =
      patSmooth * Math.sin(nowSec * 5.2) * 0.048 + this.hoverBlend * 0.03 * sign;

    // Root transform: facing the CRT TV (-Z) with subtle cozy inward angle
    this.rootGroup.position.copy(this.smoothedRootPos);
    this.rootGroup.position.y += breathSin * 0.055;
    const baseRootYaw = sign * (Math.PI - seatCfg.baseInwardYaw);
    this.rootGroup.rotation.set(0, baseRootYaw, 0);

    // 4. Anatomically-Distributed Spine + Neck + Head Turn
    // Watching TV: gently reclined back into viewer's chest, head turned slightly toward TV center.
    // Head-Patted: twists smoothly over inner shoulder (~24° per joint) & tilts chin UP toward viewer!
    const bones = char.bonesByName;
    const vcrWatchYaw = this.duckBlend * -0.18 * sign;

    const hipTurn = -0.34 * sign * patSmooth;
    const spine1Turn = -0.40 * sign * patSmooth;
    const spine2Turn = -0.44 * sign * patSmooth;
    const neckTurn =
      0.14 * sign * (1 - patSmooth) - 0.44 * sign * patSmooth + vcrWatchYaw * 0.5;
    const headTurn =
      0.14 * sign * (1 - patSmooth) - 0.48 * sign * patSmooth + vcrWatchYaw * 0.5;

    // Pitch: negative rx = lean back / tilt chin UP toward camera (0,0,0)
    const spine1Pitch = -0.07 * (1 - patSmooth) + 0.02 * patSmooth + breathSin * 0.012;
    const spine2Pitch = -0.06 * (1 - patSmooth) - 0.04 * patSmooth + breathSin * 0.016;
    const neckPitch = -0.04 * (1 - patSmooth) - 0.14 * patSmooth + beatNod * 0.4;
    const headPitch =
      -0.03 * (1 - patSmooth) -
      0.22 * patSmooth -
      this.hoverBlend * 0.05 +
      beatNod * 0.6;

    const totalRoll = swayRoll + patNuzzleRoll;

    this.setBoneEuler(bones, 'センター', 0, hipTurn, swayRoll * 0.2);
    this.setBoneEuler(bones, '下半身', 0.08, 0, 0);
    this.setBoneEuler(bones, '上半身', spine1Pitch, spine1Turn, swayRoll * 0.35);
    this.setBoneEuler(bones, '上半身2', spine2Pitch, spine2Turn, totalRoll * 0.45);
    this.setBoneEuler(bones, '首', neckPitch, neckTurn, totalRoll * 0.55);
    this.setBoneEuler(bones, '頭', headPitch, headTurn, totalRoll);

    // Subtle shoulder breathing + relaxed arm sway
    this.setBoneEuler(bones, '左肩', 0, 0, -0.12 + breathSin * 0.018);
    this.setBoneEuler(bones, '右肩', 0, 0, 0.12 - breathSin * 0.018);

    // Eye gaze: glance up at viewer when turning back
    const eyeYaw = -0.10 * sign * patSmooth;
    const eyePitch = -0.09 * patSmooth;
    this.setBoneEuler(bones, '左目', eyePitch, eyeYaw, 0);
    this.setBoneEuler(bones, '右目', eyePitch, eyeYaw, 0);

    // 5. Silky Secondary Motion on Dynamic Hair / Twin-tails / Ribbons / Ahoge
    for (let i = 0; i < char.hairBones.length; i++) {
      const hb = char.hairBones[i];
      const lag = hb.chainDepth * 0.38;
      const amp = 0.022 + hb.chainDepth * 0.012;
      const waveZ =
        Math.sin(this.beatPhase * 0.5 - lag + hb.phase * 0.25) * amp * (0.4 + musicAmp) +
        patNuzzleRoll * 0.35;
      const waveX =
        Math.cos(nowSec * 2.1 - lag + hb.phase) * (amp * 0.55) +
        patSmooth * 0.035 * hb.chainDepth;

      this.tmpEuler.set(waveX, 0, waveZ);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      hb.bone.quaternion.copy(hb.restQuat).multiply(this.tmpQuat);
    }

    // 6. Facial Expressions (Periodic Blink + Happy Closed-Eye Smile on Head-Pat!)
    const influences = char.mesh.morphTargetInfluences;
    if (influences) {
      if (nowSec >= this.nextBlinkAt) {
        this.blinkStartAt = nowSec;
        this.nextBlinkAt = nowSec + 3.0 + Math.random() * 3.4;
      }
      const blinkElapsed = nowSec - this.blinkStartAt;
      let blinkWeight = 0;
      if (blinkElapsed >= 0 && blinkElapsed < 0.17) {
        blinkWeight = Math.sin((blinkElapsed / 0.17) * Math.PI);
      }

      const happyEyeW = MathUtils.clamp(patSmooth * 1.05, 0, 1);
      // Suppress normal blink while happy-eye smile is active so eyelids don't double-deform!
      const finalBlinkW = blinkWeight * (1 - happyEyeW);
      const gentleW = !isPatActive && isPlaying ? 0.18 : 0;
      const mouthSmileW = MathUtils.clamp(patSmooth * 0.45 + (isPlaying ? 0.12 : 0), 0, 0.55);

      for (const idx of char.morphs.blink) influences[idx] = finalBlinkW;
      for (const idx of char.morphs.happyEye) influences[idx] = happyEyeW;
      for (const idx of char.morphs.gentleEye) influences[idx] = gentleW;
      for (const idx of char.morphs.smileMouth) influences[idx] = mouthSmileW;

      // Fallback if a model only has blink and no dedicated happyEye morph
      if (char.morphs.happyEye.length === 0 && char.morphs.blink.length > 0 && happyEyeW > 0.2) {
        influences[char.morphs.blink[0]] = Math.max(finalBlinkW, happyEyeW * 0.85);
      }
    }

    // 7. Sync Invisible O(1) Head-Pat Hit Sphere to World Position of `頭` (Head) Bone
    this.rootGroup.updateMatrixWorld(true);
    const headBone = bones.get('頭') ?? bones.get('首');
    if (headBone) {
      headBone.getWorldPosition(this.tmpVec);
      // Offset slightly toward crown center
      this.tmpVec.y += 1.15 * MODEL_WORLD_SCALE;
      this.headHitMesh.position.copy(this.tmpVec);
    } else {
      this.headHitMesh.position.set(
        this.smoothedRootPos.x,
        this.smoothedRootPos.y + char.metrics.headY * MODEL_WORLD_SCALE,
        this.smoothedRootPos.z,
      );
    }
  }

  dispose() {
    this.abortCtrl?.abort();
    if (this.character) {
      this.rootGroup.remove(this.character.mesh);
      this.character.dispose();
      this.character = null;
    }
    this.headHitMesh.geometry.dispose();
    (this.headHitMesh.material as MeshBasicMaterial).dispose();
  }
}
