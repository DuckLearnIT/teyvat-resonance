import {
  Bone,
  Color,
  Euler,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { COMPANION_MAP, type CompanionSpec } from '../data/companions';
import type { CompanionId, CompanionPosture, CompanionSeat, Track } from '../types/music';
import { P } from './frame';
import { loadPmxCharacter, type LoadedPmxCharacter } from './pmxLoader';

const SEAT_CONFIG: Record<
  CompanionSeat,
  { px: number; crownPy: number; depth: number; turnSign: 1 | -1; baseInwardYaw: number }
> = {
  center: { px: 885, crownPy: 706, depth: 26.5, turnSign: 1, baseInwardYaw: 0.25 },
  left: { px: 500, crownPy: 604, depth: 26.8, turnSign: 1, baseInwardYaw: 0.36 },
  right: { px: 1500, crownPy: 608, depth: 26.8, turnSign: -1, baseInwardYaw: 0.34 },
};

/** Life-size human POV scale right in front of the viewer's chest/lap (~26.5cm away). */
const MODEL_WORLD_SCALE = 1.45;

export type ReactionKind = 'none' | 'smile_turn' | 'curious_peek' | 'cozy_snuggle' | 'music_bop';

export interface CompanionUpdateInput {
  nowSec: number;
  dt: number;
  tvOn: boolean;
  isPlaying: boolean;
  currentTrack: Track | null;
  moodAccentHex: string;
  cameraPos: Vector3;
  holdingOrInsertingTape: boolean;
  hoveredZone: 'head' | 'shoulder' | null;
}

const CURIOUS_TAP_LINES: Record<string, string> = {
  furina: 'Furina: "Hửm? Gọi ta có chuyện gì thế? Muốn chọn cuộn băng khác hả?"',
  columbina: 'Columbina: "Hửm...? Bạn vừa chạm nhẹ vào vai mình phải không~?"',
  hutao: 'Hu Tao: "Ơ kìa~ chọt vai hù bổn đường chủ hả? Bật bài nào sôi động đi!"',
  raiden: 'Ei: "Ngươi cần gì sao? Ta vẫn đang chăm chú lắng nghe bản nhạc này."',
  nahida: 'Nahida: "Hửm? Bạn vừa nghĩ ra giai điệu nào thú vị muốn kể mình nghe sao?"',
  citlali: 'Citlali: "G-Gì đấy? Đừng có chọt vai người ta bất ngờ thế chứ!"',
  navia: 'Navia: "Ơi~ Cộng sự gọi mình hả? Muốn đổi sang kênh Kho Băng cùng chọn không?"',
  yaemiko: 'Yae Miko: "Fufu~ muốn gây sự chú ý với ta sao nhóc con?"',
  arlecchino: 'Arlecchino: "Có chuyện gì? Cứ nói thẳng, ta đang nghe đây."',
  ganyu: 'Ganyu: "Ơ...! M-Mình không có ngủ gật đâu nha, vẫn đang xem TV mà!"',
  firefly: 'Firefly: "Hửm? Bạn gọi mình hả~ Ngồi thế này có làm bạn mỏi chân không?"',
  robin: 'Robin: "Ơi, mình nghe nè~ Bạn thích đoạn điệp khúc vừa rồi phải không?"',
  kafka: 'Kafka: "Hửm? Muốn nói gì với tôi sao, hay chỉ muốn nhìn mặt nhau một chút~?"',
  castorice: 'Castorice: "Vâng...? Mình vẫn đang ở ngay đây lắng nghe cùng bạn mà."',
  march7th: 'March 7th: "Hử? Gì thế gì thế, tới đoạn MV hay nhất chưa?!"',
  acheron: 'Acheron: "Ngươi vừa gọi tôi sao... Ừm, bản nhạc này êm thật đấy."',
  silverwolf: 'Silver Wolf: "Gì đấy? Đang tập trung nghe BGM đoạn cao trào mà~"',
  blackswan: 'Black Swan: "Fufu~ ánh mắt cưng đang muốn nói điều gì kìa?"',
};

export class CompanionController {
  readonly rootGroup = new Group();
  readonly headHitMesh: Mesh;
  readonly shoulderHitMesh: Mesh;
  readonly hitMeshes: Mesh[];

  private activeId: CompanionId = 'none';
  private activeSeat: CompanionSeat = 'center';
  private activePosture: CompanionPosture = 'tv';
  private character: LoadedPmxCharacter | null = null;
  private abortCtrl: AbortController | null = null;
  private isLoadingModel = false;

  // Smart multi-gesture interaction state (NEVER triggers turn on passive hover!)
  private reactionKind: ReactionKind = 'none';
  private reactionUntilSec = -10;
  private turnBlend = 0; // 0 = facing TV, 1 = turned over shoulder facing viewer
  private snuggleBlend = 0; // 0 = normal seated, 1 = snuggled deeper back against chest
  private sleepBlend = 0; // 0 = awake, 1 = eyes closed resting against chest
  private bopBlend = 0; // Happy rhythmic nod when new tape starts or liked

  // Active press-and-drag head-rubbing state
  private isRubbingHead = false;
  private rubOffsetNorm = 0; // -1..1 horizontal hand stroke
  private rubStrokeTravel = 0;

  // Subtle passive hover awareness (only tiny 2° ear/head perk after 250ms, zero head turn!)
  private hoverDwellSec = 0;
  private hoverPerkBlend = 0;
  private duckBlend = 0;
  private beatPhase = 0;
  private patLineIndex = 0;
  private tapCycle = 0;

  // Natural eye-blink state
  private nextBlinkAt = 2.4;
  private blinkStartAt = -10;

  // Scratchpad
  private tmpEuler = new Euler();
  private tmpQuat = new Quaternion();
  private tmpVec = new Vector3();
  private tmpColor = new Color();
  private targetSeatWorld = new Vector3();
  private smoothedRootPos = new Vector3();
  private hasInitialPos = false;

  constructor(
    scene: Scene,
    private onRequestRender: () => void,
  ) {
    this.rootGroup.name = 'pov-lap-companion';
    scene.add(this.rootGroup);

    const hitMat = new MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.headHitMesh = new Mesh(new SphereGeometry(3.6, 14, 12), hitMat);
    this.headHitMesh.visible = false;
    this.headHitMesh.userData = { kind: 'companion', zone: 'head' };

    this.shoulderHitMesh = new Mesh(new SphereGeometry(4.3, 12, 10), hitMat);
    this.shoulderHitMesh.visible = false;
    this.shoulderHitMesh.userData = { kind: 'companion', zone: 'shoulder' };

    scene.add(this.headHitMesh);
    scene.add(this.shoulderHitMesh);
    this.hitMeshes = [this.headHitMesh, this.shoulderHitMesh];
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

  get isAnimatingReaction(): boolean {
    return (
      this.isRubbingHead ||
      performance.now() / 1000 < this.reactionUntilSec + 0.8
    );
  }

  setSeat(seat: CompanionSeat) {
    if (this.activeSeat === seat) return;
    this.activeSeat = seat;
    this.onRequestRender();
  }

  setPosture(posture: CompanionPosture) {
    if (this.activePosture === posture) return;
    this.activePosture = posture;
    this.onRequestRender();
  }

  setCompanion(id: CompanionId, seat?: CompanionSeat, posture?: CompanionPosture) {
    if (seat) this.activeSeat = seat;
    if (posture) this.activePosture = posture;
    if (this.activeId === id) return;

    this.activeId = id;
    this.abortCtrl?.abort();
    this.abortCtrl = null;

    if (this.character) {
      this.rootGroup.remove(this.character.group);
      this.character.dispose();
      this.character = null;
    }
    this.headHitMesh.visible = false;
    this.shoulderHitMesh.visible = false;
    this.reactionKind = 'none';
    this.reactionUntilSec = -10;
    this.turnBlend = this.activePosture === 'chat' ? 1 : 0;
    this.snuggleBlend = 0;
    this.isRubbingHead = false;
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
        loaded.group.scale.setScalar(MODEL_WORLD_SCALE);
        this.applyBaseSeatedPose(loaded);
        this.rootGroup.add(loaded.group);
        this.headHitMesh.visible = true;
        this.shoulderHitMesh.visible = true;
        this.onRequestRender();
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        this.isLoadingModel = false;
        console.warn('[CompanionController] Failed to load PMX:', err);
        this.onRequestRender();
      });
  }

  /** Press-and-hold head stroking start. */
  beginHeadRub() {
    if (!this.character) return;
    this.isRubbingHead = true;
    this.rubStrokeTravel = 0;
    this.rubOffsetNorm = 0;
    if (this.activePosture === 'sleep') {
      this.activePosture = 'tv';
    }
    this.onRequestRender();
  }

  /** Updates live head tilt while user holds mouse button & strokes left/right. */
  updateHeadRub(deltaX: number) {
    if (!this.isRubbingHead) return;
    this.rubStrokeTravel += Math.abs(deltaX);
    this.rubOffsetNorm = MathUtils.clamp(this.rubOffsetNorm + deltaX * 0.018, -1, 1);
    this.onRequestRender();
  }

  /** Ends active head stroke; if user genuinely stroked her head (>35px), she turns & smiles! */
  endHeadRub(nowSec: number): string | null {
    if (!this.isRubbingHead) return null;
    this.isRubbingHead = false;
    this.rubOffsetNorm = 0;
    if (this.rubStrokeTravel >= 32) {
      return this.triggerHeadPat(nowSec);
    }
    this.onRequestRender();
    return null;
  }

  /** Explicit warm head-pat reaction (from hold-rub or CRT button). */
  triggerHeadPat(nowSec: number): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') {
      this.activePosture = 'tv';
    }
    this.reactionKind = 'smile_turn';
    this.reactionUntilSec = nowSec + 3.6;
    const line = spec.patLines[this.patLineIndex % spec.patLines.length];
    this.patLineIndex += 1;
    this.onRequestRender();
    return line;
  }

  /** Smart varied tap reaction when user clicks once on head or shoulder! */
  triggerSmartTap(zone: 'head' | 'shoulder', nowSec: number): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;

    if (this.activePosture === 'sleep') {
      this.activePosture = 'tv';
      this.reactionKind = 'curious_peek';
      this.reactionUntilSec = nowSec + 3.2;
      this.onRequestRender();
      return `${spec.shortName}: "Ưm... mình ngủ quên mất, nghe tiếp cùng bạn nè~"`;
    }

    const step = this.tapCycle % 3;
    this.tapCycle += 1;

    if (zone === 'shoulder' || step === 1) {
      this.reactionKind = 'curious_peek';
      this.reactionUntilSec = nowSec + 3.3;
      this.onRequestRender();
      return CURIOUS_TAP_LINES[spec.id] ?? spec.patLines[0];
    }

    if (step === 2) {
      this.reactionKind = 'cozy_snuggle';
      this.reactionUntilSec = nowSec + 3.4;
      this.onRequestRender();
      return `${spec.shortName} khẽ tựa sát lưng vào lòng bạn hơn để nghe nhạc~`;
    }

    return this.triggerHeadPat(nowSec);
  }

  /** Context-aware room reaction when user inserts a VHS tape or likes a track! */
  triggerRoomMusicEvent(event: 'tape_insert' | 'like_track', track: Track | null, nowSec: number): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character || this.activePosture === 'sleep') return null;

    if (event === 'tape_insert') {
      this.reactionKind = 'music_bop';
      this.reactionUntilSec = nowSec + 2.4;
      this.onRequestRender();
      const isHomeRegion =
        track &&
        spec.favoriteRegions?.some((r) => track.region.toLowerCase().includes(r.toLowerCase()));
      if (isHomeRegion) {
        return `♥ ${spec.shortName}: "Oa, giai điệu ${track?.region} quen thuộc quá kìa~♪"`;
      }
      return null;
    }

    if (event === 'like_track') {
      this.reactionKind = 'smile_turn';
      this.reactionUntilSec = nowSec + 2.6;
      this.onRequestRender();
      return `♥ ${spec.shortName}: "Bản nhạc này hay thật đấy, mình cũng thích lắm!"`;
    }

    return null;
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

  private applyBaseSeatedPose(char: LoadedPmxCharacter) {
    const b = char.bonesByName;
    this.setBoneEuler(b, '左足', -1.28, 0.10, -0.04);
    this.setBoneEuler(b, '右足', -1.28, -0.10, 0.04);
    this.setBoneEuler(b, '左ひざ', 1.42, 0, 0);
    this.setBoneEuler(b, '右ひざ', 1.42, 0, 0);
    this.setBoneEuler(b, '左足首', 0.15, 0, 0);
    this.setBoneEuler(b, '右足首', 0.15, 0, 0);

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
      hoveredZone,
    } = input;

    const char = this.character;
    if (!char || this.activeId === 'none') {
      this.headHitMesh.visible = false;
      this.shoulderHitMesh.visible = false;
      return;
    }
    this.headHitMesh.visible = true;
    this.shoulderHitMesh.visible = true;

    // 1. Update Cozy Dark-Room 2D Anime Cel Palette & Live CRT Phosphor Rim!
    this.tmpColor.set(moodAccentHex || '#5ab8ff');
    const u = char.animeUniforms;
    if (!tvOn) {
      // TV switched off: deep midnight moonlight 2D anime palette (zero CRT rim)
      u.uNightShadow.value.set(0.28, 0.33, 0.44);
      u.uNightLit.value.set(0.40, 0.46, 0.58);
      u.uFaceTint.value.set(0.44, 0.49, 0.60);
      u.uRimStrength.value = 0.0;
      u.uOutlineDim.value = 0.45;
    } else {
      // Dark room lit by CRT TV: moody midnight-indigo cel shadow + CRT-tinted 2D lit plane + crisp phosphor rim!
      u.uNightShadow.value.set(
        0.40 + this.tmpColor.r * 0.05,
        0.47 + this.tmpColor.g * 0.05,
        0.61 + this.tmpColor.b * 0.06,
      );
      u.uNightLit.value.set(
        0.63 + this.tmpColor.r * 0.12,
        0.68 + this.tmpColor.g * 0.12,
        0.78 + this.tmpColor.b * 0.11,
      );
      u.uFaceTint.value.set(
        0.71 + this.tmpColor.r * 0.08,
        0.74 + this.tmpColor.g * 0.07,
        0.82 + this.tmpColor.b * 0.08,
      );
      u.uRimColor.value.set(this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
      const pulse = isPlaying ? 0.36 + Math.sin(nowSec * 4.4) * 0.06 : 0.26;
      u.uRimStrength.value = pulse;
      u.uOutlineDim.value = 0.66;
    }

    const seatCfg = SEAT_CONFIG[this.activeSeat] ?? SEAT_CONFIG.center;
    const sign = seatCfg.turnSign;

    // 2. Evaluate Active Reaction & Posture Blends
    const reactionActive = nowSec < this.reactionUntilSec;
    if (!reactionActive && this.reactionKind !== 'none') {
      this.reactionKind = 'none';
    }

    const wantTurn =
      this.activePosture === 'chat' ||
      (reactionActive &&
        (this.reactionKind === 'smile_turn' || this.reactionKind === 'curious_peek'));
    const wantSnuggle =
      this.isRubbingHead ||
      this.activePosture === 'sleep' ||
      !tvOn ||
      (reactionActive && this.reactionKind === 'cozy_snuggle');
    const wantSleep = this.activePosture === 'sleep' || !tvOn;
    const wantBop = reactionActive && this.reactionKind === 'music_bop';

    this.turnBlend += ((wantTurn ? 1 : 0) - this.turnBlend) * (1 - Math.exp(-dt * (wantTurn ? 4.8 : 2.6)));
    this.snuggleBlend += ((wantSnuggle ? 1 : 0) - this.snuggleBlend) * (1 - Math.exp(-dt * 4.2));
    this.sleepBlend += ((wantSleep ? 1 : 0) - this.sleepBlend) * (1 - Math.exp(-dt * 3.0));
    this.bopBlend += ((wantBop ? 1 : 0) - this.bopBlend) * (1 - Math.exp(-dt * 6.0));
    this.duckBlend +=
      ((holdingOrInsertingTape ? 1 : 0) - this.duckBlend) * (1 - Math.exp(-dt * 7));

    // Passive hover: ONLY after dwelling >250ms, tiny 2° subtle ear/head awareness (NEVER turns head!)
    if (hoveredZone !== null && !this.isRubbingHead) {
      this.hoverDwellSec += dt;
    } else {
      this.hoverDwellSec = 0;
    }
    const subtleHoverTarget = this.hoverDwellSec > 0.26 ? 1 : 0;
    this.hoverPerkBlend += (subtleHoverTarget - this.hoverPerkBlend) * (1 - Math.exp(-dt * 6));

    const turnSmooth = this.turnBlend * this.turnBlend * (3 - 2 * this.turnBlend);

    // 3. Life-Size Foreground Lap Anchor
    const duckExtraPy = this.duckBlend * 68;
    const snuggleExtraPy = this.snuggleBlend * 14;
    const anchorAtCrown = P(
      seatCfg.px,
      seatCfg.crownPy + duckExtraPy + snuggleExtraPy,
      seatCfg.depth - this.snuggleBlend * 0.85,
    );
    const crownWorldOffset = char.metrics.crownY * MODEL_WORLD_SCALE;

    this.targetSeatWorld.set(
      anchorAtCrown.x + cameraPos.x * 0.44,
      anchorAtCrown.y - crownWorldOffset + cameraPos.y * 0.38,
      anchorAtCrown.z,
    );

    if (!this.hasInitialPos) {
      this.smoothedRootPos.copy(this.targetSeatWorld);
      this.hasInitialPos = true;
    } else {
      this.smoothedRootPos.lerp(this.targetSeatWorld, 1 - Math.exp(-dt * 10));
    }

    // 4. Music-Reactive Sway, Breathing & Head-Rub Physics
    const tempo = currentTrack?.features.tempo ?? 0.45;
    const energy = currentTrack?.features.energy ?? 0.4;
    const beatHz = wantSleep ? 0.16 : isPlaying ? 0.82 + tempo * 0.92 : 0.24;
    this.beatPhase += dt * beatHz * Math.PI * 2;

    const musicAmp = wantSleep ? 0.06 : isPlaying ? 0.42 + energy * 0.52 : 0.10;
    const dampTurn = 1 - turnSmooth * 0.55;

    const breathRate = wantSleep ? 1.05 : 1.65;
    const breathSin = Math.sin(nowSec * breathRate);
    const swayRoll = Math.sin(this.beatPhase * 0.5) * 0.052 * musicAmp * dampTurn;
    const beatNod =
      Math.abs(Math.sin(this.beatPhase)) * 0.035 * musicAmp * dampTurn +
      this.bopBlend * Math.abs(Math.sin(nowSec * 9.5)) * 0.085;

    // Live interactive head-stroke tilt following user's held mouse drag!
    const activeRubRoll = this.isRubbingHead ? this.rubOffsetNorm * 0.14 : 0;
    const snuggleWiggle =
      reactionActive && this.reactionKind === 'cozy_snuggle'
        ? Math.sin(nowSec * 8.5) * 0.045
        : 0;
    const curiousTilt =
      reactionActive && this.reactionKind === 'curious_peek' ? 0.095 * sign : 0;
    const sleepHeadRestRoll = this.sleepBlend * 0.13 * sign;
    const subtleHoverRoll = this.hoverPerkBlend * 0.022 * sign;

    this.rootGroup.position.copy(this.smoothedRootPos);
    this.rootGroup.position.y += breathSin * 0.065;
    const baseRootYaw = sign * (Math.PI - seatCfg.baseInwardYaw);
    this.rootGroup.rotation.set(0, baseRootYaw, 0);

    // 5. Spine + Neck + Head Pose Composition
    const bones = char.bonesByName;
    const vcrWatchYaw = this.duckBlend * -0.20 * sign;

    const hipTurn = -0.38 * sign * turnSmooth;
    const spine1Turn = -0.46 * sign * turnSmooth;
    const spine2Turn = -0.50 * sign * turnSmooth;
    const neckTurn =
      0.14 * sign * (1 - turnSmooth) - 0.48 * sign * turnSmooth + vcrWatchYaw * 0.5;
    const headTurn =
      0.14 * sign * (1 - turnSmooth) -
      0.52 * sign * turnSmooth +
      vcrWatchYaw * 0.5 +
      (this.isRubbingHead ? this.rubOffsetNorm * 0.08 : 0);

    const snuggleRecline = -0.075 * this.snuggleBlend;
    const spine1Pitch = -0.07 * (1 - turnSmooth) + 0.02 * turnSmooth + snuggleRecline * 0.5 + breathSin * 0.012;
    const spine2Pitch = -0.06 * (1 - turnSmooth) - 0.04 * turnSmooth + snuggleRecline * 0.5 + breathSin * 0.016;
    const neckPitch = -0.04 * (1 - turnSmooth) - 0.14 * turnSmooth + snuggleRecline * 0.4 + beatNod * 0.4;
    const headPitch =
      -0.03 * (1 - turnSmooth) -
      0.21 * turnSmooth -
      (this.isRubbingHead ? 0.08 : 0) -
      this.hoverPerkBlend * 0.025 +
      beatNod * 0.6;

    const totalRoll =
      swayRoll +
      activeRubRoll +
      snuggleWiggle +
      curiousTilt +
      sleepHeadRestRoll +
      subtleHoverRoll;

    this.setBoneEuler(bones, 'センター', 0, hipTurn, (swayRoll + snuggleWiggle) * 0.25);
    this.setBoneEuler(bones, '下半身', 0.08, 0, 0);
    this.setBoneEuler(bones, '上半身', spine1Pitch, spine1Turn, (swayRoll + snuggleWiggle) * 0.4);
    this.setBoneEuler(bones, '上半身2', spine2Pitch, spine2Turn, totalRoll * 0.45);
    this.setBoneEuler(bones, '首', neckPitch, neckTurn, totalRoll * 0.55);
    this.setBoneEuler(bones, '頭', headPitch, headTurn, totalRoll);

    this.setBoneEuler(bones, '左肩', 0, 0, -0.12 + breathSin * 0.018 + this.bopBlend * 0.03);
    this.setBoneEuler(bones, '右肩', 0, 0, 0.12 - breathSin * 0.018 - this.bopBlend * 0.03);

    const eyeYaw = -0.10 * sign * turnSmooth;
    const eyePitch = -0.09 * turnSmooth;
    this.setBoneEuler(bones, '左目', eyePitch, eyeYaw, 0);
    this.setBoneEuler(bones, '右目', eyePitch, eyeYaw, 0);

    // 6. Secondary Hair / Twin-tails / Hat Ribbon Sway
    for (let i = 0; i < char.hairBones.length; i++) {
      const hb = char.hairBones[i];
      const lag = hb.chainDepth * 0.38;
      const amp = 0.022 + hb.chainDepth * 0.011;
      const waveZ =
        Math.sin(this.beatPhase * 0.5 - lag + hb.phase * 0.25) * amp * (0.4 + musicAmp) +
        (activeRubRoll + snuggleWiggle) * 0.45;
      const waveX =
        Math.cos(nowSec * 2.0 - lag + hb.phase) * (amp * 0.5) +
        turnSmooth * 0.032 * hb.chainDepth;

      this.tmpEuler.set(waveX, 0, waveZ);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      hb.bone.quaternion.copy(hb.restQuat).multiply(this.tmpQuat);
    }

    // 7. Expressive Facial Morphs
    const influences = char.mesh.morphTargetInfluences;
    const outInfluences = char.outlineMesh.morphTargetInfluences;
    if (influences) {
      if (nowSec >= this.nextBlinkAt) {
        this.blinkStartAt = nowSec;
        this.nextBlinkAt = nowSec + 3.0 + Math.random() * 3.4;
      }
      const blinkElapsed = nowSec - this.blinkStartAt;
      let naturalBlink = 0;
      if (blinkElapsed >= 0 && blinkElapsed < 0.17) {
        naturalBlink = Math.sin((blinkElapsed / 0.17) * Math.PI);
      }

      const isHappyClosedSmile =
        this.isRubbingHead ||
        (reactionActive &&
          (this.reactionKind === 'smile_turn' || this.reactionKind === 'cozy_snuggle'));
      const isCuriousOpenGaze =
        reactionActive && this.reactionKind === 'curious_peek';

      const happyEyeW = isHappyClosedSmile
        ? MathUtils.clamp(this.isRubbingHead ? 0.95 : turnSmooth * 1.05 + this.snuggleBlend * 0.85, 0, 1)
        : 0;
      const sleepEyeW = this.sleepBlend;
      const finalBlinkW = MathUtils.clamp(
        Math.max(naturalBlink * (1 - happyEyeW), sleepEyeW * (1 - happyEyeW)),
        0,
        1,
      );
      const gentleW =
        !isHappyClosedSmile && !isCuriousOpenGaze && (isPlaying || this.activePosture === 'chat')
          ? 0.22
          : 0;
      const surprisedW = isCuriousOpenGaze ? MathUtils.clamp(turnSmooth * 0.28, 0, 0.28) : 0;
      const mouthSmileW = MathUtils.clamp(
        (isHappyClosedSmile ? 0.48 : 0) +
          (this.activePosture === 'chat' ? 0.32 : 0) +
          (isCuriousOpenGaze ? 0.22 : 0) +
          (isPlaying ? 0.10 : 0),
        0,
        0.55,
      );

      const setWeight = (idx: number, val: number) => {
        influences[idx] = val;
        if (outInfluences) outInfluences[idx] = val;
      };

      for (const idx of char.morphs.blink) setWeight(idx, finalBlinkW);
      for (const idx of char.morphs.happyEye) setWeight(idx, happyEyeW);
      for (const idx of char.morphs.gentleEye) setWeight(idx, gentleW);
      for (const idx of char.morphs.surprisedEye) setWeight(idx, surprisedW);
      for (const idx of char.morphs.smileMouth) setWeight(idx, mouthSmileW);

      if (char.morphs.happyEye.length === 0 && char.morphs.blink.length > 0 && happyEyeW > 0.2) {
        setWeight(char.morphs.blink[0], Math.max(finalBlinkW, happyEyeW * 0.88));
      }
    }

    // 8. Sync Life-Size Head & Shoulder Raycast Spheres
    this.rootGroup.updateMatrixWorld(true);
    const headBone = bones.get('頭') ?? bones.get('首');
    if (headBone) {
      headBone.getWorldPosition(this.tmpVec);
      this.tmpVec.y += 1.25 * MODEL_WORLD_SCALE;
      this.headHitMesh.position.copy(this.tmpVec);
    } else {
      this.headHitMesh.position.set(
        this.smoothedRootPos.x,
        this.smoothedRootPos.y + char.metrics.headY * MODEL_WORLD_SCALE,
        this.smoothedRootPos.z,
      );
    }

    const chestBone = bones.get('上半身2') ?? bones.get('上半身');
    if (chestBone) {
      chestBone.getWorldPosition(this.tmpVec);
      this.shoulderHitMesh.position.copy(this.tmpVec);
    } else {
      this.shoulderHitMesh.position.set(
        this.headHitMesh.position.x,
        this.headHitMesh.position.y - 4.2,
        this.headHitMesh.position.z,
      );
    }
  }

  dispose() {
    this.abortCtrl?.abort();
    if (this.character) {
      this.rootGroup.remove(this.character.group);
      this.character.dispose();
      this.character = null;
    }
    this.headHitMesh.geometry.dispose();
    this.shoulderHitMesh.geometry.dispose();
    (this.headHitMesh.material as MeshBasicMaterial).dispose();
  }
}
