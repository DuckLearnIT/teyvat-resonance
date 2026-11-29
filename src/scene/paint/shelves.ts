import { Layer } from "./layer";
import { band, fillRR, grain, line, poly, rng, shade, type Ctx } from "./draw";

export const SHELF_RECT = { x0: -200, y0: -300, x1: 520, y1: 1100 };

/** Image rows of the three shelf levels (top surface of each board). */
export const SHELF_ROWS = { top: 187, middle: 603, lower: 1000 };

export interface Tape {
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  paint: (c: Ctx, t: Tape) => void;
}

const W = (t: Tape) => t.x1 - t.x0;

/** Base spine with soft cylindrical shading and dark seams. */
function spine(c: Ctx, t: Tape, color: string) {
  band(c, t.x0, t.top, W(t), t.bottom - t.top, "x", [
    [t.x0, shade(color, -0.35)],
    [t.x0 + W(t) * 0.18, color],
    [t.x0 + W(t) * 0.7, color],
    [t.x1, shade(color, -0.3)],
  ]);
}

function seam(c: Ctx, t: Tape) {
  c.fillStyle = "rgba(6,10,12,0.55)";
  c.fillRect(t.x0 - 0.6, t.top, 1.2, t.bottom - t.top);
  // contact shadow at the foot of every tape
  band(c, t.x0, t.bottom - 10, W(t), 10, "y", [
    [t.bottom - 10, "rgba(0,0,0,0)"],
    [t.bottom, "rgba(0,0,0,0.35)"],
  ]);
}

function block(c: Ctx, t: Tape, y0: number, y1: number, color: string, inset = 0) {
  c.fillStyle = color;
  c.fillRect(t.x0 + inset, y0, W(t) - inset * 2, y1 - y0);
}

function barcode(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  const rand = rng(Math.round(x * 13 + y));
  c.fillStyle = color;
  for (let yy = y; yy < y + h; yy += 1.6 + rand() * 1.6) c.fillRect(x, yy, w, 0.8 + rand() * 0.9);
}

/** Vertical "printed text": short dashes that read as type at this size. */
function glyphs(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seed: number,
  step = 6,
) {
  const rand = rng(seed);
  c.fillStyle = color;
  for (let yy = y; yy < y + h - 2; yy += step) {
    const gw = w * (0.55 + rand() * 0.45);
    c.fillRect(x + (w - gw) / 2, yy, gw, step * 0.62);
    if (rand() > 0.55) c.fillRect(x + w * 0.2, yy + step * 0.3, w * 0.6, 1);
  }
}

function rainbow(c: Ctx, x: number, y: number, w: number, h: number) {
  const cols = ["#5a2a26", "#5a3e22", "#4f4a22", "#24452c", "#203b52", "#2e2a4f"];
  const sh = h / cols.length;
  cols.forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(x, y + i * sh, w, sh + 0.3);
  });
}

function diagStripes(
  c: Ctx,
  t: Tape,
  y0: number,
  y1: number,
  color: string,
  gap: number,
  width: number,
) {
  c.save();
  c.beginPath();
  c.rect(t.x0, y0, W(t), y1 - y0);
  c.clip();
  c.strokeStyle = color;
  c.lineWidth = width;
  for (let k = -W(t) * 2; k < y1 - y0 + W(t) * 2; k += gap) {
    c.beginPath();
    c.moveTo(t.x0 - 4, y0 + k);
    c.lineTo(t.x1 + 4, y0 + k - W(t) * 0.9);
    c.stroke();
  }
  c.restore();
}

// Top-row tapes end just above the frame; only tall (portrait) viewports reveal their tops.
const top = (x0: number, x1: number, paint: Tape["paint"]): Tape => ({
  x0,
  x1,
  top: -28,
  bottom: 187,
  paint,
});
const mid = (x0: number, x1: number, paint: Tape["paint"], height = 215): Tape => ({
  x0,
  x1,
  top: 603 - height,
  bottom: 603,
  paint,
});
const low = (x0: number, x1: number, paint: Tape["paint"], height = 215): Tape => ({
  x0,
  x1,
  top: 1000 - height,
  bottom: 1000,
  paint,
});

export const TAPES: Tape[] = [
  // ── top shelf ────────────────────────────────────────────────
  top(-60, 8, (c, t) => {
    spine(c, t, "#202135");
    block(c, t, 40, 52, "#4a2422", 2);
    block(c, t, 120, 132, "#22305a", 2);
  }),
  top(8, 31, (c, t) => {
    spine(c, t, "#48483a");
    block(c, t, -120, 18, "#383130");
    c.fillStyle = "#4d342a";
    c.fillRect(t.x0 + 4, 18, 4.5, 110);
    c.fillStyle = "#1f4446";
    c.fillRect(t.x0 + 12, 18, 4, 110);
    block(c, t, 128, 187, "#5a6465");
    glyphs(c, t.x0 + 6, -10, 12, 26, "#2b2f3a", 3, 5);
  }),
  top(31, 68, (c, t) => {
    spine(c, t, "#4c4523");
    block(c, t, -120, 30, "#2e3724");
    diagStripes(c, t, 0, 105, "rgba(30,26,10,0.6)", 16, 3);
    block(c, t, 150, 187, "#3e3a1f");
  }),
  top(68, 100, (c, t) => {
    spine(c, t, "#193f46");
    block(c, t, 60, 82, "#3e5b5c", 3);
    glyphs(c, t.x0 + 8, 64, 16, 15, "#1d3438", 5, 5);
    glyphs(c, t.x0 + 9, 150, 13, 28, "#456062", 6, 6);
  }),
  top(100, 140, (c, t) => {
    spine(c, t, "#566b68");
    block(c, t, -120, 30, "#22292b");
    block(c, t, 30, 76, "#242d57");
    barcode(c, t.x0 + 12, 140, 14, 34, "#24302e");
  }),
  top(140, 166, (c, t) => {
    spine(c, t, "#1e2a2c");
    block(c, t, -120, 4, "#2e2a26");
    rainbow(c, t.x0 + 3, 4, W(t) - 6, 30);
  }),
  top(166, 179, (c, t) => {
    spine(c, t, "#252447");
    c.fillStyle = "#284a2a";
    c.fillRect(t.x0 + 2, 70, W(t) - 4, 34);
    c.fillStyle = "#4c3a22";
    c.fillRect(t.x0 + 2, 104, W(t) - 4, 28);
  }),
  top(179, 206, (c, t) => {
    spine(c, t, "#556871");
    glyphs(c, t.x0 + 8, 22, 11, 112, "#33426a", 9, 11);
    block(c, t, 138, 187, "#2a3534");
    fillRR(c, t.x0 + 8, 146, 11, 14, 2, "#5d6f70");
  }),
  top(206, 234, (c, t) => {
    spine(c, t, "#273847");
    block(c, t, 76, 94, "#46596e", 3);
    glyphs(c, t.x0 + 8, 78, 12, 14, "#22304a", 13, 5);
    glyphs(c, t.x0 + 8, 150, 12, 30, "#46596e", 14, 6);
  }),
  top(234, 296, (c, t) => {
    // A tape box leaning against the row, showing its yellow cover.
    c.save();
    poly(c, [
      [t.x0 + 2, -120],
      [t.x1 - 6, -120],
      [t.x1, 187],
      [t.x0, 187],
    ]);
    c.clip();
    band(c, t.x0, -120, W(t), 307, "x", [
      [t.x0, "#2c3220"],
      [t.x0 + 8, "#3d3f20"],
      [t.x1 - 10, "#3a3b1f"],
      [t.x1, "#2a2f22"],
    ]);
    c.fillStyle = "rgba(16,22,16,0.85)";
    poly(c, [
      [244, 34],
      [270, 22],
      [296, 128],
      [296, 176],
      [280, 182],
      [256, 104],
    ]);
    c.fill();
    c.fillStyle = "rgba(70,66,30,0.9)";
    c.fillRect(262, 52, 9, 16);
    c.fillRect(272, 96, 8, 20);
    line(c, t.x1 - 8, -120, t.x1 - 2, 187, "rgba(12,18,16,0.8)", 3);
    c.restore();
  }),

  // ── middle shelf ─────────────────────────────────────────────
  mid(-60, 10, (c, t) => {
    spine(c, t, "#1f2615");
    diagStripes(c, t, 400, 600, "rgba(70,62,24,0.85)", 14, 5);
  }),
  mid(
    10,
    48,
    (c, t) => {
      // clear plastic case with a paper insert
      spine(c, t, "#2c3e4b");
      block(c, t, 400, 412, "#3a4a50", 1);
      c.fillStyle = "#596b6f";
      c.fillRect(t.x0 + 8, 400, 18, 145);
      c.fillStyle = "#6a3a36";
      c.fillRect(t.x0 + 8, 403, 18, 6);
      block(c, t, 548, 603, "#22262b", 2);
      c.fillStyle = "#3a2730";
      c.fillRect(t.x0 + 10, 560, 14, 26);
    },
    218,
  ),
  mid(
    48,
    80,
    (c, t) => {
      spine(c, t, "#1d2e57");
      block(c, t, 535, 603, "#2c2a27", 2);
      c.fillStyle = "#3a2a24";
      c.fillRect(t.x0 + 4, 545, 6, 50);
    },
    213,
  ),
  mid(80, 110, (c, t) => {
    spine(c, t, "#1b2526");
    block(c, t, 424, 430, "#2b3929", 3);
    c.fillStyle = "#586e6c";
    c.fillRect(t.x0 + 7, 438, 16, 140);
    block(c, t, 584, 590, "#2b3929", 5);
  }),
  mid(
    110,
    138,
    (c, t) => {
      spine(c, t, "#172526");
      c.fillStyle = "#4d2e2b";
      poly(c, [
        [t.x0 + 2, 392],
        [t.x1 - 2, 392],
        [(t.x0 + t.x1) / 2, 446],
      ]);
      c.fill();
      glyphs(c, t.x0 + 7, 528, 14, 34, "#3c4f50", 21, 9);
      c.fillStyle = "#3a2826";
      c.fillRect(t.x0 + 9, 586, 10, 6);
    },
    213,
  ),
  mid(
    138,
    169,
    (c, t) => {
      spine(c, t, "#3b4c4c");
      c.fillStyle = "#576968";
      c.fillRect(t.x0 + 4, 392, W(t) - 8, 210);
      rainbow(c, t.x0 + 5, 403, W(t) - 10, 24);
      block(c, t, 430, 436, "#2a3333", 5);
      block(c, t, 560, 568, "#1f2a2a", 4);
      block(c, t, 584, 600, "#22292a", 4);
    },
    213,
  ),
  mid(
    169,
    200,
    (c, t) => {
      spine(c, t, "#1e2c25");
      c.fillStyle = "#1b432c";
      c.fillRect(t.x0 + 5, 405, 4, 98);
      c.fillStyle = "#3e2524";
      c.fillRect(t.x0 + 12, 405, 4, 98);
      c.fillStyle = "#23403a";
      c.fillRect(t.x0 + 19, 405, 3, 98);
    },
    208,
  ),
  mid(
    200,
    238,
    (c, t) => {
      spine(c, t, "#4c3f22");
      block(c, t, 395, 446, "#1d2828");
      diagStripes(c, t, 446, 520, "rgba(72,60,30,0.95)", 10, 3);
      c.fillStyle = "#3a2a35";
      c.fillRect(t.x0 + 12, 588, 14, 5);
    },
    210,
  ),
  mid(
    238,
    266,
    (c, t) => {
      spine(c, t, "#4c5436");
      block(c, t, 398, 438, "#535f49", 3);
      c.fillStyle = "#1e2620";
      c.fillRect(t.x0 + 8, 410, 12, 22);
      c.fillStyle = "#525a4b";
      c.fillRect(t.x0 + 9, 445, 4, 110);
      c.fillRect(t.x0 + 15, 445, 4, 110);
      glyphs(c, t.x0 + 6, 560, 16, 36, "#3e4a40", 31, 7);
    },
    213,
  ),
  mid(
    266,
    296,
    (c, t) => {
      spine(c, t, "#1b2627");
      glyphs(c, t.x0 + 9, 405, 12, 12, "#3a4848", 33, 6);
      block(c, t, 530, 543, "#51554b", 3);
      block(c, t, 545, 556, "#402b38", 3);
      block(c, t, 558, 569, "#1f2a3f", 3);
      glyphs(c, t.x0 + 9, 585, 12, 10, "#3a4848", 34, 5);
    },
    211,
  ),
  mid(
    296,
    306,
    (c, t) => {
      spine(c, t, "#15243a");
      c.fillStyle = "#23402a";
      c.fillRect(t.x0 + 2, 480, W(t) - 4, 26);
    },
    210,
  ),
  mid(
    306,
    380,
    (c, _t) => {
      // a tape box turned three-quarters: cover strip on the left, framed art on the right
      c.save();
      poly(c, [
        [306, 395],
        [330, 390],
        [372, 400],
        [379, 410],
        [379, 603],
        [306, 603],
      ]);
      c.clip();
      band(c, 306, 390, 74, 213, "x", [
        [306, "#1d2929"],
        [312, "#263334"],
        [333, "#2c3b3d"],
        [336, "#334446"],
        [346, "#304041"],
        [372, "#2e3c3c"],
        [380, "#262f2a"],
      ]);
      band(c, 308, 470, 25, 130, "y", [
        [470, "#2a2622"],
        [520, "#352c27"],
        [600, "#3a2d24"],
      ]);
      band(c, 348, 412, 21, 180, "y", [
        [412, "#3a2a1e"],
        [470, "#2e231e"],
        [520, "#28211f"],
        [592, "#151c1e"],
      ]);
      c.fillStyle = "#4a3322";
      c.font = "700 22px Poppins, sans-serif";
      c.fillText("7", 312, 588);
      line(c, 334, 392, 334, 603, "rgba(110,130,130,0.4)", 1.6);
      c.restore();
    },
    213,
  ),

  // ── lower shelf (mostly hidden behind the speakers) ─────────
  low(
    -60,
    22,
    (c, t) => {
      spine(c, t, "#273333");
      c.fillStyle = "#3f4c5c";
      poly(c, [
        [-60, 830],
        [22, 812],
        [22, 870],
        [-60, 900],
      ]);
      c.fill();
      c.fillStyle = "#4e5e5f";
      c.fillRect(-10, 860, 26, 60);
    },
    205,
  ),
  low(
    22,
    56,
    (c, t) => {
      spine(c, t, "#4e5e5f");
      block(c, t, 795, 838, "#162223", 2);
      block(c, t, 846, 892, "#1e274f", 2);
      barcode(c, t.x0 + 10, 955, 14, 38, "#2a3434");
    },
    212,
  ),
  low(
    56,
    78,
    (c, t) => {
      spine(c, t, "#182427");
      rainbow(c, t.x0 + 3, 815, W(t) - 6, 24);
    },
    205,
  ),
  low(
    78,
    92,
    (c, t) => {
      spine(c, t, "#1d2e1d");
      c.fillStyle = "#24432a";
      c.fillRect(t.x0 + 2, 880, W(t) - 4, 40);
    },
    205,
  ),
  low(
    92,
    119,
    (c, t) => {
      spine(c, t, "#3a4351");
      c.fillStyle = "#4e5e62";
      c.fillRect(t.x0 + 4, 808, W(t) - 8, 130);
      glyphs(c, t.x0 + 7, 816, 13, 110, "#2a3a63", 41, 9);
      block(c, t, 940, 1000, "#222c2c", 2);
      fillRR(c, t.x0 + 9, 952, 9, 12, 2, "#4e5e62");
    },
    205,
  ),
  low(
    119,
    142,
    (c, t) => {
      spine(c, t, "#202d52");
    },
    212,
  ),
];

/** Painted fronts of the boards, standards and optionally every tape spine. */
export function paintShelves(includeTapes = true) {
  const L = new Layer(SHELF_RECT, 2);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = SHELF_RECT;
  c.fillStyle = "#111a1b";
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Lower board top surface, seen from above behind the bottom row of tapes.
  band(c, x0, 952, 505 - x0, 48, "y", [
    [952, "#0d1415"],
    [1000, "#162021"],
  ]);

  if (includeTapes) {
    for (const t of TAPES) {
      c.save();
      c.beginPath();
      c.rect(t.x0, t.top, W(t), t.bottom - t.top);
      c.clip();
      t.paint(c, t);
      seam(c, t);
      c.restore();
    }
  } else {
    // Subtle recessed shadow slots visible when a 3D tape is pulled from the shelf
    for (const t of TAPES) {
      c.fillStyle = "rgba(7, 12, 14, 0.78)";
      c.fillRect(t.x0 + 1, t.top + 4, Math.max(2, W(t) - 2), t.bottom - t.top - 4);
    }
  }
  // The tapes sit a little behind the board edge: soft shadow line above it.
  band(c, x0, 170, 300, 18, "y", [
    [170, "rgba(0,0,0,0)"],
    [187, "rgba(0,0,0,0.28)"],
  ]);

  // Board above the frame (seen from below when the view is tall).
  band(c, x0, -277, 437 - x0, 55, "y", [
    [-277, "#1f2e2e"],
    [-250, "#172626"],
    [-222, "#101819"],
  ]);
  c.fillStyle = "#0e1617";
  poly(c, [
    [x0, -222],
    [437, -222],
    [505, -123],
    [x0, -123],
  ]);
  c.fill();
  c.fillStyle = "#0f1819";
  poly(c, [
    [437, -277],
    [505, -172],
    [505, -123],
    [437, -222],
  ]);
  c.fill();

  // Top board: lit front edge, darker end face and underside.
  band(c, x0, 187, 437 - x0, 55, "y", [
    [187, "#1f2e2e"],
    [190, "#192828"],
    [215, "#172626"],
    [238, "#141f20"],
    [242, "#101819"],
  ]);
  band(c, x0, 242, 505 - x0, 46, "y", [
    [242, "#0e1617"],
    [262, "#111a1b"],
    [288, "#131d1f"],
  ]);
  c.fillStyle = "#0f1819";
  poly(c, [
    [437, 187],
    [505, 237],
    [505, 286],
    [437, 242],
  ]);
  c.fill();
  line(c, 437, 187.5, 505, 237.5, "rgba(70,96,96,0.35)", 1.2);

  // Middle board.
  band(c, x0, 600, 437 - x0, 58, "y", [
    [600, "#1e2b2b"],
    [605, "#1d2929"],
    [625, "#1a2526"],
    [650, "#162122"],
    [656, "#111a1b"],
  ]);
  c.fillStyle = "#0e1617";
  c.fillRect(437, 603, 68, 50);
  line(c, x0, 603.5, 437, 603.5, "rgba(90,120,120,0.35)", 1.4);

  // Lower board front edge and the plinth beneath it.
  band(c, x0, 1000, 505 - x0, 60, "y", [
    [1000, "#1a2526"],
    [1004, "#172223"],
    [1050, "#121b1c"],
    [1060, "#0e1516"],
  ]);
  band(c, x0, 1060, 505 - x0, 40, "y", [
    [1060, "#0f1718"],
    [1100, "#121a1b"],
  ]);

  grain(c, x0, y0, x1 - x0, y1 - y0, 0.08);
  return L;
}

/** Crops each of the 28 painted tape spines into its own standalone canvas for 3D motion. */
export function paintIndividualTapeCanvases(): HTMLCanvasElement[] {
  const full = paintShelves(true);
  const s = full.scale;
  return TAPES.map((t) => {
    const sx = Math.round((t.x0 - SHELF_RECT.x0) * s);
    const sy = Math.round((t.top - SHELF_RECT.y0) * s);
    const sw = Math.max(4, Math.round((t.x1 - t.x0) * s));
    const sh = Math.max(4, Math.round((t.bottom - t.top) * s));
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(full.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas;
  });
}
