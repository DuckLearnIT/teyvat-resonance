import { Layer } from "./layer";
import { band, circle, fillRR, glow, grain, line, poly, radial, ring, rng, type Ctx } from "./draw";

export const BOX_RECT = { x0: 110, y0: 740, x1: 630, y1: 1100 };
export const WOOD_RECT = { x0: 1630, y0: 500, x1: 2080, y1: 1000 };

function driver(c: Ctx, x: number, y: number) {
  // rubber surround with a softly lit upper lip
  circle(c, x, y, 84, "rgba(8,14,14,0.55)");
  const sur = c.createLinearGradient(x, y - 84, x, y + 84);
  sur.addColorStop(0, "#162122");
  sur.addColorStop(0.2, "#121c1d");
  sur.addColorStop(1, "#121b1c");
  circle(c, x, y, 81, sur);
  // textured upper lip of the rubber surround
  const rand = rng(Math.round(x));
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * (0.18 + rand() * 0.64);
    const rr = 66 + rand() * 12;
    circle(
      c,
      x + Math.cos(a) * rr,
      y + Math.sin(a) * rr,
      1.2 + rand() * 1.6,
      "rgba(60,76,76,0.22)",
    );
  }
  // grey roll surround: only its outer shoulder catches the light
  ring(c, x, y, 38, 60, "#1a2829");
  const ann = c.createLinearGradient(x - 30, y - 60, x + 20, y + 60);
  ann.addColorStop(0, "#26393a");
  ann.addColorStop(0.45, "#253738");
  ann.addColorStop(0.78, "#384747");
  ann.addColorStop(1, "#455454");
  ring(c, x, y, 47, 59, ann);
  ring(c, x, y, 45, 48, "rgba(26,40,41,0.6)");
  ring(c, x, y, 57.5, 60, "rgba(10,18,18,0.45)");
  ring(c, x, y, 38, 40, "rgba(10,18,18,0.5)");
  // cone with a dome highlight
  circle(
    c,
    x,
    y,
    38,
    radial(c, x + 6, y - 8, 40, [
      [0, "#172223"],
      [0.6, "#131e1f"],
      [1, "#101a1b"],
    ]),
  );
  c.save();
  c.beginPath();
  c.arc(x, y, 36, 0, Math.PI * 2);
  c.clip();
  c.save();
  c.translate(x + 9, y - 21);
  c.rotate(0.45);
  glow(c, 0, 0, 15, 4.5, "rgba(120,140,140,1)", 0.32);
  c.restore();
  glow(c, x - 10, y + 24, 14, 4, "rgba(90,110,110,1)", 0.12);
  c.restore();
  // fixing screws
  for (const [dx, dy] of [
    [-65, -55],
    [65, -55],
    [-65, 55],
    [65, 55],
  ]) {
    circle(c, x + dx, y + dy, 6.5, "#121c1c");
    circle(c, x + dx, y + dy, 5.5, "#1e2c2b");
    circle(c, x + dx - 1, y + dy - 1.5, 2.6, "rgba(70,90,88,0.6)");
  }
}

/** Twin-driver speaker box at the left plus the tape box resting on it. */
export function paintSpeakerBox(omitFlatTapeBox = false) {
  const L = new Layer(BOX_RECT, 2);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = BOX_RECT;
  c.fillStyle = "#121b1c";
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  // shadowy shelf contents behind the flat box
  band(c, 110, 740, 520, 60, "y", [
    [740, "#121b1d"],
    [800, "#0f1718"],
  ]);
  c.fillStyle = "#2b3a3c";
  poly(c, [
    [168, 778],
    [262, 773],
    [262, 783],
    [168, 789],
  ]);
  c.fill();
  c.fillStyle = "#334244";
  c.fillRect(173, 776, 30, 9);
  c.fillStyle = "#26333a";
  poly(c, [
    [300, 781],
    [500, 776],
    [500, 786],
    [300, 788],
  ]);
  c.fill();

  // box top surface
  band(c, 120, 800, 500, 64, "y", [
    [800, "#151f1f"],
    [826, "#182222"],
    [850, "#1a2423"],
    [858, "#1b2625"],
    [861, "#1c2826"],
    [863.5, "#243130"],
    [866, "#182322"],
  ]);

  // front panel
  band(c, 128, 864, 478, 230, "y", [
    [864, "#172322"],
    [870, "#152021"],
    [900, "#141f20"],
    [1060, "#131d1e"],
    [1084, "#141e1f"],
    [1088, "#1f2827"],
    [1093, "#192021"],
  ]);
  band(c, 128, 864, 16, 230, "x", [
    [128, "#1e2a2a"],
    [132, "#1d2927"],
    [137, "#172321"],
    [144, "#141f20"],
  ]);
  band(c, 590, 864, 16, 230, "x", [
    [590, "#141f20"],
    [597, "#162222"],
    [602, "#1a2526"],
    [606, "#162423"],
  ]);
  driver(c, 255, 975);
  driver(c, 478, 975);

  if (!omitFlatTapeBox) {
    drawFlatTapeBoxArt(c);
  } else {
    // Soft resting contact shadow on the speaker top when tape box is separate 3D mesh
    band(c, 148, 838, 355, 14, "y", [
      [838, "rgba(0,0,0,0.42)"],
      [852, "rgba(0,0,0,0)"],
    ]);
  }

  grain(c, x0, y0, x1 - x0, y1 - y0, 0.07);
  return L;
}

function drawFlatTapeBoxArt(c: Ctx) {
  band(c, 148, 786, 330, 30, "y", [
    [786, "#2a2519"],
    [800, "#2c261b"],
    [815, "#2e2a1d"],
  ]);
  band(c, 148, 815, 322, 33, "y", [
    [815, "#36412f"],
    [822, "#323d2c"],
    [846, "#2c3728"],
  ]);
  c.fillStyle = "#3a331d";
  c.fillRect(284, 815, 42, 33);
  c.fillStyle = "#283327";
  poly(c, [
    [470, 815],
    [478, 800],
    [507, 786],
    [507, 832],
    [480, 848],
    [470, 848],
  ]);
  c.fill();
  line(c, 148, 815.5, 470, 815.5, "rgba(90,100,72,0.55)", 1.3);
  c.fillStyle = "#4a2028";
  poly(c, [
    [360, 832],
    [389, 829],
    [386, 834],
    [357, 837],
  ]);
  c.fill();
  c.fillStyle = "#23255a";
  poly(c, [
    [357, 837],
    [386, 834],
    [383, 839],
    [354, 842],
  ]);
  c.fill();
  band(c, 148, 846, 360, 6, "y", [
    [846, "rgba(0,0,0,0.45)"],
    [852, "rgba(0,0,0,0)"],
  ]);
}

export const FLAT_TAPE_RECT = { x0: 148, y0: 786, x1: 507, y1: 850 };

/** Standalone cropped canvas for the 3D movable speaker-top VHS Mix Box. */
export function paintFlatTapeBoxCanvas(): HTMLCanvasElement {
  const L = new Layer(FLAT_TAPE_RECT, 2);
  drawFlatTapeBoxArt(L.ctx);
  grain(
    L.ctx,
    FLAT_TAPE_RECT.x0,
    FLAT_TAPE_RECT.y0,
    FLAT_TAPE_RECT.x1 - FLAT_TAPE_RECT.x0,
    FLAT_TAPE_RECT.y1 - FLAT_TAPE_RECT.y0,
    0.05,
  );
  return L.canvas;
}

/** Wooden three-way speaker to the right of the TV and the dark unit beside it. */
export function paintWoodSpeaker() {
  const L = new Layer(WOOD_RECT, 2);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = WOOD_RECT;
  c.fillStyle = "#1a1f1a";
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  // side panel in shade
  band(c, 1640, 527, 56, 460, "y", [
    [527, "#22241c"],
    [600, "#1e1f1a"],
    [760, "#1b1e19"],
    [800, "#172223"],
    [990, "#151c1c"],
  ]);

  // veneer front
  band(c, 1695, 527, 256, 460, "x", [
    [1695, "#2b2a1c"],
    [1700, "#332f20"],
    [1710, "#373223"],
    [1760, "#343123"],
    [1800, "#312e21"],
    [1900, "#2f2d20"],
    [1946, "#2b281d"],
    [1951, "#1d231d"],
  ]);
  band(c, 1695, 527, 256, 460, "y", [
    [527, "rgba(0,0,0,0)"],
    [700, "rgba(0,0,0,0.04)"],
    [880, "rgba(0,0,0,0.22)"],
    [985, "rgba(0,0,0,0.32)"],
  ]);
  const rand = rng(5);
  for (let i = 0; i < 70; i++) {
    const gx = 1697 + rand() * 252;
    c.fillStyle = rand() > 0.5 ? "rgba(70,50,28,0.10)" : "rgba(10,8,4,0.10)";
    c.fillRect(gx, 527, 0.6 + rand() * 1.4, 460);
  }
  line(c, 1695, 528.5, 1951, 528.5, "rgba(70,64,44,0.55)", 2);

  // tweeter
  circle(c, 1858, 603, 41, "#1a2122");
  ring(c, 1858, 603, 37, 41, "rgba(48,58,58,0.55)");
  circle(
    c,
    1858,
    603,
    33,
    radial(c, 1858, 600, 34, [
      [0, "#2b3537"],
      [0.35, "#1f2a2b"],
      [1, "#1b2426"],
    ]),
  );
  circle(
    c,
    1858,
    600,
    9,
    radial(c, 1857, 598, 10, [
      [0, "#4d5859"],
      [1, "#2f393a"],
    ]),
  );
  // midrange in a rounded square plate
  fillRR(c, 1814, 651, 89, 90, 20, "#161f20");
  fillRR(c, 1816, 653, 85, 86, 18, "#1d2829");
  circle(
    c,
    1858.5,
    696,
    31,
    radial(c, 1858, 690, 32, [
      [0, "#262f31"],
      [1, "#1d2627"],
    ]),
  );
  ring(c, 1858.5, 696, 30, 33, "rgba(10,16,16,0.6)");
  // woofer (mostly hidden behind the deck)
  circle(c, 1831, 845, 95, "#151f1f");
  ring(c, 1831, 845, 88, 95, "rgba(40,52,52,0.5)");
  const cone = c.createLinearGradient(1831, 765, 1831, 925);
  cone.addColorStop(0, "#2f3b3a");
  cone.addColorStop(0.25, "#374341");
  cone.addColorStop(1, "#303c3a");
  ring(c, 1831, 845, 46, 76, cone);
  circle(c, 1831, 845, 46, "#111a1b");
  // trim details
  fillRR(c, 1728, 565, 30, 15, 2, "#593020");
  circle(c, 1721.5, 548, 5, "#2d3029");
  circle(c, 1773, 578, 6.5, "#1c2c2d");
  circle(c, 1773, 606, 5.5, "#252e2e");
  circle(c, 1920, 548, 5, "#262d2c");

  // dark cabinet at the far right
  band(c, 1951, 594, 130, 400, "y", [
    [594, "#1a292f"],
    [598, "#121d1e"],
    [690, "#111a1b"],
    [700, "#161e20"],
    [712, "#141e1d"],
    [990, "#121b1a"],
  ]);
  grain(c, x0, y0, x1 - x0, y1 - y0, 0.07);
  return L;
}
