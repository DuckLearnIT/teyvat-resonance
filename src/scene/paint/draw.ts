/** Small Canvas2D toolkit used by the painters. All coordinates are reference px. */

export type Stop = [pos: number, color: string];
export type Ctx = CanvasRenderingContext2D;

/** Deterministic PRNG so the room paints identically on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Linear gradient from measured cross-section stops along one axis. */
export function profile(ctx: Ctx, axis: "x" | "y", stops: Stop[], at = 0) {
  const first = stops[0][0];
  const last = stops[stops.length - 1][0];
  const g =
    axis === "x"
      ? ctx.createLinearGradient(first, at, last, at)
      : ctx.createLinearGradient(at, first, at, last);
  const span = last - first || 1;
  for (const [pos, color] of stops)
    g.addColorStop(Math.min(1, Math.max(0, (pos - first) / span)), color);
  return g;
}

/** Fill a rect with a gradient built from profile stops. */
export function band(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  axis: "x" | "y",
  stops: Stop[],
) {
  ctx.fillStyle = profile(ctx, axis, stops);
  ctx.fillRect(x, y, w, h);
}

export function poly(ctx: Ctx, pts: [number, number][]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function fillRR(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
) {
  rrect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function circle(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function ring(
  ctx: Ctx,
  x: number,
  y: number,
  r0: number,
  r1: number,
  fill: string | CanvasGradient,
) {
  ctx.beginPath();
  ctx.arc(x, y, r1, 0, Math.PI * 2);
  ctx.arc(x, y, r0, 0, Math.PI * 2, true);
  ctx.fillStyle = fill;
  ctx.fill("evenodd");
}

export function line(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  width: number,
) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function radial(ctx: Ctx, x: number, y: number, r: number, stops: Stop[]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  return g;
}

/** Soft elliptical glow, used for baked light pools and shadows. */
export function glow(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

let grainTile: HTMLCanvasElement | null = null;

/** Overlay fine monochrome grain to break up flat fills, like the source render. */
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number, alpha = 0.06) {
  if (!grainTile) {
    grainTile = document.createElement("canvas");
    grainTile.width = grainTile.height = 128;
    const g = grainTile.getContext("2d")!;
    const img = g.createImageData(128, 128);
    const rand = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 110 + rand() * 36;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  const pattern = ctx.createPattern(grainTile, "repeat")!;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Hex color helpers. */
export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 255;
  const c = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, "0")}`;
}

export function shade(color: string, k: number) {
  return k >= 0 ? mix(color, "#ffffff", k) : mix(color, "#000000", -k);
}
