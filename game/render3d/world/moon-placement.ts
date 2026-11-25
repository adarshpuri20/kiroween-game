// Moon placement (characters-feel-world task 17.3, V.2). Pure: no Three.js, no I/O, no Math.random.
// The painted moon is a screen-anchored billboard: its centre and size are CSS pixels, chosen once per camera fit so
// the disc is fully on screen and clear of the map, the castle and every HUD box. Same canvas and same maze give the
// same answer (a fixed 8 px grid search with a fixed tie-break).
//
// Rule: the disc is MOON_SIZE_RATIO times the old moon's on-screen diameter (the 5.3 sphere, radius 16 m at
// MOON_POSITION). Among the grid centres where the disc keeps MOON_PAD_PX from the viewport edge, from every HUD box and
// from the convex hulls of the slab and castle (taken over the camera and all ten idle-drift variants), the best is the
// one with the most clearance up to the glow's reach; ties go to the highest, then the rightmost. If no centre fits
// at 3x, the ratio steps down by 0.25 (never below 1); with none at all the moon is not shown.
import { badgeRect, castleCardRect, hudRects, introPromptRect, type CanvasSize, type Rect } from "../../render/layout";
import { FACE_EDGES, faceCardRect } from "../../ui/face-pop/face-pop-placement";
import { driftVariants, projectToCanvas, type CameraPose, type PixelPoint } from "../camera";
import type { Vec3 } from "../world";
import { SURROUND_MAX_HEIGHT_M, SURROUND_REACH_M } from "../city/surroundings";

/** Radius of the old sphere moon in metres (moon-sphere.ts MOON_RADIUS). */
export const OLD_MOON_RADIUS_M = 16;
export const MOON_SIZE_RATIO = 3;
export const MOON_RATIO_STEP = 0.25;
/** Floor of the per-viewport shrink (Forest, 2026-11-24, finding A). */
export const MOON_MIN_RATIO = 2;
/** Billboard quad half-size over the disc radius: the glow reaches this far (violet to magenta falloff). */
export const MOON_GLOW_RATIO = 1.55;
/** Smallest gap (px) between the disc and anything it must not cover. */
export const MOON_PAD_PX = 6;
const GRID_PX = 8;

export type MoonPlacement = { cx: number; cy: number; diameter: number; ratio: number };

/** Worst-case HUD boxes (CSS px) the moon keeps clear of: rows, badge, banner, prompt, castle card, face cards, attribution. */
export function hudBoxes(canvas: CanvasSize): Rect[] {
  const h = hudRects(canvas);
  const w = canvas.width;
  return [
    h.score, h.highScore, h.stageName, h.timers, h.lives, badgeRect(canvas), introPromptRect(canvas), castleCardRect(canvas),
    { x: w * 0.2, y: 72, width: w * 0.6, height: 6 + 6 + 2 + 2 + 24 }, // announcer banner at its max width, one line
    { x: w - 12 - (15 * 14 * 0.65 + 100), y: canvas.height - 12 - 20, width: 15 * 14 * 0.65 + 100, height: 20 }, // attribution
    ...FACE_EDGES.map((e) => faceCardRect(e, canvas)),
  ];
}

/** On-screen diameter (px) of the old sphere moon at `moonWorld` for this pose. 0 when it is behind the camera. */
export function oldMoonDiameterPx(pose: CameraPose, canvas: CanvasSize, moonWorld: Vec3): number {
  const f = { x: pose.target.x - pose.position.x, y: pose.target.y - pose.position.y, z: pose.target.z - pose.position.z };
  const fl = Math.hypot(f.x, f.y, f.z) || 1;
  const depth = ((moonWorld.x - pose.position.x) * f.x + (moonWorld.y - pose.position.y) * f.y + (moonWorld.z - pose.position.z) * f.z) / fl;
  if (!(depth > 0)) return 0;
  const tanHalf = Math.tan((pose.fovDeg * Math.PI) / 360);
  return (2 * OLD_MOON_RADIUS_M * (canvas.height / 2)) / (depth * tanHalf);
}

/** Convex hull (monotone chain), counter-clockwise in a y-up sense; collinear points dropped. */
export function convexHull(points: readonly PixelPoint[]): PixelPoint[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: PixelPoint, a: PixelPoint, b: PixelPoint): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const build = (pts: PixelPoint[]): PixelPoint[] => {
    const out: PixelPoint[] = [];
    for (const q of pts) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...build(p), ...build([...p].reverse())];
}

/** Distance from (x, y) to a rectangle; 0 when inside. */
export function distToRect(x: number, y: number, r: Rect): number {
  return Math.hypot(Math.max(r.x - x, 0, x - (r.x + r.width)), Math.max(r.y - y, 0, y - (r.y + r.height)));
}

function distToSegment(x: number, y: number, a: PixelPoint, b: PixelPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l2));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/** Distance from (x, y) to a convex hull (as built by `convexHull`); 0 when inside. */
export function distToHull(x: number, y: number, hull: readonly PixelPoint[]): number {
  if (hull.length === 0) return Infinity;
  let inside = hull.length >= 3;
  let best = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!, b = hull[(i + 1) % hull.length]!;
    if (inside && (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) < 0) inside = false;
    best = Math.min(best, distToSegment(x, y, a, b));
  }
  return inside ? 0 : best;
}

/** Comfortable margin (px) tried before falling back to the bare pad. */
export const MOON_COMFORT_PX = 24;

/**
 * Best centre for a disc of `diameter` px, or null. Rects (HUD) and the viewport edge are cleared from the disc edge;
 * hulls (map, surroundings, castle) are cleared from the glow edge (MOON_GLOW_RATIO x radius). Margins are tried from
 * roomy to bare: the glow reach, then MOON_COMFORT_PX, then MOON_PAD_PX. At the first margin with any fit the highest
 * centre wins (smallest y), then the roomiest, then the rightmost.
 */
export function placeMoon(canvas: CanvasSize, diameter: number, rects: readonly Rect[], hulls: readonly (readonly PixelPoint[])[]): { cx: number; cy: number } | null {
  const r = diameter / 2;
  const glow = (MOON_GLOW_RATIO - 1) * r;
  const glowR = MOON_GLOW_RATIO * r;
  const cands: { cx: number; cy: number; room: number }[] = [];
  const start = Math.ceil(r + MOON_PAD_PX); // grid origin unchanged from 17.3, so existing placements keep their cells
  for (let cy = start; cy <= canvas.height - r - MOON_PAD_PX; cy += GRID_PX) {
    for (let cx = start; cx <= canvas.width - r - MOON_PAD_PX; cx += GRID_PX) {
      if (Math.min(cx, canvas.width - cx, cy, canvas.height - cy) < glowR) continue; // disc plus glow stay on screen
      let room = Math.min(cx, canvas.width - cx, cy, canvas.height - cy) - r;
      for (const b of rects) room = Math.min(room, distToRect(cx, cy, b) - r);
      for (const hull of hulls) room = Math.min(room, distToHull(cx, cy, hull) - glowR);
      if (room >= MOON_PAD_PX) cands.push({ cx, cy, room });
    }
  }
  for (const margin of [glow, MOON_COMFORT_PX, MOON_PAD_PX]) {
    let best: { cx: number; cy: number; room: number } | null = null;
    for (const c of cands) {
      if (c.room < margin) continue;
      const room = Math.min(c.room, glow);
      if (!best || c.cy < best.cy || (c.cy === best.cy && (room > best.room + 1e-9 || (Math.abs(room - best.room) <= 1e-9 && c.cx > best.cx)))) {
        best = { cx: c.cx, cy: c.cy, room };
      }
    }
    if (best) return { cx: best.cx, cy: best.cy };
  }
  return null;
}

/** Projected hull of `world` points over the pose and its idle-drift variants. Behind-camera points are skipped. */
export function driftHull(pose: CameraPose, canvas: CanvasSize, world: readonly Vec3[]): PixelPoint[] {
  const px: PixelPoint[] = [];
  for (const variant of [pose, ...driftVariants(pose)]) {
    for (const p of world) {
      const q = projectToCanvas(variant, canvas, p);
      if (q) px.push(q);
    }
  }
  return convexHull(px);
}

/**
 * Corners of the surroundings volume (task 5.1): the slab's ground box grown by SURROUND_REACH_M on every side, from
 * the ground up to SURROUND_MAX_HEIGHT_M. Conservative: it covers the ring road, spurs and every box building.
 */
export function surroundingsBox(slabPoints: readonly Vec3[]): Vec3[] {
  if (slabPoints.length === 0) return [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of slabPoints) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const out: Vec3[] = [];
  for (const x of [minX - SURROUND_REACH_M, maxX + SURROUND_REACH_M]) {
    for (const z of [minZ - SURROUND_REACH_M, maxZ + SURROUND_REACH_M]) {
      for (const y of [0, SURROUND_MAX_HEIGHT_M]) out.push({ x, y, z });
    }
  }
  return out;
}

/**
 * Where the moon goes for this fit. `slabPoints` and `castlePoints` are the slab frame points and the castle box
 * corners (Scene_Space); `moonWorld` is the old moon's world position (for the size reference).
 */
export function moonPlacementFor(
  pose: CameraPose, canvas: CanvasSize, moonWorld: Vec3, slabPoints: readonly Vec3[], castlePoints: readonly Vec3[],
): MoonPlacement | null {
  const old = oldMoonDiameterPx(pose, canvas, moonWorld);
  if (!(old > 0)) return null;
  const rects = hudBoxes(canvas);
  const hulls = [
    driftHull(pose, canvas, slabPoints), driftHull(pose, canvas, castlePoints), driftHull(pose, canvas, surroundingsBox(slabPoints)),
  ];
  for (let ratio = MOON_SIZE_RATIO; ratio >= MOON_MIN_RATIO - 1e-9; ratio -= MOON_RATIO_STEP) {
    const diameter = old * ratio;
    const at = placeMoon(canvas, diameter, rects, hulls);
    if (at) return { ...at, diameter, ratio };
  }
  return null;
}
