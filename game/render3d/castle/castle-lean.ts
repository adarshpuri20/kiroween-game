// Castle lean (characters-feel-world task 17.2, finding B). Pure geometry: no scene, no GL, no Math.random.
//
// Approach: BAKE the lean into the geometry (no mesh rotation, so leap-slot, placement and scale code are untouched).
// The camera looks north and down at TILT_DEG (35) from vertical, so an upright castle is foreshortened to
// sin(35) = 0.57 of its height. Tipping it about its base so its up axis is perpendicular to the view direction (a
// billboard) shows it at full height: the lean from vertical is 90 - TILT_DEG = 55 degrees, top toward the far (north,
// -z) side, so the castle's front (+z) face turns up toward the camera. The angle is a fixed function of TILT_DEG.
//
// Pivot: the centre of the crag base, (0, CRAG.bottomY, 0). After the rotation the whole geometry is shifted so the
// keep's centre (the local origin = leap start and return end) stays at the origin; that shift is the same rigid
// motion as turning the castle about its base and then moving the base, so base and keep keep their relative layout.
import type { BufferGeometry } from "three";
import { TILT_DEG } from "../camera";
import { CRAG } from "./castle-layout";

/** Lean from vertical, degrees: the castle's up axis is perpendicular to the gameplay view direction. */
export const LEAN_DEG = 90 - TILT_DEG;
/** Rotation about the x axis that tips the top toward -z (north, away from the camera). */
export const LEAN_RAD = -(LEAN_DEG * Math.PI) / 180;

/** Where a local point (x, y, z) ends up after the lean. */
export function leanPoint(x: number, y: number, z: number): { x: number; y: number; z: number } {
  const c = Math.cos(LEAN_RAD);
  const s = Math.sin(LEAN_RAD);
  return { x, y: y * c - z * s, z: y * s + z * c };
}

/** The crag base centre after the lean (the pivot's resting place relative to the keep origin). */
export const LEAN_BASE = leanPoint(0, CRAG.bottomY, 0);

/** Leans a geometry in place (positions and normals) and returns it. */
export function leanGeometry(g: BufferGeometry): BufferGeometry {
  g.rotateX(LEAN_RAD);
  return g;
}
