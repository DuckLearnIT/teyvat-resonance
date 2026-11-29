import { Layer } from "./layer";
import { band, glow, grain, poly } from "./draw";

export const TABLE_RECT = { x0: -300, y0: 940, x1: 2300, y1: 1500 };

/** Oxblood table top, its rounded front edge and the dark apron below. */
export function paintTable() {
  const L = new Layer(TABLE_RECT, 1);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = TABLE_RECT;

  band(c, x0, 940, x1 - x0, 191, "y", [
    [940, "#1d1a1a"],
    [1060, "#1e1c1a"],
    [1085, "#1e1c1a"],
    [1095, "#201c1b"],
    [1105, "#231c1c"],
    [1115, "#251b1c"],
    [1127, "#251a19"],
    [1130, "#2b1e1c"],
  ]);
  // contact shadows under the deck and speaker box
  glow(c, 1225, 1068, 680, 16, "rgba(0,0,0,1)", 0.35);
  glow(c, 365, 1096, 280, 10, "rgba(0,0,0,1)", 0.3);
  glow(c, 1880, 985, 180, 12, "rgba(0,0,0,1)", 0.3);

  // rounded front edge and the face below
  band(c, x0, 1129, x1 - x0, 371, "y", [
    [1129, "#2a1d1c"],
    [1133, "#352524"],
    [1136, "#322525"],
    [1139, "#2e2020"],
    [1142, "#2a1c1d"],
    [1160, "#291b1b"],
    [1164, "#251a1a"],
    [1168, "#211918"],
    [1176, "#1f1b1a"],
    [1300, "#1b1919"],
    [1500, "#161515"],
  ]);
  band(c, x0, 1129, x1 - x0, 371, "x", [
    [-300, "rgba(0,0,0,0.25)"],
    [300, "rgba(0,0,0,0.12)"],
    [800, "rgba(0,0,0,0)"],
  ]);
  // beyond the table's left end: the floor in shadow
  c.fillStyle = "#121a1b";
  poly(c, [
    [x0, 940],
    [150, 940],
    [150, 1060],
    [20, 1130],
    [20, 1500],
    [x0, 1500],
  ]);
  c.fill();
  grain(c, x0, y0, x1 - x0, y1 - y0, 0.07);
  return L;
}
