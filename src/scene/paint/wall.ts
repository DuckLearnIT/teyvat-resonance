import { Layer } from "./layer";
import { band, glow, grain, line, poly, rng } from "./draw";

export const WALL_RECT = { x0: -400, y0: -900, x1: 2400, y1: 1300 };

/** Navy tiled wall plus the shelf standards that are fixed to it. */
export function paintWall() {
  const L = new Layer(WALL_RECT, 0.75);
  const c = L.ctx;
  const { x0, y0, x1, y1 } = WALL_RECT;

  // Shelf side: a muted teal-grey that darkens towards the floor.
  band(c, x0, y0, x1 - x0, y1 - y0, "y", [
    [-900, "#1c2a31"],
    [0, "#1b282e"],
    [300, "#19262a"],
    [600, "#172327"],
    [800, "#152023"],
    [1050, "#121b1e"],
    [1300, "#10181b"],
  ]);

  // Tiles: ~60px squares with soft grout, each tile slightly different.
  // Only the shelf side reads as tiled; the right wall is smooth navy.
  c.save();
  c.beginPath();
  c.rect(x0, y0, 1460 - x0, y1 - y0);
  c.clip();

  // Tiles: ~60px squares with dark grout, each tile slightly different.
  const tw = 60.2;
  const th = 59;
  const ox = 295;
  const oy = 30;
  const rand = rng(11);
  const i0 = Math.floor((x0 - ox) / tw) - 1;
  const i1 = Math.ceil((x1 - ox) / tw) + 1;
  const j0 = Math.floor((y0 - oy) / th) - 1;
  const j1 = Math.ceil((y1 - oy) / th) + 1;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = ox + i * tw;
      const y = oy + j * th;
      const v = rand();
      c.fillStyle =
        v > 0.5 ? `rgba(120,160,190,${(v - 0.5) * 0.045})` : `rgba(0,0,0,${(0.5 - v) * 0.05})`;
      c.fillRect(x + 1.5, y + 1.5, tw - 3, th - 3);
      // faint glaze highlight along the upper edge of each tile
      c.fillStyle = "rgba(140,180,200,0.03)";
      c.fillRect(x + 2, y + 2, tw - 4, 2);
    }
  }
  c.fillStyle = "rgba(4,10,14,0.17)";
  for (let i = i0; i <= i1; i++) c.fillRect(ox + i * tw - 1.6, y0, 3.2, y1 - y0);
  for (let j = j0; j <= j1; j++) c.fillRect(x0, oy + j * th - 1.6, x1 - x0, 3.2);
  c.restore();

  // Right of the TV: deeper navy paint.
  c.save();
  c.beginPath();
  c.rect(1400, y0, x1 - 1400, y1 - y0);
  c.clip();
  band(c, 1400, y0, x1 - 1400, y1 - y0, "y", [
    [-900, "#182c36"],
    [0, "#172a33"],
    [300, "#172932"],
    [470, "#16272f"],
    [530, "#172832"],
    [600, "#172a33"],
    [900, "#132228"],
    [1300, "#0f191d"],
  ]);
  c.restore();

  // Soft occlusion under the shelf boards and behind the TV / VCR stack.
  band(c, x0, 280, 960, 150, "y", [
    [280, "rgba(0,0,0,0.42)"],
    [312, "rgba(0,0,0,0.22)"],
    [430, "rgba(0,0,0,0)"],
  ]);
  band(c, x0, 655, 960, 140, "y", [
    [655, "rgba(0,0,0,0.32)"],
    [795, "rgba(0,0,0,0)"],
  ]);
  glow(c, 1000, 520, 640, 480, "rgba(0,0,0,1)", 0.14);

  // Shelf standards and braces.
  c.fillStyle = "#0f1819";
  c.fillRect(189, 280, 12, 120);
  c.fillRect(190, 652, 13, 140);
  c.fillStyle = "#121b1d";
  c.fillRect(x0, 655, 506 - x0, 18);
  c.save();
  c.fillStyle = "rgba(10,18,20,0.92)";
  poly(c, [
    [180, 312],
    [192, 318],
    [146, 392],
    [128, 392],
  ]);
  c.fill();
  poly(c, [
    [172, 668],
    [188, 674],
    [138, 778],
    [120, 778],
  ]);
  c.fill();
  c.restore();
  line(c, 186, 676, 139, 774, "rgba(120,150,150,0.20)", 1.5);
  line(c, -4, 338, 34, 390, "rgba(120,150,150,0.45)", 2.2);

  grain(c, x0, y0, x1 - x0, y1 - y0, 0.07);
  return L;
}
