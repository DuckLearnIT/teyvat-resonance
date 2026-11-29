import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  type Material,
  type Texture,
  Vector3,
} from "three";
import { DEPTH, FOCAL, P, wx, wy } from "./frame";
import { projectedMaterial } from "./projectedMaterial";
import { crtMaterial } from "./crtMaterial";
import { WALL_RECT, paintWall } from "./paint/wall";
import {
  SHELF_RECT,
  TAPES,
  paintIndividualTapeCanvases,
  paintShelves,
} from "./paint/shelves";
import {
  TV_KNOBS,
  TV_RECT,
  paintFaderCapCanvas,
  paintKnobGripCanvas,
  paintTv,
} from "./paint/tv";
import { SCREEN_RECT, paintScreenUI } from "./paint/screenUI";
import {
  VCR_CAP_SPECS,
  VCR_RECT,
  paintVcr,
  paintVcrButtonCapCanvas,
  paintVcrSlotFlapCanvas,
} from "./paint/vcr";
import {
  BOX_RECT,
  FLAT_TAPE_RECT,
  WOOD_RECT,
  paintFlatTapeBoxCanvas,
  paintSpeakerBox,
  paintWoodSpeaker,
} from "./paint/speakers";
import { TABLE_RECT, paintTable } from "./paint/table";
import { fillRR, line } from "./paint/draw";

function quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, material: Material) {
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new Float32BufferAttribute(
      [a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z],
      3,
    ),
  );
  g.setAttribute(
    "uv",
    new Float32BufferAttribute([0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0], 2),
  );
  return new Mesh(g, material);
}

function front(px0: number, py0: number, px1: number, py1: number, d: number, m: Material) {
  return quad(P(px0, py0, d), P(px1, py0, d), P(px1, py1, d), P(px0, py1, d), m);
}

function flat(px0: number, px1: number, py: number, dFront: number, dBack: number, m: Material) {
  const y = wy(py, dFront);
  const x0 = wx(px0, dFront);
  const x1 = wx(px1, dFront);
  return quad(
    new Vector3(x0, y, -dFront),
    new Vector3(x1, y, -dFront),
    new Vector3(x1, y, -dBack),
    new Vector3(x0, y, -dBack),
    m,
  );
}

function side(
  px: number,
  pyTop: number,
  pyBot: number,
  dFront: number,
  dBack: number,
  m: Material,
) {
  const x = wx(px, dFront);
  const yt = wy(pyTop, dFront);
  const yb = wy(pyBot, dFront);
  return quad(
    new Vector3(x, yt, -dFront),
    new Vector3(x, yt, -dBack),
    new Vector3(x, yb, -dBack),
    new Vector3(x, yb, -dFront),
    m,
  );
}

function ledTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.translate(32, 32);
  c.shadowColor = "rgba(50,150,60,0.9)";
  c.shadowBlur = 8;
  c.strokeStyle = "rgb(52,135,54)";
  c.lineCap = "round";
  c.lineWidth = 5.2;
  c.beginPath();
  c.arc(0, 2, 19, -Math.PI / 2 + 0.55, Math.PI * 1.5 - 0.55);
  c.stroke();
  c.beginPath();
  c.moveTo(0, -21);
  c.lineTo(0, -2);
  c.stroke();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Creates a reusable soft rim-border glow texture for rectangular 3D hover highlights. */
function makeRimBorderTexture(w = 128, h = 128, radius = 10): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  c.strokeStyle = "rgba(255, 255, 255, 0.95)";
  c.shadowColor = "rgba(255, 255, 255, 0.9)";
  c.shadowBlur = 10;
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(4, 4, w - 8, h - 8, radius);
  c.stroke();

  const grad = c.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "rgba(255,255,255,0.22)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.05)");
  grad.addColorStop(1, "rgba(255,255,255,0.16)");
  c.fillStyle = grad;
  c.fill();

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Creates a VHS Sleeve side cover texture so pulled-out shelf tapes show realistic 3D sides. */
function makeVhsSleeveSideTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 360;
  const c = canvas.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 160, 0);
  g.addColorStop(0, "#243236");
  g.addColorStop(0.18, "#2e3f44");
  g.addColorStop(0.85, "#192427");
  g.addColorStop(1, "#0e1517");
  c.fillStyle = g;
  c.fillRect(0, 0, 160, 360);

  // Vintage VHS cover frame lines on the sleeve side
  c.strokeStyle = "rgba(180, 205, 212, 0.22)";
  c.lineWidth = 3;
  c.strokeRect(14, 18, 132, 324);
  c.fillStyle = "rgba(214, 164, 74, 0.28)";
  c.fillRect(14, 26, 132, 28);
  c.fillStyle = "rgba(110, 175, 210, 0.16)";
  c.fillRect(22, 70, 116, 160);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Paints a 6-spoke white VHS toothed reel + dark magnetic tape pancake. */
function makeVhsReelTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.translate(128, 128);

  // Dark magnetic oxide tape pack
  const pack = c.createRadialGradient(0, 0, 36, 0, 0, 118);
  pack.addColorStop(0, "#191d20");
  pack.addColorStop(0.55, "#121619");
  pack.addColorStop(0.88, "#1c2226");
  pack.addColorStop(1, "#0b0e10");
  c.fillStyle = pack;
  c.beginPath();
  c.arc(0, 0, 118, 0, Math.PI * 2);
  c.fill();

  // Concentric tape wind sheen rings
  c.strokeStyle = "rgba(140, 165, 175, 0.12)";
  c.lineWidth = 1.5;
  for (const r of [56, 74, 92, 108]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }

  // White ABS VHS hub + 6 radial cutouts
  c.fillStyle = "#d8e0e3";
  c.beginPath();
  c.arc(0, 0, 44, 0, Math.PI * 2);
  c.fill();

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    c.save();
    c.rotate(a);
    c.fillStyle = "#1a2226";
    c.beginPath();
    c.roundRect(-5, 16, 10, 21, 3);
    c.fill();
    c.restore();
  }

  // Center toothed spindle hole
  c.fillStyle = "#101619";
  c.beginPath();
  c.arc(0, 0, 13, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#eef4f6";
  c.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    c.beginPath();
    c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    c.lineTo(Math.cos(a) * 14.5, Math.sin(a) * 14.5);
    c.stroke();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Glossy smoked-acrylic VHS reel window overlay with specular glass streak. */
function makeCassetteWindowGlassTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const c = canvas.getContext("2d")!;

  c.fillStyle = "rgba(10, 18, 22, 0.34)";
  c.beginPath();
  c.roundRect(4, 4, 504, 184, 18);
  c.fill();

  // Diagonal glass reflection streaks
  const sheen = c.createLinearGradient(60, 0, 320, 192);
  sheen.addColorStop(0, "rgba(255,255,255,0)");
  sheen.addColorStop(0.42, "rgba(220,245,255,0.03)");
  sheen.addColorStop(0.48, "rgba(235,250,255,0.26)");
  sheen.addColorStop(0.54, "rgba(220,245,255,0.06)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = sheen;
  c.beginPath();
  c.roundRect(4, 4, 504, 184, 18);
  c.fill();

  // Center calibration scale ticks printed on VHS window
  c.fillStyle = "rgba(220, 235, 240, 0.65)";
  for (let i = -3; i <= 3; i++) {
    const x = 256 + i * 16;
    const h = i === 0 ? 18 : 10;
    c.fillRect(x - 1, 96 - h / 2, 2, h);
  }

  c.strokeStyle = "rgba(180, 210, 220, 0.32)";
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(4, 4, 504, 184, 18);
  c.stroke();

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Soft dark blob texture for contact drop shadow under the held/inserting VHS cassette. */
function makeSoftShadowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, "rgba(0, 0, 0, 0.68)");
  g.addColorStop(0.55, "rgba(0, 0, 0, 0.32)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

export type VcrActionId =
  | "power"
  | "slot"
  | "prev"
  | "next"
  | "shuffle"
  | "eject"
  | "play"
  | "like"
  | "dislike"
  | "radio"
  | "mode";

export interface TapeSlotHandle {
  index: number;
  row: 0 | 1 | 2 | 3; // 0=top, 1=mid, 2=low, 3=speaker
  mesh: Mesh;
  rimMat: MeshBasicMaterial;
  homePos: Vector3;
  boxHalfDepth: number;
  refCenter: { x: number; y: number; d: number };
  isFlatSpeakerTape?: boolean;
}

export interface VcrButtonHandle {
  action: VcrActionId;
  capMesh: Mesh;
  rimMat: MeshBasicMaterial;
  homePos: Vector3;
  refCenter: { x: number; y: number; d: number };
}

export interface CassetteLabelMeta {
  title: string;
  subtitle: string;
  accent: string;
  vocalLabel?: string;
  brandHeader?: string;
  coverUrl?: string;
}

export interface Room {
  group: Group;
  crt: ReturnType<typeof crtMaterial>;
  crtCanvas: HTMLCanvasElement;
  crtCtx: CanvasRenderingContext2D;
  crtTexture: CanvasTexture;
  screenMesh: Mesh;
  led: MeshBasicMaterial;
  tapeHandles: TapeSlotHandle[];
  knobGroups: Group[];
  knobRingMats: MeshBasicMaterial[];
  faderCapMesh: Mesh;
  faderRimMat: MeshBasicMaterial;
  faderHitMesh: Mesh;
  vcrButtonHandles: VcrButtonHandle[];
  vcrSlotRimMat: MeshBasicMaterial;
  vcrFlapGroup: Group;
  vcrHitMeshes: Mesh[];
  vcrStatusCanvas: HTMLCanvasElement;
  vcrStatusCtx: CanvasRenderingContext2D;
  vcrStatusTex: CanvasTexture;
  flyingCassette: Group;
  cassetteReels: Mesh[];
  cassetteShadowMesh: Mesh;
  cassetteShadowMat: MeshBasicMaterial;
  updateFlyingCassetteLabel: (meta: CassetteLabelMeta) => void;
  interactiveMeshes: Mesh[];
  dispose: () => void;
}

export const VCR_STATUS_RECT = { x0: 870, y0: 888, x1: 1810, y1: 962 };

export function buildRoom(posters: { family: Texture; right: Texture }): Room {
  const group = new Group();
  const disposables: { dispose: () => void }[] = [];
  const interactiveMeshes: Mesh[] = [];

  const layer = (
    paint: () => { toTexture: () => Texture },
    rect: { x0: number; y0: number; x1: number; y1: number },
  ) => {
    const tex = paint().toTexture();
    const mat = projectedMaterial(tex, rect);
    mat.side = DoubleSide;
    disposables.push(tex, mat);
    return mat;
  };
  const add = (...meshes: Mesh[]) => {
    for (const m of meshes) {
      disposables.push(m.geometry);
      group.add(m);
    }
  };

  const wall = layer(paintWall, WALL_RECT);
  const shelf = layer(() => paintShelves(false), SHELF_RECT);
  const tv = layer(() => paintTv(true), TV_RECT);
  const vcr = layer(paintVcr, VCR_RECT);
  const box = layer(() => paintSpeakerBox(true), BOX_RECT);
  const wood = layer(paintWoodSpeaker, WOOD_RECT);
  const table = layer(paintTable, TABLE_RECT);

  const famRect = { x0: 596, y0: 0, x1: 1400, y1: 90 };
  const rightRect = { x0: 1604, y0: 0, x1: 2000, y1: 466 };
  const posterFamily = projectedMaterial(posters.family, famRect);
  const posterRight = projectedMaterial(posters.right, rightRect);
  posterFamily.side = posterRight.side = DoubleSide;
  disposables.push(posterFamily, posterRight);

  // Back wall and posters
  add(front(WALL_RECT.x0, WALL_RECT.y0, WALL_RECT.x1, WALL_RECT.y1, DEPTH.wall, wall));
  add(front(596, -40, 1400, 300, DEPTH.poster, posterFamily));
  add(front(1604, -40, 2040, 466, DEPTH.poster, posterRight));

  // Bookshelf boards
  const dS = DEPTH.shelf;
  const dB = DEPTH.wall - 0.4;
  add(
    front(-600, -277, 437, -222, dS, shelf),
    flat(-600, 437, -222, dS, dB, shelf),
    side(437, -277, -222, dS, dB, shelf),
  );
  add(
    front(-600, 187, 437, 242, dS, shelf),
    flat(-600, 437, 242, dS, dB, shelf),
    side(437, 187, 242, dS, dB, shelf),
  );
  add(
    front(-600, 600, 437, 656, dS, shelf),
    flat(-600, 437, 603, dS, dB, shelf),
    side(437, 603, 656, dS, dB, shelf),
  );
  add(front(-600, 1000, 437, 1060, dS, shelf), flat(-600, 437, 1000, dS, dB, shelf));
  add(front(-600, 1060, 437, 1500, dS + 0.2, shelf));

  // Shared materials for 3D VHS Sleeve sides & rim glow
  const rimBorderTex = makeRimBorderTexture(128, 256, 8);
  const btnRimBorderTex = makeRimBorderTexture(160, 80, 10);
  const sleeveSideTex = makeVhsSleeveSideTexture();
  const sleeveSideMat = new MeshBasicMaterial({ map: sleeveSideTex, toneMapped: false });
  const sleeveCapMat = new MeshBasicMaterial({ color: 0x1b2628, toneMapped: false });
  disposables.push(rimBorderTex, btnRimBorderTex, sleeveSideTex, sleeveSideMat, sleeveCapMat);

  // 28 True 3D VHS Sleeve Boxes on the Shelf
  const tapeCanvases = paintIndividualTapeCanvases();
  const tapeHandles: TapeSlotHandle[] = [];
  const dTape = dS - 0.35;
  const boxDepth = 5.4;
  const halfDepth = boxDepth / 2;

  TAPES.forEach((t, idx) => {
    const tex = new CanvasTexture(tapeCanvases[idx]);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = 4;
    const spineMat = new MeshBasicMaterial({
      map: tex,
      toneMapped: false,
    });
    disposables.push(tex, spineMat);

    const cx = (t.x0 + t.x1) / 2;
    const cy = (t.top + t.bottom) / 2;
    const wWorld = Math.abs(wx(t.x1, dTape) - wx(t.x0, dTape));
    const hWorld = Math.abs(wy(t.top, dTape) - wy(t.bottom, dTape));

    // BoxGeometry materials: [+X, -X, +Y, -Y, +Z (front spine), -Z]
    const geo = new BoxGeometry(wWorld, hWorld, boxDepth);
    const mesh = new Mesh(geo, [
      sleeveSideMat,
      sleeveSideMat,
      sleeveCapMat,
      sleeveCapMat,
      spineMat,
      sleeveCapMat,
    ]);

    const frontCenter = P(cx, cy, dTape);
    const homePos = frontCenter.clone();
    homePos.z -= halfDepth;
    mesh.position.copy(homePos);
    mesh.userData = { kind: "tape", tapeIndex: idx };

    // Additive rim highlight child on the front spine (+Z)
    const rimMat = new MeshBasicMaterial({
      map: rimBorderTex,
      color: 0x7fe2b0,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const rimGeo = new PlaneGeometry(wWorld * 1.06, hWorld * 1.02);
    const rimMesh = new Mesh(rimGeo, rimMat);
    rimMesh.position.z = halfDepth + 0.06;
    mesh.add(rimMesh);

    disposables.push(geo, rimMat, rimGeo);
    group.add(mesh);
    interactiveMeshes.push(mesh);

    const row: 0 | 1 | 2 = t.bottom <= 200 ? 0 : t.bottom <= 620 ? 1 : 2;
    tapeHandles.push({
      index: idx,
      row,
      mesh,
      rimMat,
      homePos: homePos.clone(),
      boxHalfDepth: halfDepth,
      refCenter: { x: cx, y: cy, d: dTape },
    });
  });

  // Television casing & sloped bevel
  const d = DEPTH.tv;
  const outer = [P(505, 92, d), P(1656, 92, d), P(1656, 828, d), P(505, 828, d)];
  const hole = [P(576, 143, d), P(1418, 143, d), P(1418, 767, d), P(576, 767, d)];
  const shape = new Shape();
  shape.moveTo(outer[0].x, outer[0].y);
  for (const v of outer.slice(1)) shape.lineTo(v.x, v.y);
  shape.closePath();
  const holeShape = new Shape();
  holeShape.moveTo(hole[0].x, hole[0].y);
  for (const v of hole.slice(1)) holeShape.lineTo(v.x, v.y);
  holeShape.closePath();
  shape.holes.push(holeShape);
  const casing = new Mesh(new ShapeGeometry(shape), tv);
  casing.position.z = -d;
  add(casing);

  const di = DEPTH.bevelInner;
  const inner = [P(616, 190, di), P(1380, 190, di), P(1380, 732, di), P(616, 732, di)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    add(quad(hole[i], hole[j], inner[j], inner[i], tv));
  }

  // Interactive 3D TV Rotary Knobs + Hover Rim Rings
  const knobGripTex = new CanvasTexture(paintKnobGripCanvas(42));
  knobGripTex.colorSpace = SRGBColorSpace;
  const knobGripMat = new MeshBasicMaterial({
    map: knobGripTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(knobGripTex, knobGripMat);

  const knobGroups: Group[] = [];
  const knobRingMats: MeshBasicMaterial[] = [];
  TV_KNOBS.forEach((k, idx) => {
    const dk = d - 1.1;
    const r = (k.r * dk) / FOCAL;
    const cap = new Mesh(new CylinderGeometry(r, r * 1.03, 1.1, 48), tv);
    cap.rotation.x = Math.PI / 2;
    cap.position.copy(P(k.x, k.y, dk + 0.55));
    cap.userData = { kind: "knob", knobIndex: idx };
    add(cap);
    interactiveMeshes.push(cap);

    // Circular hover ring around the rotary knob
    const ringGeo = new RingGeometry(r * 0.96, r * 1.16, 48);
    const ringMat = new MeshBasicMaterial({
      color: idx === 0 ? 0xf2cb7c : 0x6ad09f,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    });
    const ringMesh = new Mesh(ringGeo, ringMat);
    ringMesh.position.copy(P(k.x, k.y, dk - 0.14));
    disposables.push(ringGeo, ringMat);
    group.add(ringMesh);
    knobRingMats.push(ringMat);

    const kGroup = new Group();
    kGroup.position.copy(P(k.x, k.y, dk - 0.08));
    kGroup.rotation.z = -k.angle;
    const gripGeo = new PlaneGeometry(r * 2, r * 2);
    const gripMesh = new Mesh(gripGeo, knobGripMat);
    gripMesh.userData = { kind: "knob", knobIndex: idx };
    disposables.push(gripGeo);
    kGroup.add(gripMesh);
    group.add(kGroup);
    knobGroups.push(kGroup);
    interactiveMeshes.push(gripMesh);
  });

  // Movable 3D TV Vertical Volume Fader Cap + Rim Glow + Hit Track
  const dFader = d - 0.45;
  const faderTex = new CanvasTexture(paintFaderCapCanvas());
  faderTex.colorSpace = SRGBColorSpace;
  const faderMat = new MeshBasicMaterial({
    map: faderTex,
    transparent: true,
    toneMapped: false,
  });
  disposables.push(faderTex, faderMat);
  const faderW = Math.abs(wx(1564, dFader) - wx(1536, dFader));
  const faderH = Math.abs(wy(570, dFader) - wy(622, dFader));
  const faderGeo = new PlaneGeometry(faderW, faderH);
  const faderCapMesh = new Mesh(faderGeo, faderMat);
  faderCapMesh.position.copy(P(1550, 596, dFader));
  faderCapMesh.userData = { kind: "fader" };

  const faderRimMat = new MeshBasicMaterial({
    map: rimBorderTex,
    color: 0xf2a67c,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const faderRimGeo = new PlaneGeometry(faderW * 1.24, faderH * 1.14);
  const faderRimMesh = new Mesh(faderRimGeo, faderRimMat);
  faderRimMesh.position.z = 0.05;
  faderCapMesh.add(faderRimMesh);

  disposables.push(faderGeo, faderRimMat, faderRimGeo);
  group.add(faderCapMesh);
  interactiveMeshes.push(faderCapMesh);

  const hitInvisibleMat = new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  disposables.push(hitInvisibleMat);

  const faderHitMesh = front(1518, 545, 1574, 768, d - 0.6, hitInvisibleMat);
  faderHitMesh.userData = { kind: "fader" };
  add(faderHitMesh);
  interactiveMeshes.push(faderHitMesh);

  const recess = new MeshBasicMaterial({ color: 0x0d1617, side: DoubleSide });
  disposables.push(recess);
  add(front(596, 170, 1400, 760, DEPTH.recess, recess));

  // Dynamic 2x Retina CanvasTexture with Mipmaps feeding crtMaterial uUI
  const initialLayer = paintScreenUI();
  const crtCanvas = document.createElement("canvas");
  crtCanvas.width = (SCREEN_RECT.x1 - SCREEN_RECT.x0) * 2;
  crtCanvas.height = (SCREEN_RECT.y1 - SCREEN_RECT.y0) * 2;
  const crtCtx = crtCanvas.getContext("2d")!;
  crtCtx.drawImage(initialLayer.canvas, 0, 0, crtCanvas.width, crtCanvas.height);

  const crtTexture = new CanvasTexture(crtCanvas);
  crtTexture.colorSpace = SRGBColorSpace;
  crtTexture.anisotropy = 8;
  crtTexture.minFilter = LinearMipmapLinearFilter;
  crtTexture.magFilter = LinearFilter;
  crtTexture.generateMipmaps = true;

  const crt = crtMaterial(crtTexture, SCREEN_RECT);
  crt.side = DoubleSide;
  disposables.push(crtTexture, crt);
  const screenMesh = front(610, 184, 1386, 744, DEPTH.screen, crt);
  screenMesh.userData = { kind: "crt" };
  add(screenMesh);
  interactiveMeshes.push(screenMesh);

  // Video deck chassis & feet
  add(
    front(612, 856, 1842, 1062, DEPTH.vcr, vcr),
    flat(612, 1842, 856, DEPTH.vcr, DEPTH.vcrBack, vcr),
  );
  add(
    front(717, 1056, 801, 1080, DEPTH.vcr + 0.4, vcr),
    front(1680, 1056, 1770, 1080, DEPTH.vcr + 0.4, vcr),
  );

  // Hinged 3D VCR Slot Dust-Flap Door [878..1459, 904..954], pivoted along top edge y=904
  const dFlap = DEPTH.vcr - 0.06;
  const flapTex = new CanvasTexture(paintVcrSlotFlapCanvas());
  flapTex.colorSpace = SRGBColorSpace;
  const flapMat = new MeshBasicMaterial({
    map: flapTex,
    side: DoubleSide,
    toneMapped: false,
  });
  const flapW = Math.abs(wx(1459, dFlap) - wx(878, dFlap));
  const flapH = Math.abs(wy(904, dFlap) - wy(954, dFlap));
  const flapGeo = new PlaneGeometry(flapW, flapH);
  const flapMesh = new Mesh(flapGeo, flapMat);
  flapMesh.position.set(0, -flapH / 2, 0);
  const vcrFlapGroup = new Group();
  vcrFlapGroup.position.copy(P(1168.5, 904, dFlap));
  vcrFlapGroup.add(flapMesh);
  disposables.push(flapTex, flapMat, flapGeo);
  group.add(vcrFlapGroup);

  // VCR Slot Hover Rim Highlight
  const dSlotRim = DEPTH.vcr - 0.22;
  const slotRimW = Math.abs(wx(1479, dSlotRim) - wx(856, dSlotRim));
  const slotRimH = Math.abs(wy(882, dSlotRim) - wy(974, dSlotRim));
  const vcrSlotRimMat = new MeshBasicMaterial({
    map: btnRimBorderTex,
    color: 0xf2cb7c,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const slotRimGeo = new PlaneGeometry(slotRimW, slotRimH);
  const slotRimMesh = new Mesh(slotRimGeo, vcrSlotRimMat);
  slotRimMesh.position.copy(P(1167.5, 928, dSlotRim));
  disposables.push(vcrSlotRimMat, slotRimGeo);
  group.add(slotRimMesh);

  // 3D Tactile VCR Button Caps (Hover Glow + Physical Press-Inward Travel!)
  const vcrButtonHandles: VcrButtonHandle[] = [];
  const dBtn = DEPTH.vcr - 0.18;
  for (const spec of VCR_CAP_SPECS) {
    const capTex = new CanvasTexture(paintVcrButtonCapCanvas(spec));
    capTex.colorSpace = SRGBColorSpace;
    capTex.minFilter = LinearMipmapLinearFilter;
    capTex.magFilter = LinearFilter;
    const capMat = new MeshBasicMaterial({
      map: capTex,
      transparent: true,
      toneMapped: false,
    });
    const cx = spec.x + spec.w / 2;
    const cy = spec.y + spec.h / 2;
    const bw = Math.abs(wx(spec.x + spec.w, dBtn) - wx(spec.x, dBtn));
    const bh = Math.abs(wy(spec.y, dBtn) - wy(spec.y + spec.h, dBtn));
    const capGeo = new PlaneGeometry(bw, bh);
    const capMesh = new Mesh(capGeo, capMat);
    const homePos = P(cx, cy, dBtn);
    capMesh.position.copy(homePos);
    capMesh.userData = { kind: "vcr", action: spec.action };

    const rimMat = new MeshBasicMaterial({
      map: btnRimBorderTex,
      color: spec.action === "like" ? 0xff7a8a : spec.action === "play" ? 0x7fe2b0 : 0x8fd8e8,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const rimGeo = new PlaneGeometry(bw * 1.12, bh * 1.24);
    const rimMesh = new Mesh(rimGeo, rimMat);
    rimMesh.position.z = 0.04;
    capMesh.add(rimMesh);

    disposables.push(capTex, capMat, capGeo, rimMat, rimGeo);
    group.add(capMesh);
    interactiveMeshes.push(capMesh);
    vcrButtonHandles.push({
      action: spec.action,
      capMesh,
      rimMat,
      homePos: homePos.clone(),
      refCenter: { x: cx, y: cy, d: dBtn },
    });
  }

  // Green Power LED sprite (sits cleanly on top of the 3D power button cap!)
  const ledMat = new MeshBasicMaterial({
    map: ledTexture(),
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(ledMat, ledMat.map!);
  const led = new Mesh(new PlaneGeometry(1, 1), ledMat);
  const dl = DEPTH.vcr - 0.32;
  led.position.copy(P(742.5, 912, dl));
  led.scale.setScalar((34 * dl) / FOCAL);
  add(led);

  // Dynamic VCR Slot VFD & 8x5 Level Display Overlay
  const vcrStatusCanvas = document.createElement("canvas");
  vcrStatusCanvas.width = (VCR_STATUS_RECT.x1 - VCR_STATUS_RECT.x0) * 2;
  vcrStatusCanvas.height = (VCR_STATUS_RECT.y1 - VCR_STATUS_RECT.y0) * 2;
  const vcrStatusCtx = vcrStatusCanvas.getContext("2d")!;
  const vcrStatusTex = new CanvasTexture(vcrStatusCanvas);
  vcrStatusTex.colorSpace = SRGBColorSpace;
  vcrStatusTex.minFilter = LinearFilter;
  vcrStatusTex.magFilter = LinearFilter;
  vcrStatusTex.generateMipmaps = false;
  const vcrStatusMat = new MeshBasicMaterial({
    map: vcrStatusTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(vcrStatusTex, vcrStatusMat);
  add(
    front(
      VCR_STATUS_RECT.x0,
      VCR_STATUS_RECT.y0,
      VCR_STATUS_RECT.x1,
      VCR_STATUS_RECT.y1,
      DEPTH.vcr - 0.14,
      vcrStatusMat,
    ),
  );

  // Generous invisible VCR hit-plane for the wide cassette slot
  const slotHitMesh = front(856, 882, 1479, 974, DEPTH.vcr - 0.28, hitInvisibleMat);
  slotHitMesh.userData = { kind: "vcr", action: "slot" };
  add(slotHitMesh);
  const vcrHitMeshes: Mesh[] = [slotHitMesh];
  interactiveMeshes.push(slotHitMesh);

  // Left twin-driver speaker box (without flat tape box baked in)
  const dk = DEPTH.speakerBox;
  add(
    front(128, 862, 606, 1093, dk, box),
    flat(128, 606, 862, dk, 108, box),
    side(606, 862, 1093, dk, 108, box),
  );
  add(front(140, 771, 520, 816, 112, box));

  // Movable 3D Speaker-Top Mix Box (tapeHandles[28])
  const dFlat = 91.2;
  const flatBoxTex = new CanvasTexture(paintFlatTapeBoxCanvas());
  flatBoxTex.colorSpace = SRGBColorSpace;
  flatBoxTex.minFilter = LinearMipmapLinearFilter;
  flatBoxTex.magFilter = LinearFilter;
  const flatBoxMat = new MeshBasicMaterial({
    map: flatBoxTex,
    transparent: true,
    toneMapped: false,
  });
  const flatCx = (FLAT_TAPE_RECT.x0 + FLAT_TAPE_RECT.x1) / 2;
  const flatCy = (FLAT_TAPE_RECT.y0 + FLAT_TAPE_RECT.y1) / 2;
  const flatW = Math.abs(wx(FLAT_TAPE_RECT.x1, dFlat) - wx(FLAT_TAPE_RECT.x0, dFlat));
  const flatH = Math.abs(wy(FLAT_TAPE_RECT.y0, dFlat) - wy(FLAT_TAPE_RECT.y1, dFlat));
  const flatGeo = new PlaneGeometry(flatW, flatH);
  const flatTapeMesh = new Mesh(flatGeo, flatBoxMat);
  const flatHomePos = P(flatCx, flatCy, dFlat);
  flatTapeMesh.position.copy(flatHomePos);
  flatTapeMesh.userData = { kind: "tape", tapeIndex: 28 };

  const flatRimMat = new MeshBasicMaterial({
    map: btnRimBorderTex,
    color: 0xf5c869,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flatRimGeo = new PlaneGeometry(flatW * 1.05, flatH * 1.14);
  const flatRimMesh = new Mesh(flatRimGeo, flatRimMat);
  flatRimMesh.position.z = 0.08;
  flatTapeMesh.add(flatRimMesh);

  disposables.push(flatBoxTex, flatBoxMat, flatGeo, flatRimMat, flatRimGeo);
  group.add(flatTapeMesh);
  interactiveMeshes.push(flatTapeMesh);
  tapeHandles.push({
    index: 28,
    row: 3,
    mesh: flatTapeMesh,
    rimMat: flatRimMat,
    homePos: flatHomePos.clone(),
    boxHalfDepth: 0,
    refCenter: { x: flatCx, y: flatCy, d: dFlat },
    isFlatSpeakerTape: true,
  });

  // Wooden right speaker & table
  add(
    front(1695, 527, 1951, 980, DEPTH.woodSpeaker, wood),
    side(1695, 527, 980, DEPTH.woodSpeaker, 136, wood),
  );
  add(front(1951, 594, 2120, 990, 109.5, wood));

  const dT = DEPTH.table;
  add(flat(20, 6000, 1130, dT, 149, table), front(20, 1130, 6000, 1800, dT, table));

  // ── Multi-Part High-Detail 3D VHS T-120 Cassette Cartridge ──────────────────
  const flyingCassette = new Group();
  flyingCassette.visible = false;

  // 1. Molded charcoal ABS body + side grip ribs + front VCR guard flap
  const bodyGeo = new BoxGeometry(14.8, 2.08, 8.6);
  const bodyTopMat = new MeshBasicMaterial({ color: 0x182024, toneMapped: false });
  const bodySideMat = new MeshBasicMaterial({ color: 0x11171a, toneMapped: false });
  const bodyBottomMat = new MeshBasicMaterial({ color: 0x0d1215, toneMapped: false });
  const bodyMesh = new Mesh(bodyGeo, [
    bodySideMat,
    bodySideMat,
    bodyTopMat,
    bodyBottomMat,
    bodySideMat,
    bodySideMat,
  ]);
  flyingCassette.add(bodyMesh);

  // Leading guard flap on the -Z edge (enters the VCR slot first!)
  const guardFlapGeo = new BoxGeometry(14.95, 2.2, 0.58);
  const guardFlapMat = new MeshBasicMaterial({ color: 0x202a2e, toneMapped: false });
  const guardFlapMesh = new Mesh(guardFlapGeo, guardFlapMat);
  guardFlapMesh.position.set(0, 0, -4.35);
  flyingCassette.add(guardFlapMesh);

  // 2. Recessed dark reel cavity + 2 spinning 3D toothed VHS spools + tape bridge
  const cavityGeo = new PlaneGeometry(12.2, 4.1);
  const cavityMat = new MeshBasicMaterial({ color: 0x0a0e10, toneMapped: false });
  const cavityMesh = new Mesh(cavityGeo, cavityMat);
  cavityMesh.rotation.x = -Math.PI / 2;
  cavityMesh.position.set(0, 1.05, -0.35);
  flyingCassette.add(cavityMesh);

  const reelTex = makeVhsReelTexture();
  const reelMat = new MeshBasicMaterial({
    map: reelTex,
    transparent: true,
    toneMapped: false,
  });
  const reelGeo = new PlaneGeometry(3.75, 3.75);
  const cassetteReels: Mesh[] = [];
  for (const rx of [-3.35, 3.35]) {
    const rm = new Mesh(reelGeo, reelMat);
    rm.rotation.x = -Math.PI / 2;
    rm.position.set(rx, 1.065, -0.35);
    flyingCassette.add(rm);
    cassetteReels.push(rm);
  }

  // Glossy smoked-acrylic window pane above the spinning spools
  const winGlassTex = makeCassetteWindowGlassTexture();
  const winGlassMat = new MeshBasicMaterial({
    map: winGlassTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const winGlassGeo = new PlaneGeometry(12.3, 4.15);
  const winGlassMesh = new Mesh(winGlassGeo, winGlassMat);
  winGlassMesh.rotation.x = -Math.PI / 2;
  winGlassMesh.position.set(0, 1.085, -0.35);
  flyingCassette.add(winGlassMesh);

  // 3. High-Res Top Sticker (with cutout window for reels + async Album Cover Art!)
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 1024;
  labelCanvas.height = 580;
  const labelCtx = labelCanvas.getContext("2d")!;
  const labelTex = new CanvasTexture(labelCanvas);
  labelTex.colorSpace = SRGBColorSpace;
  labelTex.minFilter = LinearMipmapLinearFilter;
  labelTex.magFilter = LinearFilter;
  const labelMat = new MeshBasicMaterial({
    map: labelTex,
    transparent: true,
    toneMapped: false,
  });
  const topLabelGeo = new PlaneGeometry(14.1, 8.0);
  const topLabelMesh = new Mesh(topLabelGeo, labelMat);
  topLabelMesh.rotation.x = -Math.PI / 2;
  topLabelMesh.position.set(0, 1.095, 0.08);
  flyingCassette.add(topLabelMesh);

  // 4. Dedicated Crisp Front Spine Sticker (+Z edge facing user when sliding into VCR!)
  const spineCanvas = document.createElement("canvas");
  spineCanvas.width = 1024;
  spineCanvas.height = 148;
  const spineCtx = spineCanvas.getContext("2d")!;
  const spineTex = new CanvasTexture(spineCanvas);
  spineTex.colorSpace = SRGBColorSpace;
  spineTex.minFilter = LinearMipmapLinearFilter;
  spineTex.magFilter = LinearFilter;
  const spineLabelMat = new MeshBasicMaterial({ map: spineTex, toneMapped: false });
  const frontSpineGeo = new PlaneGeometry(13.8, 1.68);
  const frontSpineMesh = new Mesh(frontSpineGeo, spineLabelMat);
  frontSpineMesh.position.set(0, 0, 4.32);
  flyingCassette.add(frontSpineMesh);

  // 5. Contact Shadow Mesh projected onto VCR/Room behind the held cassette
  const shadowTex = makeSoftShadowTexture();
  const cassetteShadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const shadowGeo = new PlaneGeometry(18, 8);
  const cassetteShadowMesh = new Mesh(shadowGeo, cassetteShadowMat);
  cassetteShadowMesh.visible = false;
  group.add(cassetteShadowMesh);

  disposables.push(
    bodyGeo,
    bodyTopMat,
    bodySideMat,
    bodyBottomMat,
    guardFlapGeo,
    guardFlapMat,
    cavityGeo,
    cavityMat,
    reelTex,
    reelMat,
    reelGeo,
    winGlassTex,
    winGlassMat,
    winGlassGeo,
    labelTex,
    labelMat,
    topLabelGeo,
    spineTex,
    spineLabelMat,
    frontSpineGeo,
    shadowTex,
    cassetteShadowMat,
    shadowGeo,
  );
  group.add(flyingCassette);

  // Cover art cache for VHS Cassette Sticker
  const cassetteCoverCache = new Map<string, HTMLImageElement>();
  let latestLabelMeta: CassetteLabelMeta = {
    title: "Teyvat Resonance",
    subtitle: "Genshin Impact OST • HOYO-MiX",
    accent: "#3a89c9",
    vocalLabel: "VHS HI-FI",
  };

  const paintCassetteStickers = (meta: CassetteLabelMeta, coverImg?: HTMLImageElement) => {
    // ── A. Paint Top Sticker (with transparent window hole over the 3D reels!) ──
    labelCtx.clearRect(0, 0, 1024, 580);

    // Top header band (near -Z leading edge, y = 14..108)
    fillRR(labelCtx, 22, 12, 980, 92, 12, "#dfe7ea");
    fillRR(labelCtx, 22, 12, 980, 34, 10, meta.accent || "#3a89c9");
    labelCtx.fillStyle = "#0b141a";
    labelCtx.font = '800 20px "JetBrains Mono", Poppins, sans-serif';
    labelCtx.textAlign = "center";
    labelCtx.textBaseline = "middle";
    labelCtx.fillText(
      `▲  INSERT INTO VCR  •  ${meta.brandHeader || "HOYO-MiX E-180 HI-FI"}  ▲`,
      512,
      29,
    );

    labelCtx.fillStyle = "#1c2b33";
    labelCtx.font = '700 22px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.textAlign = "left";
    labelCtx.fillText(meta.subtitle.slice(0, 46), 44, 76);
    labelCtx.textAlign = "right";
    labelCtx.font = '800 20px "JetBrains Mono", monospace';
    labelCtx.fillStyle = "#2b4f66";
    labelCtx.fillText(meta.vocalLabel || "STEREO", 978, 76);

    // Note: y = 116..388 is left transparent in the center so the 3D spinning reels shine through!
    // Left & Right side sticker wings flanking the window
    fillRR(labelCtx, 22, 114, 72, 276, 8, "#222e33");
    fillRR(labelCtx, 930, 114, 72, 276, 8, "#222e33");

    // Bottom main cream label (y = 398..566, near +Z spine)
    fillRR(labelCtx, 22, 398, 980, 168, 14, "#e6edf0");
    labelCtx.fillStyle = meta.accent || "#3a89c9";
    labelCtx.fillRect(22, 398, 980, 14);

    // Album Cover Art thumbnail on bottom-left of VHS sticker!
    if (coverImg) {
      labelCtx.save();
      labelCtx.beginPath();
      labelCtx.roundRect(42, 424, 126, 126, 10);
      labelCtx.clip();
      labelCtx.drawImage(coverImg, 42, 424, 126, 126);
      labelCtx.restore();
    } else {
      fillRR(labelCtx, 42, 424, 126, 126, 10, "#203544");
      labelCtx.fillStyle = meta.accent || "#49a5e8";
      labelCtx.font = '900 32px Poppins, sans-serif';
      labelCtx.textAlign = "center";
      labelCtx.fillText("VHS", 105, 490);
    }

    // Song title & metadata on the VHS label
    labelCtx.textAlign = "left";
    labelCtx.fillStyle = "#0e1a22";
    labelCtx.font = '800 34px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.fillText(meta.title.slice(0, 34), 190, 462);

    labelCtx.fillStyle = "#3f5562";
    labelCtx.font = '600 23px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.fillText(meta.subtitle.slice(0, 48), 190, 504);

    line(labelCtx, 190, 526, 976, 526, "rgba(30, 55, 70, 0.2)", 2);
    labelCtx.fillStyle = "#526b78";
    labelCtx.font = '700 18px "JetBrains Mono", monospace';
    labelCtx.fillText("TEYVAT RESONANCE • RANDOM PLAY ARCHIVE • SP MODE", 190, 546);

    // VHS Logo box bottom-right
    fillRR(labelCtx, 856, 428, 122, 54, 6, "#14222b");
    labelCtx.fillStyle = "#e6edf0";
    labelCtx.textAlign = "center";
    labelCtx.font = '900 28px Poppins, sans-serif';
    labelCtx.fillText("VHS", 917, 457);

    labelTex.needsUpdate = true;

    // ── B. Paint Outward-Facing Front Spine Sticker (+Z) ───────────────────────
    spineCtx.fillStyle = "#141c20";
    spineCtx.fillRect(0, 0, 1024, 148);
    fillRR(spineCtx, 18, 16, 988, 116, 10, "#e5ecef");
    spineCtx.fillStyle = meta.accent || "#3a89c9";
    spineCtx.fillRect(18, 16, 28, 116);
    spineCtx.fillRect(866, 16, 140, 116);

    spineCtx.fillStyle = "#0f1c24";
    spineCtx.textAlign = "left";
    spineCtx.textBaseline = "middle";
    spineCtx.font = '800 34px "Be Vietnam Pro", Poppins, sans-serif';
    spineCtx.fillText(meta.title.slice(0, 32), 68, 60);

    spineCtx.fillStyle = "#48606d";
    spineCtx.font = '600 22px "Be Vietnam Pro", Poppins, sans-serif';
    spineCtx.fillText(meta.subtitle.slice(0, 44), 68, 104);

    spineCtx.fillStyle = "#0e1920";
    spineCtx.textAlign = "center";
    spineCtx.font = '900 30px "JetBrains Mono", Poppins, sans-serif';
    spineCtx.fillText("HI-FI", 936, 58);
    spineCtx.font = '800 20px "Be Vietnam Pro", sans-serif';
    spineCtx.fillText((meta.vocalLabel || "VHS").slice(0, 10), 936, 98);

    spineTex.needsUpdate = true;
  };

  const updateFlyingCassetteLabel = (meta: CassetteLabelMeta) => {
    latestLabelMeta = meta;
    const cached = meta.coverUrl ? cassetteCoverCache.get(meta.coverUrl) : undefined;
    paintCassetteStickers(meta, cached);

    if (meta.coverUrl && !cached) {
      const url = meta.coverUrl;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        cassetteCoverCache.set(url, img);
        if (latestLabelMeta.coverUrl === url) {
          paintCassetteStickers(latestLabelMeta, img);
        }
      };
      img.src = url;
    }
  };
  updateFlyingCassetteLabel(latestLabelMeta);

  return {
    group,
    crt,
    crtCanvas,
    crtCtx,
    crtTexture,
    screenMesh,
    led: ledMat,
    tapeHandles,
    knobGroups,
    knobRingMats,
    faderCapMesh,
    faderRimMat,
    faderHitMesh,
    vcrButtonHandles,
    vcrSlotRimMat,
    vcrFlapGroup,
    vcrHitMeshes,
    vcrStatusCanvas,
    vcrStatusCtx,
    vcrStatusTex,
    flyingCassette,
    cassetteReels,
    cassetteShadowMesh,
    cassetteShadowMat,
    updateFlyingCassetteLabel,
    interactiveMeshes,
    dispose: () => disposables.forEach((x) => x.dispose()),
  };
}
