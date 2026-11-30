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
import { furinaVoiceDirector } from '../player/furinaVoiceDirector';
import type { CompanionId, CompanionPosture, CompanionSeat, Track } from '../types/music';
import { CompanionHandAnimator, type HandGestureId } from './companionGestures';
import { P } from './frame';
import { loadPmxCharacter, type LoadedPmxCharacter } from './pmxLoader';

const SEAT_CONFIG: Record<
  CompanionSeat,
  { px: number; bottomLiftPy: number; depth: number; baseInwardYaw: number }
> = {
  // Balanced default height: lifts head/hat/curls/collar cleanly into view on wide 1920x920 screens
  // while keeping the CRT TV screen above unobstructed! (Fine-tunable anytime via POV Settings).
  center: { px: 880, bottomLiftPy: 158, depth: 26.5, baseInwardYaw: 0.25 },
  left: { px: 495, bottomLiftPy: 205, depth: 26.8, baseInwardYaw: 0.36 },
  right: { px: 1505, bottomLiftPy: 200, depth: 26.8, baseInwardYaw: 0.34 },
};

/** Life-size human POV scale right in front of the viewer's chest/lap (~26.5cm away). */
const MODEL_WORLD_SCALE = 1.42;

export type ReactionKind =
  | 'none'
  | 'smile_turn'
  | 'curious_peek'
  | 'cozy_snuggle'
  | 'cheek_caress'
  | 'wink_tehe'
  | 'cute_pout'
  | 'ahoge_boing'
  | 'music_bop';

export type HitZone = 'head' | 'shoulder' | 'ahoge';

export interface CompanionUpdateInput {
  nowSec: number;
  dt: number;
  tvOn: boolean;
  tvBooted: boolean;
  isPlaying: boolean;
  currentTrack: Track | null;
  moodAccentHex: string;
  cameraPos: Vector3;
  visibleBottomPy: number;
  holdingOrInsertingTape: boolean;
  hoveredZone: HitZone | null;
  offsetX: number;
  offsetY: number;
  userScale: number;
  brightness: number;
  hatOff: boolean;
}

const CURIOUS_TAP_LINES: Record<string, string> = {
  furina: 'Furina: "Ơi~ chàng gọi thiếp sao? Muốn chọn cuộn băng mới hay muốn ôm thiếp chặt hơn nè~?"',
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

const FURINA_WINK_LINES = [
  'Furina: "Ting~★ Hì hì, hàng ghế VIP độc quyền của thiếp lúc nào cũng chỉ là ở ngay trong lòng chàng thôi đó!"',
  'Furina: "Sao nào~ nhìn thiếp ở cự ly gần thế này chàng thấy tim đập thình thịch chưa?"',
  'Furina: "Hì hì~ tối nay quý cô Furina chỉ biểu diễn độc quyền cho một mình chàng thôi!"',
];

export class CompanionController {
  readonly rootGroup = new Group();
  readonly headHitMesh: Mesh;
  readonly shoulderHitMesh: Mesh;
  readonly ahogeHitMesh: Mesh;
  readonly hitMeshes: Mesh[];

  private activeId: CompanionId = 'none';
  private activeSeat: CompanionSeat = 'center';
  private activePosture: CompanionPosture = 'tv';
  private character: LoadedPmxCharacter | null = null;
  private abortCtrl: AbortController | null = null;
  private isLoadingModel = false;

  // Smart multi-gesture interaction & emotion state
  private reactionKind: ReactionKind = 'none';
  private reactionUntilSec = -10;
  private talkUntilSec = -10;
  private ahogeBoingUntilSec = -10;

  private turnBlend = 0; // 0 = facing TV, 1 = turned facing viewer
  private snuggleBlend = 0; // 0 = normal seated, 1 = nestled deeper into chest
  private caressBlend = 0; // 0 = arms in lap, 1 = hand raised tenderly near cheek
  private sleepBlend = 0;
  private bopBlend = 0;

  // Active press-and-drag stroking state
  private isRubbingHead = false;
  private rubOffsetNorm = 0;
  private rubStrokeTravel = 0;

  // Subtle passive hover awareness (never auto-spins!)
  private hoverDwellSec = 0;
  private hoverPerkBlend = 0;
  private duckBlend = 0;
  private beatPhase = 0;

  private patLineIndex = 0;
  private caressLineIndex = 0;
  private ahogeLineIndex = 0;
  private poutLineIndex = 0;
  private winkLineIndex = 0;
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
  private handAnimator = new CompanionHandAnimator();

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

    this.ahogeHitMesh = new Mesh(new SphereGeometry(1.75, 10, 8), hitMat);
    this.ahogeHitMesh.visible = false;
    this.ahogeHitMesh.userData = { kind: 'companion', zone: 'ahoge' };

    this.headHitMesh = new Mesh(new SphereGeometry(3.5, 14, 12), hitMat);
    this.headHitMesh.visible = false;
    this.headHitMesh.userData = { kind: 'companion', zone: 'head' };

    this.shoulderHitMesh = new Mesh(new SphereGeometry(4.3, 12, 10), hitMat);
    this.shoulderHitMesh.visible = false;
    this.shoulderHitMesh.userData = { kind: 'companion', zone: 'shoulder' };

    scene.add(this.ahogeHitMesh);
    scene.add(this.headHitMesh);
    scene.add(this.shoulderHitMesh);
    // Order ahoge first so touching Furina's top curl hits 'ahoge' cleanly!
    this.hitMeshes = [this.ahogeHitMesh, this.headHitMesh, this.shoulderHitMesh];
  }

  get currentSpec(): CompanionSpec | null {
    if (this.activeId === 'none') return null;
    return COMPANION_MAP[this.activeId] ?? null;
  }

  get hasVisibleCompanion(): boolean {
    return this.activeId !== 'none' && this.character !== null;
  }

  get hasHatToggle(): boolean {
    return Boolean(this.character?.hatBone);
  }

  get loading(): boolean {
    return this.isLoadingModel;
  }

  get isAnimatingReaction(): boolean {
    const now = performance.now() / 1000;
    return (
      this.isRubbingHead ||
      (this.activeId === 'furina' && furinaVoiceDirector.isSpeaking) ||
      now < this.reactionUntilSec + 0.8 ||
      now < this.talkUntilSec + 0.3 ||
      now < this.ahogeBoingUntilSec + 0.3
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
    if (!(this.activeId === 'furina' && furinaVoiceDirector.enabled)) {
      this.talkUntilSec = performance.now() / 1000 + 2.2;
    }
    this.onRequestRender();
  }

  setCompanion(id: CompanionId, seat?: CompanionSeat, posture?: CompanionPosture) {
    if (seat) this.activeSeat = seat;
    if (posture) this.activePosture = posture;
    if (this.activeId === id) return;

    if (id !== 'furina') {
      furinaVoiceDirector.stop();
    }
    this.activeId = id;
    this.abortCtrl?.abort();
    this.abortCtrl = null;

    if (this.character) {
      this.rootGroup.remove(this.character.group);
      this.character.dispose();
      this.character = null;
    }
    this.ahogeHitMesh.visible = false;
    this.headHitMesh.visible = false;
    this.shoulderHitMesh.visible = false;
    this.reactionKind = 'none';
    this.reactionUntilSec = -10;
    this.talkUntilSec = -10;
    this.ahogeBoingUntilSec = -10;
    this.turnBlend = this.activePosture === 'chat' ? 1 : 0;
    this.snuggleBlend = 0;
    this.caressBlend = 0;
    this.isRubbingHead = false;
    this.handAnimator.reset();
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
        this.ahogeHitMesh.visible = loaded.ahogeBones.length > 0;
        this.onRequestRender();
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        this.isLoadingModel = false;
        console.warn('[CompanionController] Failed to load PMX:', err);
        this.onRequestRender();
      });
  }

  /** Press-and-hold head / cheek stroking start. */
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

  updateHeadRub(deltaX: number) {
    if (!this.isRubbingHead) return;
    this.rubStrokeTravel += Math.abs(deltaX);
    this.rubOffsetNorm = MathUtils.clamp(this.rubOffsetNorm + deltaX * 0.018, -1, 1);
    this.onRequestRender();
  }

  endHeadRub(nowSec: number): string | null {
    if (!this.isRubbingHead) return null;
    const wasPouting = nowSec < this.reactionUntilSec && this.reactionKind === 'cute_pout';
    this.isRubbingHead = false;
    this.rubOffsetNorm = 0;
    if (this.rubStrokeTravel >= 28) {
      if (wasPouting && this.activeId === 'furina') {
        this.reactionKind = 'smile_turn';
        this.reactionUntilSec = nowSec + 3.8;
        this.ahogeBoingUntilSec = nowSec + 2.4;
        this.onRequestRender();
        if (furinaVoiceDirector.enabled) {
          furinaVoiceDirector.triggerTouch('forgive');
          return null;
        }
        this.talkUntilSec = nowSec + 2.6;
        return 'Furina: "Hì hì~ thiếp dỗi xíu cho chàng dỗ thôi, thương chàng nhất trên đời mà~♥"';
      }
      if (this.activePosture === 'chat' && this.currentSpec?.caressLines?.length) {
        return this.triggerCheekCaress(nowSec);
      }
      return this.triggerHeadPat(nowSec);
    }
    this.onRequestRender();
    return null;
  }

  /** Warm visual turn & smile accompanying autonomous voice events (session greeting / welcome back). */
  triggerAutonomousVoiceGesture(nowSec: number) {
    if (!this.character || this.activePosture === 'sleep') return;
    this.reactionKind = 'smile_turn';
    this.reactionUntilSec = nowSec + 4.0;
    if (this.character.ahogeBones.length > 0) {
      this.ahogeBoingUntilSec = nowSec + 2.4;
    }
    this.onRequestRender();
  }

  /** Explicit warm head-pat reaction. */
  triggerHeadPat(nowSec: number, explicitButton = false): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') this.activePosture = 'tv';
    this.reactionKind = 'smile_turn';
    this.reactionUntilSec = nowSec + 3.8;
    if (this.character.ahogeBones.length > 0) {
      this.ahogeBoingUntilSec = nowSec + 2.2;
    }
    this.onRequestRender();
    if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
      furinaVoiceDirector.triggerTouch('pat', { explicitButton });
      return null;
    }
    this.talkUntilSec = nowSec + 2.6;
    const line = spec.patLines[this.patLineIndex % spec.patLines.length];
    this.patLineIndex += 1;
    return line;
  }

  /** Tender cheek-caress & hand-hold reaction (especially rich for Wifey Furina!). */
  triggerCheekCaress(nowSec: number, explicitButton = false): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') this.activePosture = 'chat';
    this.reactionKind = 'cheek_caress';
    this.reactionUntilSec = nowSec + 4.2;
    if (this.character.ahogeBones.length > 0) {
      this.ahogeBoingUntilSec = nowSec + 2.6;
    }
    this.onRequestRender();
    if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
      furinaVoiceDirector.triggerTouch('caress', { explicitButton });
      return null;
    }
    this.talkUntilSec = nowSec + 2.8;
    const pool = spec.caressLines?.length ? spec.caressLines : spec.patLines;
    const line = pool[this.caressLineIndex % pool.length];
    this.caressLineIndex += 1;
    return line;
  }

  /** Flicking / poking Furina's iconic ahoge curl (`DM_0_1..DM_6_1`)! */
  triggerAhogeBoing(nowSec: number, explicitButton = false): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') this.activePosture = 'tv';
    this.reactionKind = 'ahoge_boing';
    this.reactionUntilSec = nowSec + 3.5;
    this.ahogeBoingUntilSec = nowSec + 3.2;
    this.onRequestRender();
    if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
      furinaVoiceDirector.triggerTouch('ahoge', { explicitButton });
      return null;
    }
    this.talkUntilSec = nowSec + 2.6;
    const pool = spec.ahogeLines?.length ? spec.ahogeLines : spec.patLines;
    const line = pool[this.ahogeLineIndex % pool.length];
    this.ahogeLineIndex += 1;
    return line;
  }

  /** Playful wink + V-sign peace gesture (`ウィンク` + `てへぺろ` + ✌️)! */
  triggerWinkPeace(nowSec: number, explicitButton = false): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') this.activePosture = 'chat';
    this.reactionKind = 'wink_tehe';
    this.reactionUntilSec = nowSec + 4.2;
    if (this.character.ahogeBones.length > 0) {
      this.ahogeBoingUntilSec = nowSec + 2.4;
    }
    this.onRequestRender();
    if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
      furinaVoiceDirector.triggerTouch('wink', { explicitButton });
      return null;
    }
    this.talkUntilSec = nowSec + 2.6;
    const line = FURINA_WINK_LINES[this.winkLineIndex % FURINA_WINK_LINES.length];
    this.winkLineIndex += 1;
    return line;
  }

  /** Cute bratty-sweet sulky pout (`じと目` + `口角下げ` + drooping ahoge)! */
  triggerCutePout(nowSec: number, explicitButton = false): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;
    if (this.activePosture === 'sleep') this.activePosture = 'tv';
    this.reactionKind = 'cute_pout';
    this.reactionUntilSec = nowSec + 5.4;
    this.onRequestRender();
    if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
      furinaVoiceDirector.triggerTouch('pout', { explicitButton });
      return null;
    }
    this.talkUntilSec = nowSec + 2.8;
    const pool = spec.poutLines?.length ? spec.poutLines : spec.patLines;
    const line = pool[this.poutLineIndex % pool.length];
    this.poutLineIndex += 1;
    return line;
  }

  /** Smart varied tap reaction when user clicks once on ahoge, head, or shoulder! */
  triggerSmartTap(zone: HitZone, nowSec: number): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character) return null;

    if (zone === 'ahoge') {
      return this.triggerAhogeBoing(nowSec);
    }

    // If she was sulking/pouting and you tap her to make up -> instant happy forgive!
    if (nowSec < this.reactionUntilSec && this.reactionKind === 'cute_pout' && spec.id === 'furina') {
      this.reactionKind = 'smile_turn';
      this.reactionUntilSec = nowSec + 3.8;
      this.ahogeBoingUntilSec = nowSec + 2.4;
      this.onRequestRender();
      if (furinaVoiceDirector.enabled) {
        furinaVoiceDirector.triggerTouch('forgive');
        return null;
      }
      this.talkUntilSec = nowSec + 2.5;
      return 'Furina: "H-Hứ...! Chàng dỗ ngọt nhanh thế thì lần này thiếp tha cho chàng đó~♥"';
    }

    if (this.activePosture === 'sleep') {
      this.activePosture = 'tv';
      this.reactionKind = 'curious_peek';
      this.reactionUntilSec = nowSec + 3.4;
      this.onRequestRender();
      if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
        furinaVoiceDirector.triggerTouch('pat');
        return null;
      }
      this.talkUntilSec = nowSec + 2.4;
      return spec.id === 'furina'
        ? 'Furina: "Ưm... thiếp ngủ quên trong lòng chàng mất... Ôm thiếp thêm chút nữa đi~"'
        : `${spec.shortName}: "Ưm... mình ngủ quên mất, nghe tiếp cùng bạn nè~"`;
    }

    // Furina gets a rich 6-step bespoke cycle (Smile -> Cheek Caress -> Playful Wink -> Curious -> Snuggle -> Cute Pout!)
    if (spec.id === 'furina') {
      const step = this.tapCycle % 6;
      this.tapCycle += 1;
      if (zone === 'shoulder' && step % 2 === 1) {
        this.reactionKind = 'cozy_snuggle';
        this.reactionUntilSec = nowSec + 3.6;
        this.ahogeBoingUntilSec = nowSec + 2.0;
        this.onRequestRender();
        if (furinaVoiceDirector.enabled) {
          furinaVoiceDirector.triggerTouch('pat');
          return null;
        }
        this.talkUntilSec = nowSec + 2.4;
        return 'Furina: "Hì~ tựa sát vào ngực chàng thế này ấm ơi là ấm luôn~♥"';
      }
      switch (step) {
        case 0:
          return this.triggerHeadPat(nowSec);
        case 1:
          return this.triggerCheekCaress(nowSec);
        case 2: {
          this.reactionKind = 'wink_tehe';
          this.reactionUntilSec = nowSec + 3.6;
          this.ahogeBoingUntilSec = nowSec + 2.2;
          this.onRequestRender();
          if (furinaVoiceDirector.enabled) {
            furinaVoiceDirector.triggerTouch('wink');
            return null;
          }
          this.talkUntilSec = nowSec + 2.5;
          const line = FURINA_WINK_LINES[this.winkLineIndex % FURINA_WINK_LINES.length];
          this.winkLineIndex += 1;
          return line;
        }
        case 3:
          this.reactionKind = 'curious_peek';
          this.reactionUntilSec = nowSec + 3.4;
          this.onRequestRender();
          if (furinaVoiceDirector.enabled) {
            furinaVoiceDirector.triggerTouch('pat');
            return null;
          }
          this.talkUntilSec = nowSec + 2.4;
          return CURIOUS_TAP_LINES.furina;
        case 4:
          this.reactionKind = 'cozy_snuggle';
          this.reactionUntilSec = nowSec + 3.6;
          this.onRequestRender();
          if (furinaVoiceDirector.enabled) {
            furinaVoiceDirector.triggerTouch('caress');
            return null;
          }
          this.talkUntilSec = nowSec + 2.4;
          return 'Furina: "Cứ ngồi yên cho thiếp tựa lưng nghe hết bài này nha chàng~"';
        default:
          return this.triggerCutePout(nowSec);
      }
    }

    const step = this.tapCycle % 3;
    this.tapCycle += 1;

    if (zone === 'shoulder' || step === 1) {
      this.reactionKind = 'curious_peek';
      this.reactionUntilSec = nowSec + 3.3;
      this.talkUntilSec = nowSec + 2.3;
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
  triggerRoomMusicEvent(
    event: 'tape_insert' | 'like_track',
    track: Track | null,
    nowSec: number,
  ): string | null {
    const spec = this.currentSpec;
    if (!spec || !this.character || this.activePosture === 'sleep') return null;

    if (event === 'tape_insert') {
      this.reactionKind = 'music_bop';
      this.reactionUntilSec = nowSec + 2.5;
      if (this.character.ahogeBones.length > 0) {
        this.ahogeBoingUntilSec = nowSec + 2.0;
      }
      this.onRequestRender();

      if (spec.id === 'furina' && track) {
        if (track.title.toLowerCase().includes('vaguelette')) {
          this.reactionKind = 'cheek_caress';
          this.reactionUntilSec = nowSec + 4.8;
          if (furinaVoiceDirector.enabled) {
            furinaVoiceDirector.triggerMusicEvent('tape_insert', track);
            return null;
          }
          this.talkUntilSec = nowSec + 3.0;
          return '♥ Furina: "A... La vaguelette kìa! Đêm nay để thiếp khẽ ngân nga dành tặng riêng mình chàng nhé~♪"';
        }
        if (furinaVoiceDirector.enabled) {
          furinaVoiceDirector.triggerMusicEvent('tape_insert', track);
          return null;
        }
        if (track.region.toLowerCase().includes('fontaine')) {
          this.talkUntilSec = nowSec + 2.4;
          return `♥ Furina: "Oa, giai điệu Fontaine thân thương quá! Ngồi nghe cùng chàng lại càng dịu êm~"`;
        }
      }

      const isHomeRegion =
        track &&
        spec.favoriteRegions?.some((r) => track.region.toLowerCase().includes(r.toLowerCase()));
      if (isHomeRegion) {
        this.talkUntilSec = nowSec + 2.2;
        return `♥ ${spec.shortName}: "Oa, giai điệu ${track?.region} quen thuộc quá kìa~♪"`;
      }
      return null;
    }

    if (event === 'like_track') {
      this.reactionKind = 'smile_turn';
      this.reactionUntilSec = nowSec + 2.8;
      this.onRequestRender();
      if (spec.id === 'furina' && furinaVoiceDirector.enabled) {
        furinaVoiceDirector.triggerMusicEvent('like_track', track);
        return null;
      }
      this.talkUntilSec = nowSec + 2.2;
      return spec.id === 'furina'
        ? '♥ Furina: "Ehehe~ bài nào chàng thích thiếp cũng ghi nhớ hết trong lòng rồi đó nha!"'
        : `♥ ${spec.shortName}: "Bản nhạc này hay thật đấy, mình cũng thích lắm!"`;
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
      visibleBottomPy,
      holdingOrInsertingTape,
      hoveredZone,
      offsetX,
      offsetY,
      userScale,
      brightness,
      hatOff,
    } = input;

    const char = this.character;
    if (!char || this.activeId === 'none') {
      this.ahogeHitMesh.visible = false;
      this.headHitMesh.visible = false;
      this.shoulderHitMesh.visible = false;
      return;
    }
    this.headHitMesh.visible = true;
    this.shoulderHitMesh.visible = true;
    this.ahogeHitMesh.visible = char.ahogeBones.length > 0;

    // Apply Hat Toggle cleanly (e.g. taking off Furina's formal top hat while lounging at home!)
    if (char.hatBone) {
      char.hatBone.scale.setScalar(hatOff ? 0.0001 : 1.0);
    }

    const clampedScale = MathUtils.clamp(userScale || 1, 0.6, 1.75);
    const effectiveWorldScale = MODEL_WORLD_SCALE * clampedScale;
    char.group.scale.setScalar(effectiveWorldScale);
    this.headHitMesh.scale.setScalar(clampedScale);
    this.shoulderHitMesh.scale.setScalar(clampedScale);
    this.ahogeHitMesh.scale.setScalar(clampedScale);

    // 1. Update Cozy Dark-Room 2D Anime Cel Palette & Live CRT Phosphor Rim (restored crisp contrast!)
    const lumMul = MathUtils.clamp(brightness || 1, 0.45, 1.65);

    this.tmpColor.set(moodAccentHex || '#5ab8ff');
    const u = char.animeUniforms;
    if (!tvOn) {
      // TV switched off: deep midnight moonlight 2D anime palette (zero CRT rim)
      u.uNightShadow.value.set(0.28 * lumMul, 0.33 * lumMul, 0.44 * lumMul);
      u.uNightLit.value.set(0.40 * lumMul, 0.46 * lumMul, 0.58 * lumMul);
      u.uFaceTint.value.set(0.44 * lumMul, 0.49 * lumMul, 0.60 * lumMul);
      u.uRimStrength.value = 0.0;
      u.uOutlineDim.value = Math.min(0.95, 0.45 * lumMul);
    } else {
      // Dark room lit by CRT TV: moody midnight-indigo cel shadow + crisp CRT-lit 2D plane + phosphor rim!
      u.uNightShadow.value.set(
        (0.40 + this.tmpColor.r * 0.05) * lumMul,
        (0.47 + this.tmpColor.g * 0.05) * lumMul,
        (0.61 + this.tmpColor.b * 0.06) * lumMul,
      );
      u.uNightLit.value.set(
        (0.63 + this.tmpColor.r * 0.12) * lumMul,
        (0.68 + this.tmpColor.g * 0.12) * lumMul,
        (0.78 + this.tmpColor.b * 0.11) * lumMul,
      );
      u.uFaceTint.value.set(
        (0.71 + this.tmpColor.r * 0.08) * lumMul,
        (0.74 + this.tmpColor.g * 0.07) * lumMul,
        (0.82 + this.tmpColor.b * 0.08) * lumMul,
      );
      u.uRimColor.value.set(this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
      const pulse = isPlaying ? 0.36 + Math.sin(nowSec * 4.4) * 0.06 : 0.26;
      u.uRimStrength.value = pulse;
      u.uOutlineDim.value = Math.min(0.95, 0.66 * lumMul);
    }

    const seatCfg = SEAT_CONFIG[this.activeSeat] ?? SEAT_CONFIG.center;
    const finalPx = seatCfg.px + (offsetX || 0);
    const sign: 1 | -1 = finalPx <= 1060 ? 1 : -1;

    // 2. Evaluate Active Reaction & Posture Blends
    const reactionActive = nowSec < this.reactionUntilSec;
    if (!reactionActive && this.reactionKind !== 'none') {
      this.reactionKind = 'none';
    }

    const wantTurn =
      this.activePosture === 'chat' ||
      (reactionActive &&
        (this.reactionKind === 'smile_turn' ||
          this.reactionKind === 'curious_peek' ||
          this.reactionKind === 'cheek_caress' ||
          this.reactionKind === 'wink_tehe' ||
          this.reactionKind === 'cute_pout' ||
          this.reactionKind === 'ahoge_boing'));
    const wantSnuggle =
      this.isRubbingHead ||
      this.activePosture === 'sleep' ||
      !tvOn ||
      (reactionActive &&
        (this.reactionKind === 'cozy_snuggle' || this.reactionKind === 'cheek_caress'));
    const wantCaress =
      (this.isRubbingHead && this.activePosture === 'chat') ||
      (reactionActive && this.reactionKind === 'cheek_caress');
    const wantSleep = this.activePosture === 'sleep' || !tvOn;
    const wantBop = reactionActive && this.reactionKind === 'music_bop';

    this.turnBlend += ((wantTurn ? 1 : 0) - this.turnBlend) * (1 - Math.exp(-dt * (wantTurn ? 6.4 : 3.0)));
    this.snuggleBlend += ((wantSnuggle ? 1 : 0) - this.snuggleBlend) * (1 - Math.exp(-dt * 4.5));
    this.caressBlend += ((wantCaress ? 1 : 0) - this.caressBlend) * (1 - Math.exp(-dt * 6.0));
    this.sleepBlend += ((wantSleep ? 1 : 0) - this.sleepBlend) * (1 - Math.exp(-dt * 3.0));
    this.bopBlend += ((wantBop ? 1 : 0) - this.bopBlend) * (1 - Math.exp(-dt * 6.0));
    this.duckBlend +=
      ((holdingOrInsertingTape ? 1 : 0) - this.duckBlend) * (1 - Math.exp(-dt * 7));

    if (hoveredZone !== null && !this.isRubbingHead) {
      this.hoverDwellSec += dt;
    } else {
      this.hoverDwellSec = 0;
    }
    const subtleHoverTarget = this.hoverDwellSec > 0.26 ? 1 : 0;
    this.hoverPerkBlend += (subtleHoverTarget - this.hoverPerkBlend) * (1 - Math.exp(-dt * 6));

    const turnSmooth = this.turnBlend * this.turnBlend * (3 - 2 * this.turnBlend);

    // 3. Viewport-Bottom-Aware Head Anchor + Live User Offset/Scale Sliders
    const effectiveBottomPy = Math.min(1130, Math.max(920, visibleBottomPy));
    const defaultHeadPy = effectiveBottomPy - seatCfg.bottomLiftPy;
    const duckExtraPy = this.duckBlend * 60;
    const snuggleExtraPy = this.snuggleBlend * 10;
    const finalHeadPy = defaultHeadPy - (offsetY || 0) + duckExtraPy + snuggleExtraPy;

    const anchorAtHead = P(
      finalPx,
      finalHeadPy,
      seatCfg.depth - this.snuggleBlend * 0.9,
    );
    const headWorldOffset = char.metrics.headY * effectiveWorldScale;

    this.targetSeatWorld.set(
      anchorAtHead.x + cameraPos.x * 0.44,
      anchorAtHead.y - headWorldOffset + cameraPos.y * 0.38,
      anchorAtHead.z,
    );

    if (!this.hasInitialPos) {
      this.smoothedRootPos.copy(this.targetSeatWorld);
      this.hasInitialPos = true;
    } else {
      this.smoothedRootPos.lerp(this.targetSeatWorld, 1 - Math.exp(-dt * 11));
    }

    // 4. Organic Breathing, Heartbeat Micro-Motion & Music Sway
    const tempo = currentTrack?.features.tempo ?? 0.45;
    const energy = currentTrack?.features.energy ?? 0.4;
    const beatHz = wantSleep ? 0.16 : isPlaying ? 0.82 + tempo * 0.92 : 0.26;
    this.beatPhase += dt * beatHz * Math.PI * 2;

    const musicAmp = wantSleep ? 0.06 : isPlaying ? 0.42 + energy * 0.52 : 0.12;
    const dampTurn = 1 - turnSmooth * 0.52;

    const breathRate = wantSleep ? 1.05 : 1.72;
    const breathSin = Math.sin(nowSec * breathRate);
    const breathCos = Math.cos(nowSec * breathRate * 0.5);
    const swayRoll = Math.sin(this.beatPhase * 0.5) * 0.052 * musicAmp * dampTurn;
    const beatNod =
      Math.abs(Math.sin(this.beatPhase)) * 0.035 * musicAmp * dampTurn +
      this.bopBlend * Math.abs(Math.sin(nowSec * 9.5)) * 0.085;

    const activeRubRoll = this.isRubbingHead ? this.rubOffsetNorm * 0.14 : 0;
    const caressLeanRoll = this.caressBlend * -0.10 * sign;
    const poutTurnAway =
      reactionActive && this.reactionKind === 'cute_pout' ? 0.28 * sign : 0;
    const snuggleWiggle =
      reactionActive && this.reactionKind === 'cozy_snuggle'
        ? Math.sin(nowSec * 8.5) * 0.045
        : 0;
    const curiousTilt =
      reactionActive &&
      (this.reactionKind === 'curious_peek' || this.reactionKind === 'wink_tehe')
        ? 0.095 * sign
        : 0;
    const sleepHeadRestRoll = this.sleepBlend * 0.13 * sign;
    const subtleHoverRoll = this.hoverPerkBlend * 0.022 * sign;

    this.rootGroup.position.copy(this.smoothedRootPos);
    this.rootGroup.position.y += breathSin * 0.065;
    this.rootGroup.position.x += breathCos * 0.025;

    // Natural lap pivot: when turning to face you (chat / caress / smile / wink),
    // she shifts her hips smoothly in your lap instead of straining only her neck!
    const tvRootYaw = sign * (Math.PI - seatCfg.baseInwardYaw);
    const facingViewerYaw = sign * 0.62;
    const activeRootYaw = MathUtils.lerp(tvRootYaw, facingViewerYaw, turnSmooth);
    this.rootGroup.rotation.set(0, activeRootYaw, 0);

    // 5. Spine + Neck + Head + Tender Hand Caress Pose
    const bones = char.bonesByName;
    const vcrWatchYaw = this.duckBlend * -0.20 * sign;

    // Remaining ~0.62 rad distributed gracefully across torso, neck & head for direct eye contact!
    const spine1Turn = -0.16 * sign * turnSmooth;
    const spine2Turn = -0.18 * sign * turnSmooth;
    const neckTurn =
      0.12 * sign * (1 - turnSmooth) - 0.14 * sign * turnSmooth + vcrWatchYaw * 0.5;
    const headTurn =
      0.12 * sign * (1 - turnSmooth) -
      0.16 * sign * turnSmooth +
      poutTurnAway +
      vcrWatchYaw * 0.5 +
      (this.isRubbingHead ? this.rubOffsetNorm * 0.08 : 0);

    const snuggleRecline = -0.075 * this.snuggleBlend;
    const spine1Pitch = -0.07 * (1 - turnSmooth) + 0.02 * turnSmooth + snuggleRecline * 0.5 + breathSin * 0.014;
    const spine2Pitch = -0.06 * (1 - turnSmooth) - 0.03 * turnSmooth + snuggleRecline * 0.5 + breathSin * 0.018;
    const neckPitch = -0.04 * (1 - turnSmooth) - 0.09 * turnSmooth + snuggleRecline * 0.4 + beatNod * 0.4;
    const headPitch =
      -0.03 * (1 - turnSmooth) -
      0.14 * turnSmooth -
      (this.isRubbingHead ? 0.07 : 0) +
      (reactionActive && this.reactionKind === 'cute_pout' ? 0.08 : 0) -
      this.hoverPerkBlend * 0.025 +
      beatNod * 0.6;

    const totalRoll =
      swayRoll +
      activeRubRoll +
      caressLeanRoll +
      snuggleWiggle +
      curiousTilt +
      sleepHeadRestRoll +
      subtleHoverRoll;

    this.setBoneEuler(bones, 'センター', 0, 0, (swayRoll + snuggleWiggle) * 0.25);
    this.setBoneEuler(bones, '下半身', 0.08, 0, 0);
    this.setBoneEuler(bones, '上半身', spine1Pitch, spine1Turn, (swayRoll + snuggleWiggle) * 0.4);
    this.setBoneEuler(bones, '上半身2', spine2Pitch, spine2Turn, totalRoll * 0.45);
    this.setBoneEuler(bones, '首', neckPitch, neckTurn, totalRoll * 0.55);
    this.setBoneEuler(bones, '頭', headPitch, headTurn, totalRoll);

    // Expressive Two-Hand & Articulated 10-Finger Choreography!
    let targetGesture: HandGestureId = 'idle_tv';
    if (wantSleep) {
      targetGesture = 'sleep_nestle';
    } else if (reactionActive && this.reactionKind === 'cheek_caress') {
      targetGesture = 'cheek_caress';
    } else if (reactionActive && this.reactionKind === 'wink_tehe') {
      targetGesture = 'peace_wink';
    } else if (reactionActive && this.reactionKind === 'ahoge_boing') {
      targetGesture = 'ahoge_guard';
    } else if (reactionActive && this.reactionKind === 'cute_pout') {
      targetGesture = 'pout_cross';
    } else if (
      this.isRubbingHead ||
      (reactionActive &&
        (this.reactionKind === 'smile_turn' || this.reactionKind === 'cozy_snuggle'))
    ) {
      targetGesture = 'happy_clasp';
    } else if (
      this.activePosture === 'chat' ||
      (this.activeId === 'furina' && furinaVoiceDirector.isSpeaking)
    ) {
      targetGesture = 'chat_grace';
    }

    const speakingMouthNow =
      this.activeId === 'furina' && furinaVoiceDirector.enabled && furinaVoiceDirector.isSpeaking
        ? furinaVoiceDirector.sampleMouthOpenness(nowSec, dt)
        : 0;

    this.handAnimator.update(bones, targetGesture, {
      dt,
      nowSec,
      sign,
      breathSin,
      bopBlend: this.bopBlend,
      musicAmp,
      speakingMouth: speakingMouthNow,
    });

    // Lifelike micro-saccade eye gaze tracking viewer
    const microEyeX = Math.sin(nowSec * 0.9) * 0.015;
    const eyeYaw = -0.10 * sign * turnSmooth + microEyeX;
    const eyePitch = -0.09 * turnSmooth;
    this.setBoneEuler(bones, '左目', eyePitch, eyeYaw, 0);
    this.setBoneEuler(bones, '右目', eyePitch, eyeYaw, 0);

    // 6. Secondary Hair Sway + Expressive Furina Ahoge (`DM_0_1..DM_6_1`) Physics!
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

    // Furina's iconic ahoge curl wags happily when petted/boinged, sways to music, & droops when pouting/sleeping!
    const boingRemaining = Math.max(0, this.ahogeBoingUntilSec - nowSec);
    const boingEnv = Math.min(1, boingRemaining / 2.2);
    const isPouting = reactionActive && this.reactionKind === 'cute_pout';
    for (let i = 0; i < char.ahogeBones.length; i++) {
      const ab = char.ahogeBones[i];
      const seg = i + 1;
      const wag =
        boingEnv > 0
          ? Math.sin(nowSec * 22 - seg * 0.55) * 0.16 * boingEnv
          : Math.sin(this.beatPhase - seg * 0.35) * 0.045 * (0.5 + musicAmp);
      const droop = (isPouting ? 0.09 : 0) + this.sleepBlend * 0.08;
      this.tmpEuler.set(droop + Math.cos(nowSec * 3.1 - seg * 0.4) * 0.025, 0, wag);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      ab.bone.quaternion.copy(ab.restQuat).multiply(this.tmpQuat);
    }

    // 7. Rich Expressive Facial Morphs + Real-Time Speaking Lip-Sync & Lyrical Humming!
    const influences = char.mesh.morphTargetInfluences;
    const outInfluences = char.outlineMesh.morphTargetInfluences;
    if (influences) {
      if (nowSec >= this.nextBlinkAt) {
        this.blinkStartAt = nowSec;
        this.nextBlinkAt = nowSec + 2.8 + Math.random() * 3.2;
      }
      const blinkElapsed = nowSec - this.blinkStartAt;
      let naturalBlink = 0;
      if (blinkElapsed >= 0 && blinkElapsed < 0.17) {
        naturalBlink = Math.sin((blinkElapsed / 0.17) * Math.PI);
      }

      const isHappyClosedSmile =
        this.isRubbingHead ||
        (reactionActive &&
          (this.reactionKind === 'smile_turn' ||
            this.reactionKind === 'cozy_snuggle' ||
            this.reactionKind === 'cheek_caress'));
      const isWink = reactionActive && this.reactionKind === 'wink_tehe';
      const isPout = reactionActive && this.reactionKind === 'cute_pout';
      const isAhogeSurprise = reactionActive && this.reactionKind === 'ahoge_boing';
      const isCurious = reactionActive && this.reactionKind === 'curious_peek';

      const happyEyeW = isHappyClosedSmile
        ? MathUtils.clamp(
            this.isRubbingHead ? 0.95 : turnSmooth * 1.05 + this.snuggleBlend * 0.85,
            0,
            1,
          )
        : 0;
      const winkW = isWink ? MathUtils.clamp(turnSmooth * 1.05, 0, 1) : 0;
      const poutEyeW = isPout ? MathUtils.clamp(turnSmooth * 0.85, 0, 0.85) : 0;
      const sleepEyeW = this.sleepBlend;
      const suppressBlink = Math.max(happyEyeW, winkW, poutEyeW * 0.8);
      const finalBlinkW = MathUtils.clamp(
        Math.max(naturalBlink * (1 - suppressBlink), sleepEyeW * (1 - suppressBlink)),
        0,
        1,
      );

      const gentleW =
        !isHappyClosedSmile && !isWink && !isPout && (isPlaying || this.activePosture === 'chat')
          ? 0.24
          : 0;
      const surprisedW =
        isCurious || isAhogeSurprise ? MathUtils.clamp(turnSmooth * 0.35, 0, 0.35) : 0;
      const shyBrowW =
        this.caressBlend > 0.1 || isPout || isAhogeSurprise || this.isRubbingHead
          ? MathUtils.clamp(this.caressBlend + (isPout ? 0.8 : 0) + (isAhogeSurprise ? 0.75 : 0), 0, 1)
          : 0;

      // Real-time WebAudio RMS lip-sync for Furina's Japanese voice + gentle humming during lyrical vocals!
      const furinaRealVoiceSpeaking =
        this.activeId === 'furina' && furinaVoiceDirector.enabled && furinaVoiceDirector.isSpeaking;
      const isTalking = furinaRealVoiceSpeaking || nowSec < this.talkUntilSec;
      const isHummingLyrical =
        !isTalking &&
        !wantSleep &&
        isPlaying &&
        currentTrack?.vocalType === 'lyrical';
      let talkW = 0;
      if (furinaRealVoiceSpeaking) {
        talkW = speakingMouthNow * 0.72;
      } else if (isTalking) {
        talkW =
          Math.max(0, Math.sin(nowSec * 16.5) * 0.55 + Math.sin(nowSec * 9.7) * 0.45) *
          0.34;
      } else if (isHummingLyrical) {
        talkW = Math.max(0, Math.sin(nowSec * 5.2) * 0.5 + 0.3) * 0.14;
      } else if (this.activeId === 'furina') {
        furinaVoiceDirector.sampleMouthOpenness(nowSec, dt);
      }

      const poutMouthW = isPout ? MathUtils.clamp(turnSmooth * 0.85, 0, 0.85) : 0;
      const teheW = isWink ? MathUtils.clamp(turnSmooth * 0.75, 0, 0.75) : 0;
      const mouthSmileW = isPout
        ? 0
        : MathUtils.clamp(
            (isHappyClosedSmile ? 0.48 : 0) +
              (this.activePosture === 'chat' ? 0.32 : 0) +
              (isCurious ? 0.22 : 0) +
              (isPlaying ? 0.10 : 0),
            0,
            0.55,
          ) * (1 - talkW);

      const setWeight = (idx: number, val: number) => {
        influences[idx] = val;
        if (outInfluences) outInfluences[idx] = val;
      };

      for (const idx of char.morphs.blink) setWeight(idx, finalBlinkW);
      for (const idx of char.morphs.happyEye) setWeight(idx, happyEyeW);
      for (const idx of char.morphs.winkEye) setWeight(idx, winkW);
      for (const idx of char.morphs.gentleEye) setWeight(idx, gentleW);
      for (const idx of char.morphs.poutEye) setWeight(idx, poutEyeW);
      for (const idx of char.morphs.surprisedEye) setWeight(idx, surprisedW);
      for (const idx of char.morphs.smileMouth) setWeight(idx, mouthSmileW);
      for (const idx of char.morphs.poutMouth) setWeight(idx, poutMouthW);
      for (const idx of char.morphs.teheMouth) setWeight(idx, teheW);
      for (const idx of char.morphs.talkMouth) setWeight(idx, talkW);
      for (const idx of char.morphs.shyBrow) setWeight(idx, shyBrowW);

      if (char.morphs.happyEye.length === 0 && char.morphs.blink.length > 0 && happyEyeW > 0.2) {
        setWeight(char.morphs.blink[0], Math.max(finalBlinkW, happyEyeW * 0.88));
      }
    }

    // 8. Sync Hit Spheres (`head`, `shoulder`, and `ahoge`!)
    this.rootGroup.updateMatrixWorld(true);
    const headBone = bones.get('頭') ?? bones.get('首');
    if (headBone) {
      headBone.getWorldPosition(this.tmpVec);
      this.tmpVec.y += 1.15 * effectiveWorldScale;
      this.headHitMesh.position.copy(this.tmpVec);
    } else {
      this.headHitMesh.position.set(
        this.smoothedRootPos.x,
        this.smoothedRootPos.y + char.metrics.headY * effectiveWorldScale,
        this.smoothedRootPos.z,
      );
    }

    if (char.ahogeBones.length > 0) {
      const midAhoge = char.ahogeBones[Math.min(3, char.ahogeBones.length - 1)].bone;
      midAhoge.getWorldPosition(this.tmpVec);
      this.ahogeHitMesh.position.copy(this.tmpVec);
    }

    const chestBone = bones.get('上半身2') ?? bones.get('上半身');
    if (chestBone) {
      chestBone.getWorldPosition(this.tmpVec);
      this.shoulderHitMesh.position.copy(this.tmpVec);
    } else {
      this.shoulderHitMesh.position.set(
        this.headHitMesh.position.x,
        this.headHitMesh.position.y - 4.2 * clampedScale,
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
    this.ahogeHitMesh.geometry.dispose();
    this.headHitMesh.geometry.dispose();
    this.shoulderHitMesh.geometry.dispose();
    (this.headHitMesh.material as MeshBasicMaterial).dispose();
  }
}
