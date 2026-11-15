/**
 * Frame points (visual-city-shape task 10.1, Requirements 8.1, 8.2): the points the camera fits.
 * The 2D convex hull of the slab outline (and, in "roofs" mode, every roof vertex), emitted at the slab
 * bottom, the ground and, in "roofs" mode, MAX_HEIGHT.
 * Ring points are [x, z] in Scene_Space metres. Pure and deterministic.
 */
import type { Vec3 } from "../world";
import { DECK_BOTTOM_Y } from "./slab-mesh";
import { MAX_HEIGHT } from "./max-height";
import type { Point, Ring } from "./ring";

/** Andrew's monotone chain. Returns the hull counter-clockwise without repeated points. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = points
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .slice()
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const uniq = sorted.filter((p, i) => i === 0 || p[0] !== (sorted[i - 1] as Point)[0] || p[1] !== (sorted[i - 1] as Point)[1]);
  if (uniq.length < 3) return uniq;
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as Point, out[out.length - 1] as Point, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(uniq), ...build(uniq.slice().reverse())];
}

/**
 * Camera fit mode (visual-gothic-tracking task 4.2, Requirements 3.7, 3.8).
 * "slab": slab bottom and ground points only, so tall buildings may rise toward the top border.
 * "roofs": the old behaviour, with roof points at MAX_HEIGHT. Fallback if a readability test fails in "slab".
 */
export type CameraFitMode = "slab" | "roofs";
export const CAMERA_FIT_MODE: CameraFitMode = "slab";

/** Frame points for `outline` and the building rings (any winding). */
export function framePoints(
  outline: Ring,
  buildings: readonly { readonly ring: Ring }[] = [],
  mode: CameraFitMode = CAMERA_FIT_MODE,
): Vec3[] {
  const all: Point[] = [...outline];
  if (mode === "roofs") for (const b of buildings) all.push(...b.ring);
  const hull = convexHull(all);
  const out: Vec3[] = [];
  for (const [x, z] of hull) {
    out.push({ x, y: DECK_BOTTOM_Y, z }, { x, y: 0, z });
    if (mode === "roofs") out.push({ x, y: MAX_HEIGHT, z });
  }
  return out;
}
