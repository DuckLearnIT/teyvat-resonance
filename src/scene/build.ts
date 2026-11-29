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
import { VCR_RECT, paintVcr } from "./paint/vcr";
import { BOX_RECT, WOOD_RECT, paintSpeakerBox, paintWoodSpeaker } from "./paint/speakers";
import { TABLE_RECT, paintTable } from "./paint/table";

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

/** Camera-facing rectangle covering reference rect (px0,py0)–(px1,py1) at distance d. */
function front(px0: number, py0: number, px1: number, py1: number, d: number, m: Material) {
  return quad(P(px0, py0, d), P(px1, py0, d), P(px1, py1, d), P(px0, py1, d), m);
}

/** Horizontal surface whose front edge appears on row py at distance dFront. */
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

/** Vertical side face whose front edge is column px between rows pyTop–pyBot at dFront. */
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
  mesh: Mesh;
  material: MeshBasicMaterial;
  homePos: Vector3;
  refCenter: { x: number; y: number; d: number };
  isFlatSpeakerTape?: boolean;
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
  faderCapMesh: Mesh;
  faderHitMesh: Mesh;
  vcrHitMeshes: Mesh[];
  vcrStatusCanvas: HTMLCanvasElement;
  vcrStatusCtx: CanvasRenderingContext2D;
  vcrStatusTex: CanvasTexture;
  flyingCassette: Group;
  updateFlyingCassetteLabel: (title: string, subtitle: string, accent: string) => void;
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
  const box = layer(paintSpeakerBox, BOX_RECT);
  const wood = layer(paintWoodSpeaker, WOOD_RECT);
  const table = layer(paintTable, TABLE_RECT);
  const famRect = { x0: 596, y0: 0, x1: 1400, y1: 90 };
  const rightRect = { x0: 1604, y0: 0, x1: 2000, y1: 466 };
  const posterFamily = projectedMaterial(posters.family, famRect);
  const posterRight = projectedMaterial(posters.right, rightRect);
  posterFamily.side = posterRight.side = DoubleSide;
  disposables.push(posterFamily, posterRight);

  // Back wall and the two posters on it.
  add(front(WALL_RECT.x0, WALL_RECT.y0, WALL_RECT.x1, WALL_RECT.y1, DEPTH.wall, wall));
  add(front(596, -40, 1400, 300, DEPTH.poster, posterFamily));
  add(front(1604, -40, 2040, 466, DEPTH.poster, posterRight));

  // Bookshelf: three boards, a dark plinth and 28 individually movable 3D tapes.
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

  const tapeCanvases = paintIndividualTapeCanvases();
  const tapeHandles: TapeSlotHandle[] = [];
  const dTape = dS - 0.35;

  TAPES.forEach((t, idx) => {
    const tex = new CanvasTexture(tapeCanvases[idx]);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = 4;
    const mat = new MeshBasicMaterial({
      map: tex,
      side: DoubleSide,
      toneMapped: false,
    });
    disposables.push(tex, mat);

    const cx = (t.x0 + t.x1) / 2;
    const cy = (t.top + t.bottom) / 2;
    const wWorld = Math.abs(wx(t.x1, dTape) - wx(t.x0, dTape));
    const hWorld = Math.abs(wy(t.top, dTape) - wy(t.bottom, dTape));
    const geo = new PlaneGeometry(wWorld, hWorld);
    const mesh = new Mesh(geo, mat);
    const homePos = P(cx, cy, dTape);
    mesh.position.copy(homePos);
    mesh.userData = { kind: "tape", tapeIndex: idx };
    disposables.push(geo);
    group.add(mesh);
    interactiveMeshes.push(mesh);
    tapeHandles.push({
      index: idx,
      mesh,
      material: mat,
      homePos: homePos.clone(),
      refCenter: { x: cx, y: cy, d: dTape },
    });
  });

  // Television: casing front with the bezel opening, sloped bevel, tube.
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

  // Interactive 3D TV Rotary Knobs (Channel & Vocal Filter)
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
  TV_KNOBS.forEach((k, idx) => {
    const dk = d - 1.1;
    const r = (k.r * dk) / FOCAL;
    const cap = new Mesh(new CylinderGeometry(r, r * 1.03, 1.1, 48), tv);
    cap.rotation.x = Math.PI / 2;
    cap.position.copy(P(k.x, k.y, dk + 0.55));
    cap.userData = { kind: "knob", knobIndex: idx };
    add(cap);
    interactiveMeshes.push(cap);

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

  // Movable 3D TV Vertical Volume Fader Cap + Hit Track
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
  disposables.push(faderGeo);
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

  // Dynamic 2x Retina CanvasTexture feeding crtMaterial uUI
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

  // Video deck.
  add(
    front(612, 856, 1842, 1062, DEPTH.vcr, vcr),
    flat(612, 1842, 856, DEPTH.vcr, DEPTH.vcrBack, vcr),
  );
  add(
    front(717, 1056, 801, 1080, DEPTH.vcr + 0.4, vcr),
    front(1680, 1056, 1770, 1080, DEPTH.vcr + 0.4, vcr),
  );
  const ledMat = new MeshBasicMaterial({
    map: ledTexture(),
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(ledMat, ledMat.map!);
  const led = new Mesh(new PlaneGeometry(1, 1), ledMat);
  const dl = DEPTH.vcr - 0.05;
  led.position.copy(P(742.5, 912, dl));
  led.scale.setScalar((34 * dl) / FOCAL);
  add(led);

  // Dynamic VCR Slot & 8x5 Level Display Overlay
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
      DEPTH.vcr - 0.12,
      vcrStatusMat,
    ),
  );

  // VCR Precision Hit-Targets
  const vcrButtons: Array<[VcrActionId, number, number, number, number]> = [
    ["power", 696, 878, 792, 950],
    ["slot", 856, 882, 1479, 974],
    ["prev", 848, 996, 972, 1034],
    ["next", 974, 996, 1102, 1034],
    ["shuffle", 1104, 996, 1226, 1034],
    ["eject", 1228, 996, 1356, 1034],
    ["play", 1508, 876, 1608, 976],
    ["like", 1626, 970, 1712, 1004],
    ["dislike", 1713, 970, 1800, 1004],
    ["radio", 1626, 1008, 1712, 1042],
    ["mode", 1713, 1008, 1800, 1042],
  ];
  const vcrHitMeshes: Mesh[] = [];
  for (const [action, x0, y0, x1, y1] of vcrButtons) {
    const hm = front(x0, y0, x1, y1, DEPTH.vcr - 0.2, hitInvisibleMat);
    hm.userData = { kind: "vcr", action };
    add(hm);
    vcrHitMeshes.push(hm);
    interactiveMeshes.push(hm);
  }

  // Speaker box with the flat tape box on top and the clutter behind.
  const dk = DEPTH.speakerBox;
  add(
    front(128, 862, 606, 1093, dk, box),
    flat(128, 606, 862, dk, 108, box),
    side(606, 862, 1093, dk, 108, box),
  );
  add(front(148, 815, 507, 848, 91.4, box), flat(148, 507, 815, 91.4, 105, box));
  add(front(140, 771, 520, 816, 112, box));

  // Hit-mesh #28 for the flat speaker-top tape box ("Mix Hôm Nay")
  const flatTapeMat = new MeshBasicMaterial({
    color: 0xf5b841,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(flatTapeMat);
  const flatTapeMesh = front(148, 788, 507, 850, 90.8, flatTapeMat);
  flatTapeMesh.userData = { kind: "tape", tapeIndex: 28 };
  add(flatTapeMesh);
  interactiveMeshes.push(flatTapeMesh);
  tapeHandles.push({
    index: 28,
    mesh: flatTapeMesh,
    material: flatTapeMat,
    homePos: flatTapeMesh.position.clone(),
    refCenter: { x: 327, y: 822, d: 90.8 },
    isFlatSpeakerTape: true,
  });

  // Wooden speaker and the dark unit beside it.
  add(
    front(1695, 527, 1951, 980, DEPTH.woodSpeaker, wood),
    side(1695, 527, 980, DEPTH.woodSpeaker, 136, wood),
  );
  add(front(1951, 594, 2120, 990, 109.5, wood));

  // Table.
  const dT = DEPTH.table;
  add(flat(20, 6000, 1130, dT, 149, table), front(20, 1130, 6000, 1800, dT, table));

  // 3D Flying / Draggable VHS Cassette Cartridge
  const flyingCassette = new Group();
  flyingCassette.visible = false;
  const bodyGeo = new BoxGeometry(13.5, 1.9, 8.0);
  const bodyMat = new MeshBasicMaterial({ color: 0x161d20, toneMapped: false });
  const bodyMesh = new Mesh(bodyGeo, bodyMat);
  flyingCassette.add(bodyMesh);

  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 512;
  labelCanvas.height = 280;
  const labelCtx = labelCanvas.getContext("2d")!;
  const labelTex = new CanvasTexture(labelCanvas);
  labelTex.colorSpace = SRGBColorSpace;
  const labelMat = new MeshBasicMaterial({ map: labelTex, toneMapped: false });
  const topLabelGeo = new PlaneGeometry(12.2, 6.6);
  const topLabelMesh = new Mesh(topLabelGeo, labelMat);
  topLabelMesh.rotation.x = -Math.PI / 2;
  topLabelMesh.position.y = 0.97;
  flyingCassette.add(topLabelMesh);

  const frontSpineGeo = new PlaneGeometry(12.6, 1.45);
  const frontSpineMesh = new Mesh(frontSpineGeo, labelMat);
  frontSpineMesh.position.set(0, 0, 4.02);
  flyingCassette.add(frontSpineMesh);

  disposables.push(bodyGeo, bodyMat, labelTex, labelMat, topLabelGeo, frontSpineGeo);
  group.add(flyingCassette);

  const updateFlyingCassetteLabel = (title: string, subtitle: string, accent: string) => {
    labelCtx.fillStyle = "#1d272a";
    labelCtx.fillRect(0, 0, 512, 280);
    // Retro cream sticker
    labelCtx.fillStyle = "#d9e2e5";
    labelCtx.fillRect(20, 18, 472, 244);
    labelCtx.fillStyle = accent || "#2b6ca3";
    labelCtx.fillRect(20, 18, 472, 54);
    labelCtx.fillStyle = "#0e161b";
    labelCtx.font = '800 24px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.fillText("HOYO-MiX • HI-FI VHS", 36, 54);

    // Reel windows
    for (const rx of [155, 357]) {
      labelCtx.fillStyle = "#162024";
      labelCtx.beginPath();
      labelCtx.arc(rx, 152, 42, 0, Math.PI * 2);
      labelCtx.fill();
      labelCtx.strokeStyle = "#4c5c62";
      labelCtx.lineWidth = 4;
      labelCtx.beginPath();
      labelCtx.arc(rx, 152, 18, 0, Math.PI * 2);
      labelCtx.stroke();
    }

    labelCtx.fillStyle = "#132028";
    labelCtx.font = '700 22px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.fillText(title.slice(0, 32), 34, 232);
    labelCtx.fillStyle = "#445863";
    labelCtx.font = '600 15px "Be Vietnam Pro", Poppins, sans-serif';
    labelCtx.fillText(subtitle.slice(0, 44), 34, 253);
    labelTex.needsUpdate = true;
  };
  updateFlyingCassetteLabel("Teyvat Resonance", "Genshin Impact OST", "#3a89c9");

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
    faderCapMesh,
    faderHitMesh,
    vcrHitMeshes,
    vcrStatusCanvas,
    vcrStatusCtx,
    vcrStatusTex,
    flyingCassette,
    updateFlyingCassetteLabel,
    interactiveMeshes,
    dispose: () => disposables.forEach((x) => x.dispose()),
  };
}
