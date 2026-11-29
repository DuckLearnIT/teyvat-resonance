import { Layer } from "./layer";
import { band, circle, fillRR, poly, rng, type Ctx } from "./draw";

/** The CRT picture is painted in reference px over this rect. */
export const SCREEN_RECT = { x0: 628, y0: 188, x1: 1368, y1: 740 };

const BLUE = "#265068";
const ICON = "#28536c";
const ICON_EDGE = "#1d415c";
const PALE = "#545f63";

function roundedTriangle(c: Ctx, pts: [number, number][], r: number) {
  c.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[(i + n - 1) % n];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    if (i === 0) c.moveTo(mx, my);
    c.arcTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2, r);
  }
  c.closePath();
}

function triangle(c: Ctx, pts: [number, number][]) {
  roundedTriangle(c, pts, 13);
  c.lineWidth = 4;
  c.strokeStyle = "#1e4762";
  c.stroke();
  c.fillStyle = PALE;
  c.fill();
}

/** The little "bow-tie H" marks printed at the triangle tips. */
function tieMark(c: Ctx, x: number, y: number) {
  c.fillStyle = ICON;
  c.fillRect(x - 6.5, y - 5.5, 3.6, 11);
  c.fillRect(x + 2.9, y - 5.5, 3.6, 11);
  poly(c, [
    [x - 3, y - 2.4],
    [x, y - 0.8],
    [x + 3, y - 2.4],
    [x + 3, y + 2.4],
    [x, y + 0.8],
    [x - 3, y + 2.4],
  ]);
  c.fill();
}

function plus(c: Ctx, x: number, y: number, arm: number, th: number, color: string) {
  c.fillStyle = color;
  fillRR(c, x - arm, y - th / 2, arm * 2, th, 1.5, color);
  fillRR(c, x - th / 2, y - arm, th, arm * 2, 1.5, color);
}

function gamepad(c: Ctx) {
  c.save();
  c.beginPath();
  c.roundRect(812, 318, 87, 44, 22);
  c.lineWidth = 3;
  c.strokeStyle = ICON_EDGE;
  c.stroke();
  c.fillStyle = ICON;
  c.fill();
  // grip notch along the bottom edge
  c.beginPath();
  c.ellipse(856, 367, 15, 7, 0, 0, Math.PI * 2);
  c.fillStyle = PALE;
  c.fill();
  plus(c, 834, 341, 13, 8, "#5b686d");
  circle(c, 872, 335.5, 5.6, "#5d6a6f");
  circle(c, 884.5, 348, 5.6, "#5d6a6f");
  c.restore();
}

function handheld(c: Ctx) {
  fillRR(c, 1116.5, 301.5, 52, 69, 4, ICON_EDGE);
  fillRR(c, 1118, 303, 49, 66, 3, ICON);
  c.fillStyle = "#56646a";
  c.fillRect(1122.5, 306.5, 40, 26.5);
  plus(c, 1132, 346.5, 8.5, 5.5, "#5b686d");
  circle(c, 1157, 346.8, 4.1, "#5d6a6f");
  circle(c, 1148, 357.4, 4.4, "#5d6a6f");
}

function critter(c: Ctx) {
  poly(c, [
    [987, 266],
    [995.5, 265.5],
    [997.2, 278],
    [1001.5, 283.5],
    [1006, 278],
    [1007.5, 265.5],
    [1015.5, 266],
    [1015.5, 281],
    [1027.5, 312.5],
    [1008, 334],
    [1002, 327],
    [996, 334],
    [976.5, 312.5],
    [988, 281],
  ]);
  c.lineJoin = "round";
  c.lineWidth = 2.6;
  c.strokeStyle = ICON_EDGE;
  c.stroke();
  c.fillStyle = ICON;
  c.fill();
}

function bolt(c: Ctx, x: number, y: number) {
  circle(c, x, y, 14.2, "#20476a");
  circle(c, x, y, 12.8, "#285a82");
  poly(c, [
    [x - 2.5, y - 10],
    [x + 5.5, y - 10],
    [x + 1.2, y - 1.6],
    [x + 6.5, y - 1.6],
    [x - 4.5, y + 10.5],
    [x - 1.2, y + 2],
    [x - 6.5, y + 2],
  ]);
  c.fillStyle = "#56656b";
  c.fill();
}

/** Faint swirls printed on the pale half of the screen (a stylised map). */
function scribbles(c: Ctx) {
  const rand = rng(29);
  c.save();
  c.beginPath();
  c.rect(628, 478, 740, 262);
  c.clip();
  // soft cloudy mottling
  for (let i = 0; i < 46; i++) {
    const x = 640 + rand() * 720;
    const y = 486 + rand() * 245;
    const r = 18 + rand() * 50;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() > 0.45;
    g.addColorStop(0, light ? "rgba(120,140,150,0.06)" : "rgba(20,36,46,0.07)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.lineCap = "round";
  for (let i = 0; i < 70; i++) {
    const x = 640 + rand() * 720;
    const y = 486 + rand() * 245;
    const len = 30 + rand() * 120;
    const a = rand() * Math.PI * 2;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(
      x + Math.cos(a) * len * 0.4 + (rand() - 0.5) * 40,
      y + Math.sin(a) * len * 0.25 + (rand() - 0.5) * 30,
      x + Math.cos(a) * len * 0.8 + (rand() - 0.5) * 40,
      y + Math.sin(a) * len * 0.5 + (rand() - 0.5) * 30,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len * 0.6,
    );
    const light = rand() > 0.4;
    c.strokeStyle = light ? "rgba(130,150,160,0.045)" : "rgba(26,44,56,0.07)";
    c.lineWidth = 1 + rand() * 1.8;
    c.stroke();
  }
  c.restore();
}

/**
 * The title-screen picture shown on the CRT. Colours are the as-displayed
 * values from the reference; glass glare and vignetting come from the shader.
 * The Wi-Fi glyph is drawn by the shader too so it can animate.
 */
export function paintScreenUI() {
  const L = new Layer(SCREEN_RECT, 2);
  const c = L.ctx;

  // pale lower half
  band(c, 628, 470, 740, 270, "y", [
    [470, "#4f5d62"],
    [560, "#4d5c61"],
    [660, "#4c5b60"],
    [740, "#4a575c"],
  ]);
  scribbles(c);

  // blue upper half
  band(c, 628, 188, 740, 289, "y", [
    [188, "#1d4760"],
    [204, "#204a63"],
    [228, "#244d66"],
    [300, BLUE],
    [440, "#275168"],
    [466, "#285169"],
    [469, "#254d66"],
    [472, "#224762"],
    [474.5, "#2a4a63"],
    [476, "#3a5267"],
    [477, "#465966"],
  ]);
  circle(c, 660, 465, 4.6, "#5a6a74");
  circle(c, 1336, 465, 4.6, "#5a6a74");

  triangle(c, [
    [774, 390],
    [855, 249],
    [936, 390],
  ]);
  triangle(c, [
    [917, 250],
    [1083, 250],
    [1000, 389],
  ]);
  triangle(c, [
    [1061, 390],
    [1143, 249],
    [1226, 390],
  ]);
  tieMark(c, 855, 283);
  tieMark(c, 1141.5, 282);
  tieMark(c, 1000.5, 358);
  gamepad(c);
  handheld(c);
  critter(c);

  // mirrored tagline
  c.save();
  c.translate(999, 421);
  c.scale(-1, 1.12);
  c.font = "800 16px Poppins, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const text = "STARFORGER NEW KNOWLEDGE SEEKERDOM";
  const w = c.measureText(text).width;
  c.scale(438 / w, 1);
  c.lineJoin = "round";
  c.lineWidth = 4;
  c.strokeStyle = "#1f3f57";
  c.strokeText(text, 0, 0.5);
  c.fillStyle = "#66767c";
  c.fillText(text, 0, 0.5);
  c.lineWidth = 0.8;
  c.strokeStyle = "#66767c";
  c.strokeText(text, 0, 0.5);
  c.restore();

  // "signal connecting" pill
  fillRR(c, 928, 670, 141, 33, 16.5, "#1c3f5a");
  fillRR(c, 930, 672, 137, 29, 14.5, "#24516e");
  c.save();
  c.font = '900 25px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  const chars = ["信", "号", "连", "接"];
  chars.forEach((ch, i) => {
    const x = 956.5 + i * 28.6;
    c.lineWidth = 5;
    c.strokeStyle = "#1f466a";
    c.strokeText(ch, x, 688);
    c.fillStyle = "#58656b";
    c.fillText(ch, x, 688);
    c.lineWidth = 1.8;
    c.strokeStyle = "#58656b";
    c.strokeText(ch, x, 688);
  });
  c.restore();

  bolt(c, 680.5, 683);
  bolt(c, 1320, 683);
  return L;
}
