import { Vector3 } from "three";

/**
 * The room is authored against a 2000×1200 reference image. A fixed "base"
 * camera sits at the world origin looking down -Z, so every surface can be
 * placed by naming where it appears in the reference (px, py) and how far
 * from the camera it is (d). Textures are painted in the same pixel space and
 * projected back onto the geometry, which keeps the composition exact while
 * the live camera is free to drift for parallax.
 */
export const REF_W = 2000;
export const REF_H = 1200;
export const REF_ASPECT = REF_W / REF_H;
export const REF_FOV = 36;
export const FOCAL = REF_H / 2 / Math.tan((REF_FOV * Math.PI) / 360);

/** Camera distances of the main planes, in world units (≈ cm). */
export const DEPTH = {
  wall: 150,
  poster: 149.6,
  shelf: 132,
  tv: 100,
  bevelInner: 106,
  screen: 106.5,
  recess: 107,
  vcr: 89.1,
  vcrBack: 126,
  speakerBox: 86.2,
  woodSpeaker: 112.4,
  table: 80.2,
} as const;

/** Reference pixel + camera distance → world position. */
export function P(px: number, py: number, d: number): Vector3 {
  return new Vector3(((px - REF_W / 2) * d) / FOCAL, ((REF_H / 2 - py) * d) / FOCAL, -d);
}

/** World X for a reference column at distance d. */
export const wx = (px: number, d: number) => ((px - REF_W / 2) * d) / FOCAL;
/** World Y for a reference row at distance d. */
export const wy = (py: number, d: number) => ((REF_H / 2 - py) * d) / FOCAL;
