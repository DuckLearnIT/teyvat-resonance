import { Layer } from "./layer";
import { band, circle, fillRR, grain, line, poly, ring, type Ctx, type Stop } from "./draw";

export const TV_RECT = { x0: 500, y0: 86, x1: 1662, y1: 836 };

/** Knob centres on the control panel (also used to place 3D knob caps). */
export const TV_KNOBS = [
  { x: 1538.5, y: 239.5, r: 42, angle: 0 },
  { x: 1537.5, y: 362.5, r: 42, angle: -0.72 },
];

type Pt = [number, number];
interface Band {
  from: number;
  to: number;
  /** Brightness factor along the side: [position, factor]. */
  f: [number, number][];
}
interface Side {
  clip: Pt[];
  axis: "x" | "y";
  stops: Stop[];
  along: [number, number];
  bands?: Band[];
}

function lerpStops(f: [number, number][], s: number) {
  if (s <= f[0][0]) return f[0][1];
  for (let i = 1; i < f.length; i++) {
    if (s <= f[i][0]) {
      const [a, fa] = f[i - 1];
      const [b, fb] = f[i];
      return fa + ((fb - fa) * (s - a)) / (b - a);
    }
  }
  return f[f.length - 1][1];
}

function scaleHex(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.min(255, Math.round(((n >> s) & 255) * k));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/**
 * Paints one side of a picture-frame-like structure: a measured cross-section
 * profile, modulated along the side so baked lighting can vary per band.
 */
function paintSide(c: Ctx, side: Side) {
  const { stops, axis, bands = [] } = side;
  const lo = Math.min(stops[0][0], stops[stops.length - 1][0]);
  const hi = Math.max(stops[0][0], stops[stops.length - 1][0]);
  c.save();
  poly(c, side.clip);
  c.clip();
  const step = 2;
  for (let s = side.along[0]; s < side.along[1]; s += step) {
    const g =
      axis === "x"
        ? c.createLinearGradient(stops[0][0], 0, stops[stops.length - 1][0], 0)
        : c.createLinearGradient(0, stops[0][0], 0, stops[stops.length - 1][0]);
    const span = stops[stops.length - 1][0] - stops[0][0];
    for (const [pos, color] of stops) {
      const b = bands.find(
        (bd) => pos >= Math.min(bd.from, bd.to) && pos <= Math.max(bd.from, bd.to),
      );
      const k = b ? lerpStops(b.f, s + step / 2) : 1;
      g.addColorStop(Math.min(1, Math.max(0, (pos - stops[0][0]) / span)), scaleHex(color, k));
    }
    c.fillStyle = g;
    if (axis === "x") c.fillRect(lo, s, hi - lo, step + 0.6);
    else c.fillRect(s, lo, step + 0.6, hi - lo);
  }
  c.restore();
}

// ── measured cross-sections (reference px → colour) ─────────────────────────
const OUTER_LEFT: Stop[] = [
  [505, "#1d2a2b"],
  [507, "#1f2b2b"],
  [510, "#212b28"],
  [513, "#222926"],
  [517, "#1f2829"],
  [522, "#1f2925"],
  [525, "#1d2625"],
  [527, "#1a2323"],
  [529, "#1c2828"],
  [531, "#1e3130"],
  [534, "#1e3834"],
  [537, "#223a37"],
  [539, "#283c39"],
  [541, "#253534"],
  [543, "#1a2828"],
  [546, "#142121"],
  [549, "#162323"],
];
const OUTER_TOP: Stop[] = [
  [92, "#35322a"],
  [93, "#2c2b27"],
  [95, "#252928"],
  [98, "#202727"],
  [101, "#1d2a2a"],
  [103, "#243534"],
  [105, "#334644"],
  [107, "#3d4f4c"],
  [109, "#3c4d49"],
  [111, "#2f403c"],
  [113, "#1e2e2b"],
  [115, "#162421"],
  [117, "#152220"],
  [120, "#192626"],
];
const OUTER_RIGHT: Stop[] = [
  [1656, "#28322d"],
  [1653, "#242c27"],
  [1650, "#262b25"],
  [1648, "#2d322c"],
  [1646, "#363730"],
  [1644, "#403c34"],
  [1641, "#403a31"],
  [1638, "#34362e"],
  [1636, "#242a26"],
  [1634, "#192423"],
  [1632, "#1a2a2b"],
  [1630, "#273738"],
  [1628, "#3f4a4b"],
  [1626, "#535a55"],
  [1624, "#5c6259"],
  [1622, "#585c52"],
  [1620, "#40463f"],
  [1618, "#1f2925"],
  [1616, "#111f1f"],
  [1614, "#162325"],
  [1612, "#1e292c"],
];
const OUTER_BOTTOM: Stop[] = [
  [828, "#151e1d"],
  [826, "#141e1d"],
  [822, "#17201f"],
  [818, "#1a2323"],
  [814, "#1a2325"],
  [811, "#1c2828"],
  [809, "#1f2f2e"],
  [806, "#1f3431"],
  [804, "#273736"],
  [802, "#2a3835"],
  [800, "#1e2a28"],
  [798, "#172321"],
  [795, "#15211f"],
  [793, "#192521"],
  [792, "#1a2524"],
];
const BEZEL_LEFT: Stop[] = [
  [549, "#162323"],
  [551, "#1c2a2a"],
  [554, "#202e2e"],
  [557, "#253333"],
  [561, "#283334"],
  [567, "#283334"],
  [571, "#273233"],
  [574, "#2b3335"],
  [576, "#373b3c"],
  [578, "#424444"],
  [580, "#4e4c4b"],
  [582, "#524c47"],
  [584, "#464039"],
  [586, "#3c3931"],
  [588, "#373632"],
  [591, "#333632"],
  [602, "#323431"],
  [606, "#2e332f"],
  [610, "#2b312d"],
  [613, "#28302b"],
  [616, "#212a2a"],
  [620, "#141e1d"],
  [628, "#0f1d1a"],
  [636, "#111f28"],
];
const BEZEL_TOP: Stop[] = [
  [120, "#202a2e"],
  [122, "#313c3d"],
  [125, "#394541"],
  [128, "#3a443e"],
  [134, "#3a4340"],
  [137, "#353f3c"],
  [140, "#2f3936"],
  [142, "#2b3431"],
  [144, "#252c2a"],
  [147, "#202825"],
  [151, "#1d2221"],
  [158, "#1c211f"],
  [161, "#1c2323"],
  [171, "#1b2222"],
  [175, "#192020"],
  [182, "#181f1f"],
  [186, "#161d1d"],
  [190, "#151c1c"],
  [194, "#122029"],
  [196, "#152a38"],
];
const BEZEL_RIGHT: Stop[] = [
  [1450, "#171f23"],
  [1447, "#152025"],
  [1444, "#1e2527"],
  [1442, "#303330"],
  [1440, "#4b4842"],
  [1438, "#5e544c"],
  [1435, "#655650"],
  [1431, "#675950"],
  [1428, "#635750"],
  [1426, "#5d524d"],
  [1424, "#4b4840"],
  [1422, "#3b3c37"],
  [1420, "#303734"],
  [1418, "#24302e"],
  [1416, "#1e2c2c"],
  [1414, "#1b2828"],
  [1410, "#192425"],
  [1404, "#1a2325"],
  [1396, "#192425"],
  [1388, "#1a2526"],
  [1384, "#192425"],
  [1380, "#162222"],
  [1376, "#121d1e"],
  [1370, "#101c1a"],
  [1364, "#0f1a1d"],
  [1360, "#0f212d"],
];
const BEZEL_BOTTOM: Stop[] = [
  [792, "#1a2524"],
  [790, "#1a2524"],
  [787, "#1c2826"],
  [784, "#1d2927"],
  [780, "#1e2a2a"],
  [775, "#1f2b2b"],
  [771, "#212c2d"],
  [769, "#1e292a"],
  [767, "#182525"],
  [764, "#162423"],
  [752, "#162423"],
  [749, "#192425"],
  [745, "#172323"],
  [741, "#162222"],
  [738, "#141f20"],
  [735, "#111c1e"],
  [733, "#111d23"],
  [731, "#1c2c36"],
];

function paintFrames(c: Ctx) {
  // Outer casing margin, raised trim and groove.
  const oTL: Pt[] = [
    [505, 92],
    [528, 102],
    [543, 114],
    [549, 120],
  ];
  const oTR: Pt[] = [
    [1656, 92],
    [1631, 102],
    [1616, 114],
    [1612, 120],
  ];
  const oBR: Pt[] = [
    [1656, 828],
    [1631, 808],
    [1616, 798],
    [1612, 792],
  ];
  const oBL: Pt[] = [
    [505, 828],
    [528, 808],
    [543, 798],
    [549, 792],
  ];
  const rev = (p: Pt[]) => [...p].reverse();

  paintSide(c, {
    clip: [...oTL, ...rev(oBL)],
    axis: "x",
    stops: OUTER_LEFT,
    along: [92, 828],
    bands: [
      {
        from: 505,
        to: 527,
        f: [
          [100, 1.28],
          [200, 1.18],
          [450, 1],
          [700, 0.86],
          [830, 0.8],
        ],
      },
      {
        from: 528,
        to: 549,
        f: [
          [100, 1.55],
          [200, 1.42],
          [450, 1],
          [700, 0.95],
          [830, 0.9],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...oTL, ...rev(oTR)],
    axis: "y",
    stops: OUTER_TOP,
    along: [505, 1656],
    bands: [
      {
        from: 92,
        to: 120,
        f: [
          [505, 1.3],
          [700, 1.17],
          [1000, 1],
          [1300, 0.84],
          [1540, 0.76],
          [1656, 0.8],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...oTR, ...rev(oBR)],
    axis: "x",
    stops: OUTER_RIGHT,
    along: [92, 828],
    bands: [
      {
        from: 1612,
        to: 1631,
        f: [
          [100, 0.78],
          [200, 0.8],
          [450, 1],
          [700, 0.76],
          [828, 0.7],
        ],
      },
      {
        from: 1632,
        to: 1656,
        f: [
          [100, 0.66],
          [200, 0.68],
          [450, 1],
          [700, 0.74],
          [828, 0.7],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...oBL, ...rev(oBR)],
    axis: "y",
    stops: OUTER_BOTTOM,
    along: [505, 1656],
    bands: [
      {
        from: 792,
        to: 811,
        f: [
          [505, 0.82],
          [700, 0.86],
          [1000, 1],
          [1540, 1.2],
          [1656, 1.1],
        ],
      },
    ],
  });

  // Screen bezel: rounded lip and the sloped inner bevel.
  const bTL: Pt[] = [
    [549, 120],
    [576, 143],
    [616, 190],
    [640, 210],
  ];
  const bTR: Pt[] = [
    [1443, 120],
    [1418, 143],
    [1380, 190],
    [1356, 210],
  ];
  const bBR: Pt[] = [
    [1443, 792],
    [1418, 767],
    [1380, 732],
    [1356, 716],
  ];
  const bBL: Pt[] = [
    [549, 792],
    [576, 767],
    [616, 732],
    [640, 716],
  ];
  paintSide(c, {
    clip: [...bTL, ...rev(bBL)],
    axis: "x",
    stops: BEZEL_LEFT,
    along: [120, 792],
    bands: [
      {
        from: 549,
        to: 575,
        f: [
          [120, 1.95],
          [160, 1.85],
          [200, 1.72],
          [450, 1],
          [700, 0.76],
          [792, 0.72],
        ],
      },
      {
        from: 576,
        to: 616,
        f: [
          [143, 0.62],
          [200, 0.68],
          [330, 0.86],
          [450, 1],
          [560, 0.9],
          [700, 0.72],
          [767, 0.7],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...bTL, ...rev(bTR)],
    axis: "y",
    stops: BEZEL_TOP,
    along: [549, 1443],
    bands: [
      {
        from: 120,
        to: 143,
        f: [
          [549, 1.85],
          [620, 1.75],
          [700, 1.62],
          [850, 1.3],
          [1000, 1],
          [1300, 0.8],
          [1443, 0.78],
        ],
      },
      {
        from: 144,
        to: 190,
        f: [
          [549, 0.95],
          [700, 0.96],
          [1000, 1],
          [1300, 0.86],
          [1443, 0.85],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...bTR, ...rev(bBR)],
    axis: "x",
    stops: BEZEL_RIGHT,
    along: [120, 792],
    bands: [
      {
        from: 1418,
        to: 1442,
        f: [
          [120, 0.5],
          [200, 0.55],
          [330, 0.8],
          [450, 1],
          [560, 0.85],
          [700, 0.62],
          [792, 0.58],
        ],
      },
      {
        from: 1380,
        to: 1417,
        f: [
          [143, 1],
          [450, 1],
          [700, 0.86],
          [767, 0.84],
        ],
      },
    ],
  });
  paintSide(c, {
    clip: [...bBL, ...rev(bBR)],
    axis: "y",
    stops: BEZEL_BOTTOM,
    along: [549, 1443],
    bands: [
      {
        from: 767,
        to: 792,
        f: [
          [549, 0.82],
          [700, 0.86],
          [1000, 1],
          [1300, 1.2],
          [1443, 1.22],
        ],
      },
      {
        from: 733,
        to: 766,
        f: [
          [549, 1.1],
          [700, 1.1],
          [1000, 1],
          [1300, 0.92],
          [1443, 0.9],
        ],
      },
    ],
  });

  // Specular glints along the mitred bevel corners.
  c.lineCap = "round";
  line(c, 579, 151, 621, 189, "rgba(92,90,82,0.9)", 2.2);
  line(c, 579, 761, 618, 734, "rgba(84,92,86,0.85)", 2.2);
  line(c, 1369, 737, 1416, 766, "rgba(80,96,98,0.8)", 2.2);
  // Rounded outer corners of the lip.
  for (const [x, y] of [
    [549, 120],
    [1443, 120],
    [549, 792],
    [1443, 792],
  ] as Pt[]) {
    c.fillStyle = "rgba(14,22,22,0.6)";
    c.beginPath();
    c.arc(x, y, 3, 0, Math.PI * 2);
    c.fill();
  }
}

function knob(c: Ctx, x: number, y: number, r: number, angle: number, includeGrip = true) {
  // drop shadow onto the plate
  circle(c, x + 2, y + 3, r + 2, "rgba(6,12,12,0.55)");
  // outer rim catching light from the upper left
  const rim = c.createLinearGradient(x - r, y - r, x + r, y + r);
  rim.addColorStop(0, "#46524f");
  rim.addColorStop(0.45, "#33403e");
  rim.addColorStop(1, "#1a2627");
  circle(c, x, y, r, rim);
  ring(c, x, y, r - 7, r - 2, "rgba(18,30,30,0.55)");
  const face = c.createLinearGradient(x - r, y, x + r, y);
  face.addColorStop(0, "#2b3f3d");
  face.addColorStop(0.35, "#2a3e3c");
  face.addColorStop(1, "#1d3332");
  circle(c, x, y, r - 9, face);
  // crescent highlight inside the left of the cap
  c.save();
  c.beginPath();
  c.arc(x, y, r - 11, 0, Math.PI * 2);
  c.clip();
  circle(c, x - 8, y + 2, r - 18, "rgba(84,98,90,0.55)");
  circle(c, x - 1, y + 2, r - 18, "#22383a");
  c.restore();
  if (!includeGrip) return;
  // the grip bar
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  fillRR(c, -7, -r + 1, 9, r * 2 - 2, 3, "#152324");
  fillRR(c, 1, -r + 1, 9, r * 2 - 2, 3, "#3a4c49");
  fillRR(c, 3, -r + 4, 4, r * 2 - 8, 2, "rgba(96,114,108,0.55)");
  c.restore();
}

function paintPanel(c: Ctx, omitDynamicControls = false) {
  // panel frame
  band(c, 1450, 114, 162, 680, "x", [
    [1450, "#141f22"],
    [1454, "#1b2525"],
    [1460, "#212a2a"],
    [1468, "#222b2b"],
    [1600, "#1f2826"],
    [1608, "#1b2524"],
    [1612, "#172221"],
  ]);
  band(c, 1450, 114, 162, 26, "y", [
    [114, "#131e1f"],
    [126, "#172324"],
    [138, "#192425"],
  ]);

  // raised plate holding the knobs and speaker slot
  band(c, 1470, 139, 133, 388, "y", [
    [148, "#1b2524"],
    [200, "#222c2b"],
    [240, "#272f2a"],
    [252, "#303330"],
    [300, "#2e332d"],
    [340, "#363634"],
    [360, "#2f3432"],
    [376, "#353a34"],
    [388, "#3d3d39"],
    [412, "#423e3b"],
    [424, "#3a3b38"],
    [526, "#333634"],
  ]);
  c.strokeStyle = "rgba(52,66,66,0.95)";
  c.lineWidth = 3;
  c.strokeRect(1472.5, 141.5, 127, 382);
  c.strokeStyle = "rgba(64,80,80,0.6)";
  c.lineWidth = 1.2;
  line(c, 1472, 141, 1600, 141, "rgba(70,88,88,0.75)", 1.4);

  for (const k of TV_KNOBS) knob(c, k.x, k.y, k.r, k.angle, !omitDynamicControls);

  // speaker slot
  fillRR(c, 1481, 427, 113, 94, 2, "#152021");
  for (let y = 433; y < 518; y += 11.2) {
    c.fillStyle = "rgba(30,42,42,0.7)";
    c.fillRect(1484, y, 107, 2.4);
    c.fillStyle = "rgba(6,12,12,0.45)";
    c.fillRect(1484, y + 2.4, 107, 3);
  }
  line(c, 1481, 521.5, 1594, 521.5, "rgba(56,68,66,0.9)", 2);

  // lower section with the scale, fader and RGB pilots
  const lower = c.createLinearGradient(0, 528, 0, 792);
  lower.addColorStop(0, "#2c3130");
  lower.addColorStop(0.3, "#2b302f");
  lower.addColorStop(0.7, "#252d2c");
  lower.addColorStop(1, "#202a29");
  c.fillStyle = lower;
  c.fillRect(1454, 528, 154, 262);
  line(c, 1454, 528.5, 1608, 528.5, "rgba(70,82,80,0.7)", 1.5);

  for (let k = 0; k <= 20; k++) {
    const y = 557 + k * 10;
    const long = k % 5 === 0;
    c.fillStyle = long ? "#4e5756" : "#465050";
    c.fillRect(long ? 1472 : 1492, y - 1.6, long ? 56 : 36, 3.2);
  }
  // fader slot
  fillRR(c, 1538, 549, 19, 215, 4, "#0f191a");
  line(c, 1556, 552, 1556, 760, "rgba(48,58,56,0.8)", 1.4);
  if (!omitDynamicControls) {
    // fader cap
    const cap = c.createLinearGradient(0, 572, 0, 621);
    cap.addColorStop(0, "#a8948a");
    cap.addColorStop(0.18, "#9c867c");
    cap.addColorStop(0.55, "#85736c");
    cap.addColorStop(0.9, "#766660");
    cap.addColorStop(1, "#4a443e");
    fillRR(c, 1537.5, 572.5, 25, 48, 6, cap);
    fillRR(c, 1540, 575, 8, 42, 4, "rgba(160,140,128,0.35)");
  }
  // RGB pilots
  const pilot = (y0: number, y1: number, base: string, core: string) => {
    fillRR(c, 1573, y0, 16, y1 - y0, 7, "#141b1c");
    fillRR(c, 1575, y0 + 2, 12, y1 - y0 - 4, 6, base);
    fillRR(c, 1578.5, y0 + 6, 5, y1 - y0 - 12, 3, core);
    line(c, 1577, y0 + 4, 1585, y0 + 4, "rgba(140,140,130,0.35)", 1.4);
  };
  pilot(561, 621, "#3a1614", "#5e1a15");
  pilot(631, 692, "#12261b", "#1c4429");
  pilot(697, 763, "#121b2a", "#1d2b56");

  // bottom frame lip
  band(c, 1450, 786, 162, 8, "y", [
    [786, "#1b2627"],
    [792, "#162222"],
  ]);
  // groove between bezel and panel
  band(c, 1442, 114, 9, 680, "x", [
    [1442, "#303330"],
    [1444, "#1e2527"],
    [1446, "#152025"],
    [1450, "#171f23"],
  ]);
}

/** Everything on the TV's front: casing, trim, bezel and control panel. */
export function paintTv(omitDynamicControls = false) {
  const L = new Layer(TV_RECT, 2);
  const c = L.ctx;
  c.fillStyle = "#1a2424";
  c.fillRect(TV_RECT.x0, TV_RECT.y0, TV_RECT.x1 - TV_RECT.x0, TV_RECT.y1 - TV_RECT.y0);
  paintFrames(c);
  paintPanel(c, omitDynamicControls);
  grain(c, TV_RECT.x0, TV_RECT.y0, TV_RECT.x1 - TV_RECT.x0, TV_RECT.y1 - TV_RECT.y0, 0.06);
  return L;
}

/** Standalone rotatable knob grip bar texture (transparent outside the bar). */
export function paintKnobGripCanvas(r = 42): HTMLCanvasElement {
  const scale = 2;
  const size = Math.round(r * 2 * scale);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  c.translate(r, r);
  fillRR(c, -7, -r + 1, 9, r * 2 - 2, 3, "#152324");
  fillRR(c, 1, -r + 1, 9, r * 2 - 2, 3, "#3a4c49");
  fillRR(c, 3, -r + 4, 4, r * 2 - 8, 2, "rgba(116,138,132,0.72)");
  return canvas;
}

/** Standalone movable fader cap texture for the TV vertical volume slider. */
export function paintFaderCapCanvas(): HTMLCanvasElement {
  const scale = 2;
  const w = 28;
  const h = 52;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  const cap = c.createLinearGradient(0, 2, 0, 50);
  cap.addColorStop(0, "#b5a095");
  cap.addColorStop(0.18, "#9c867c");
  cap.addColorStop(0.55, "#85736c");
  cap.addColorStop(0.9, "#766660");
  cap.addColorStop(1, "#4a443e");
  fillRR(c, 1.5, 2, 25, 48, 6, cap);
  fillRR(c, 4, 4.5, 8, 42, 4, "rgba(175,155,142,0.4)");
  return canvas;
}
