import { Layer } from "./layer";
import { band, circle, fillRR, grain, line, poly, type Ctx } from "./draw";

export const VCR_RECT = { x0: 600, y0: 770, x1: 1860, y1: 1095 };

function raisedButton(c: Ctx, x: number, y: number, w: number, h: number, face: string, r = 3) {
  fillRR(c, x, y + 1.5, w, h, r, "rgba(6,12,12,0.7)");
  fillRR(c, x, y, w, h, r, face);
  line(c, x + r, y + 1, x + w - r, y + 1, "rgba(70,86,86,0.55)", 1.6);
  line(c, x + 1, y + r, x + 1, y + h - r, "rgba(60,76,76,0.35)", 1.2);
}

function oxo(c: Ctx) {
  c.save();
  c.lineWidth = 3.2;
  const g1 = c.createLinearGradient(1518, 995, 1542, 1018);
  g1.addColorStop(0, "#2c6450");
  g1.addColorStop(0.5, "#2a527a");
  g1.addColorStop(1, "#30428a");
  c.strokeStyle = g1;
  c.beginPath();
  c.ellipse(1529.5, 1006.5, 9.6, 10.2, 0, 0, Math.PI * 2);
  c.stroke();
  const g2 = c.createLinearGradient(1546, 996, 1568, 1018);
  g2.addColorStop(0, "#327a48");
  g2.addColorStop(1, "#2c4c86");
  c.strokeStyle = g2;
  c.beginPath();
  c.moveTo(1548.5, 997.5);
  c.lineTo(1565.5, 1016);
  c.moveTo(1565.5, 997.5);
  c.lineTo(1548.5, 1016);
  c.stroke();
  const g3 = c.createLinearGradient(1574, 996, 1596, 1018);
  g3.addColorStop(0, "#523c80");
  g3.addColorStop(0.45, "#3c6470");
  g3.addColorStop(1, "#64743a");
  c.strokeStyle = g3;
  c.beginPath();
  c.ellipse(1584.5, 1006.5, 9.6, 10.2, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

/** Video deck under the TV: top surface, front panel and feet. */
export function paintVcr() {
  const L = new Layer(VCR_RECT, 2);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = VCR_RECT;
  c.fillStyle = "#182324";
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  // top surface (mostly under the TV) and its receding right edge
  band(c, 600, 770, 1260, 88, "y", [
    [770, "#152021"],
    [828, "#192425"],
    [840, "#1b2627"],
    [848, "#1b2828"],
    [851, "#182525"],
    [854, "#101d1d"],
    [856, "#122020"],
  ]);
  line(c, 1650, 798.5, 1842, 857, "rgba(46,60,58,0.85)", 2.4);

  // front face
  band(c, 612, 856, 1230, 210, "y", [
    [856, "#132121"],
    [858, "#1b2929"],
    [861, "#1e2c2b"],
    [866, "#1c2a29"],
    [872, "#192727"],
    [940, "#192526"],
    [1030, "#192425"],
    [1045, "#172223"],
    [1049, "#121d1e"],
    [1055, "#131e1f"],
    [1058, "#172323"],
    [1063, "#162121"],
  ]);
  band(c, 612, 856, 1230, 210, "x", [
    [612, "rgba(0,0,0,0)"],
    [1500, "rgba(0,0,0,0)"],
    [1842, "rgba(0,0,0,0.12)"],
  ]);

  // left end cap
  band(c, 613, 845, 55, 217, "x", [
    [613, "#1f2e2e"],
    [617, "#213130"],
    [624, "#1b2a2a"],
    [660, "#192727"],
    [665, "#152222"],
    [669, "#111b1b"],
  ]);
  line(c, 616, 847, 663, 847, "rgba(62,80,78,0.8)", 2);
  // right end cap
  band(c, 1829, 857, 13, 202, "x", [
    [1829, "#111b1b"],
    [1832, "#172322"],
    [1842, "#141f1f"],
  ]);
  // main panel bevel
  line(c, 672, 858.5, 1828, 858.5, "rgba(58,74,72,0.7)", 1.6);
  line(c, 670.5, 860, 670.5, 1050, "rgba(46,62,60,0.55)", 1.4);

  // power switch with its green pilot
  fillRR(c, 702, 884, 84, 59, 3, "#111c1b");
  fillRR(c, 705, 887, 78, 53, 2, "#162625");
  line(c, 707, 887.6, 781, 887.6, "rgba(70,90,86,0.65)", 1.4);
  // (the green pilot itself is an additive sprite so it can switch off)

  // small hex nut and slotted knob
  c.fillStyle = "#222f2f";
  poly(c, [
    [706, 1004],
    [714, 999.5],
    [723, 1004],
    [723, 1015],
    [714, 1020],
    [706, 1015],
  ]);
  c.fill();
  circle(c, 714.5, 1009.5, 3.5, "#162222");
  const kg = c.createLinearGradient(754, 0, 787, 0);
  kg.addColorStop(0, "#2c3c3a");
  kg.addColorStop(0.5, "#253433");
  kg.addColorStop(1, "#1a2726");
  circle(c, 770.5, 1004, 16.5, kg);
  line(c, 770.5, 989, 770.5, 1019, "#121c1c", 3);

  // cassette slot
  fillRR(c, 856, 882, 623, 92, 4, "#1e2b2b");
  band(c, 858, 884, 619, 88, "y", [
    [884, "#344443"],
    [890, "#314040"],
    [930, "#2b3a3a"],
    [970, "#263635"],
    [972, "#1f2d2d"],
  ]);
  fillRR(c, 876, 902, 585, 54, 2, "#151d1f");
  band(c, 878, 904, 581, 50, "y", [
    [904, "#141a1c"],
    [912, "#1a1d20"],
    [935, "#1a1f21"],
    [954, "#171f20"],
  ]);
  band(c, 878, 904, 581, 50, "x", [
    [878, "rgba(60,20,22,0.12)"],
    [1170, "rgba(60,20,22,0.18)"],
    [1460, "rgba(60,20,22,0.10)"],
  ]);
  line(c, 877, 902.8, 1460, 902.8, "rgba(8,12,14,0.9)", 2);

  // transport buttons under the slot
  for (const [bx, bw] of [
    [850, 120],
    [975, 125],
    [1105, 120],
    [1230, 120],
  ]) {
    raisedButton(c, bx, 1005, bw, 20, "#1e2c2c", 2);
  }
  fillRR(c, 1386, 1007, 8, 12, 2, "#141e1f");

  // play / pause key
  fillRR(c, 1511, 879, 94, 95, 7, "#0f1819");
  const pk = c.createLinearGradient(1513, 880, 1603, 972);
  pk.addColorStop(0, "#26332f");
  pk.addColorStop(0.5, "#202b2c");
  pk.addColorStop(1, "#1a2425");
  fillRR(c, 1513, 880, 90, 91, 6, pk);
  line(c, 1519, 881.5, 1597, 881.5, "rgba(84,100,98,0.65)", 1.8);
  c.fillStyle = "#2b3d3c";
  poly(c, [
    [1533, 913],
    [1557, 926.5],
    [1533, 940],
  ]);
  c.fill();
  c.fillRect(1563.5, 914, 4, 25);
  c.fillRect(1571, 914, 4, 25);

  oxo(c);

  // level display grille
  fillRR(c, 1621, 890, 186, 67, 3, "#141c1c");
  fillRR(c, 1624, 893, 180, 61, 2, "#192221");
  for (let col = 0; col < 8; col++) {
    for (let row = 0; row < 5; row++) {
      const sx = 1633 + col * 20.6;
      const sy = 905.5 + row * 9.4;
      c.fillStyle = "#273130";
      c.fillRect(sx, sy, 16.5, 3.4);
      c.fillStyle = "rgba(8,12,12,0.6)";
      c.fillRect(sx, sy + 3.4, 16.5, 1.2);
    }
  }

  // four function keys
  raisedButton(c, 1628, 975, 84, 23, "#293435", 2);
  raisedButton(c, 1713, 975, 84, 23, "#283334", 2);
  raisedButton(c, 1628, 1013, 84, 24, "#212f30", 2);
  raisedButton(c, 1713, 1013, 84, 24, "#202e2f", 2);

  // feet
  for (const fx of [717, 1680]) {
    fillRR(c, fx, 1057, fx === 717 ? 84 : 90, 22, 5, "#182322");
    band(c, fx, 1058, fx === 717 ? 84 : 90, 21, "y", [
      [1058, "#1e2a28"],
      [1066, "#1c2928"],
      [1079, "#151f1e"],
    ]);
  }
  grain(c, x0, y0, x1 - x0, y1 - y0, 0.07);
  return L;
}

export interface VcrCapSpec {
  action:
    | "power"
    | "prev"
    | "next"
    | "shuffle"
    | "eject"
    | "play"
    | "like"
    | "dislike"
    | "radio"
    | "mode";
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  face: string;
  glyph: string;
}

export const VCR_CAP_SPECS: VcrCapSpec[] = [
  { action: "power", x: 705, y: 887, w: 78, h: 53, r: 2.5, face: "#162625", glyph: "" },
  { action: "prev", x: 850, y: 1005, w: 120, h: 20, r: 2, face: "#1e2c2c", glyph: "◀◀" },
  { action: "next", x: 975, y: 1005, w: 125, h: 20, r: 2, face: "#1e2c2c", glyph: "▶▶" },
  { action: "shuffle", x: 1105, y: 1005, w: 120, h: 20, r: 2, face: "#1e2c2c", glyph: "⇄" },
  { action: "eject", x: 1230, y: 1005, w: 120, h: 20, r: 2, face: "#1e2c2c", glyph: "⏏" },
  { action: "play", x: 1513, y: 880, w: 90, h: 91, r: 6, face: "#212c2c", glyph: "PLAY" },
  { action: "like", x: 1628, y: 975, w: 84, h: 23, r: 2, face: "#293435", glyph: "♥" },
  { action: "dislike", x: 1713, y: 975, w: 84, h: 23, r: 2, face: "#283334", glyph: "✕" },
  { action: "radio", x: 1628, y: 1013, w: 84, h: 24, r: 2, face: "#212f30", glyph: "RAD" },
  { action: "mode", x: 1713, y: 1013, w: 84, h: 24, r: 2, face: "#202e2f", glyph: "CRT" },
];

/** Renders a crisp 2x standalone 3D button cap canvas with subtle silk-screen glyph. */
export function paintVcrButtonCapCanvas(spec: VcrCapSpec): HTMLCanvasElement {
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(spec.w * scale);
  canvas.height = Math.round(spec.h * scale);
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);

  if (spec.action === "play") {
    const pk = c.createLinearGradient(0, 0, spec.w, spec.h);
    pk.addColorStop(0, "#283632");
    pk.addColorStop(0.5, "#212c2d");
    pk.addColorStop(1, "#1a2425");
    fillRR(c, 0, 0, spec.w, spec.h, spec.r, pk);
    line(c, 6, 1.5, spec.w - 6, 1.5, "rgba(96,116,114,0.7)", 1.8);
    c.fillStyle = "#3c5452";
    poly(c, [
      [20, 33],
      [44, 46.5],
      [20, 60],
    ]);
    c.fill();
    c.fillRect(50.5, 34, 4, 25);
    c.fillRect(58, 34, 4, 25);
    return canvas;
  }

  fillRR(c, 0, 0, spec.w, spec.h, spec.r, spec.face);
  line(c, spec.r, 1, spec.w - spec.r, 1, "rgba(82,102,100,0.6)", 1.5);
  line(c, 1, spec.r, 1, spec.h - spec.r, "rgba(68,86,86,0.4)", 1.1);

  if (spec.glyph) {
    c.font = '700 9.5px "JetBrains Mono", Poppins, sans-serif';
    c.fillStyle = "rgba(138, 166, 164, 0.52)";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(spec.glyph, spec.w / 2, spec.h / 2 + 0.5);
  }
  return canvas;
}

/** Hinged dust-flap door inside the VCR cassette mouth [878..1459, 904..954]. */
export function paintVcrSlotFlapCanvas(): HTMLCanvasElement {
  const w = 581;
  const h = 50;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);

  band(c, 0, 0, w, h, "y", [
    [0, "#171f22"],
    [8, "#1e2528"],
    [32, "#1c2225"],
    [50, "#151c1e"],
  ]);
  line(c, 0, 1, w, 1, "rgba(85,105,108,0.35)", 1.5);
  line(c, 0, h - 1, w, h - 1, "rgba(6,10,12,0.85)", 1.5);
  c.font = '700 9px "JetBrains Mono", Poppins, sans-serif';
  c.fillStyle = "rgba(120, 148, 152, 0.28)";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("VHS • HI-FI STEREO AUTO HEAD CLEANER", w / 2, h / 2);
  return canvas;
}
