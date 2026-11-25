// Castle placement (characters-feel-world tasks 2.1 and 2.11, Requirement 18). Pure: no scene, no GL, no Math.random.
// Gate H rule B3 (Forest): the castle floats on the den's flank, a little beyond the slab's west or east edge, a quarter
// of the way down from the north edge, high above the roofline. It is computed at scene build time from `maze.den` and
// the slab box only; the maze generator is not involved (Req 18.10).
import type { Maze } from "../../../maze/types";
import type { SlabBox } from "../shadow/shadow-config";
import { toScene, type Vec3 } from "../world";

export type { SlabBox, Vec3 };
/** A point on the ground plane in Scene_Space: x east, z south. */
export type Vec2 = { x: number; z: number };

/** Metres from the slab's west or east edge to the castle centre at scale 1 (B3). */
export const CASTLE_EDGE_GAP_M = 20;
/** Share of the slab depth from the north edge to the castle centre (B3). */
export const CASTLE_DEPTH_SHARE = 0.25;
/** Castle height: the larger of the 90 m floor and (tallest roofline 59 m + 35 m clearance). */
export const CASTLE_Y_M = Math.max(90, 59 + 35);
/** Leap and return peak above the castle height at scale 1, in metres (Forest, gate H; was 15). */
export const LEAP_HOP_M = 40;
/** Largest slab side (m) at which the castle is full size; Gaslamp's is above it, so Gaslamp is exactly 1. */
export const CASTLE_SCALE_REF_M = 600;
/** Smallest castle scale: tiny mazes still get a readable castle. */
export const CASTLE_SCALE_MIN = 0.25;
/**
 * Local bounding box of the castle mesh at scale 1, AFTER the 55 degree lean (task 17.2 B) and the 17.2c lowering (needle tip y 45): the top leans
 * north (-z), so z is asymmetric. A test checks it holds the geometry for several seeds.
 */
export const CASTLE_BOX = { halfX: 35.5, minZ: -37, maxZ: 27.5, minY: -24, maxY: 26 } as const;

export type CastlePlacement = {
  position: Vec3;
  denEntryScene: Vec3;
  /** Peak of the leap and the return flight: castle y + LEAP_HOP_M × scale. */
  leapHeight: number;
  /** Castle scale in [CASTLE_SCALE_MIN, 1]; exactly 1 on Gaslamp. */
  scale: number;
};

/** Castle scale for a slab: its larger side over CASTLE_SCALE_REF_M, clamped to [CASTLE_SCALE_MIN, 1]. */
export function castleScale(slabBox: SlabBox): number {
  const side = Math.max(slabBox.maxX - slabBox.minX, slabBox.maxZ - slabBox.minZ);
  const s = side / CASTLE_SCALE_REF_M;
  return Number.isFinite(s) ? Math.min(1, Math.max(CASTLE_SCALE_MIN, s)) : 1;
}

/** The eight corners of the castle's bounding box at `position` and `scale` (input to the camera fit). */
export function castleCorners(position: Vec3, scale: number): Vec3[] {
  const b = CASTLE_BOX;
  const out: Vec3[] = [];
  for (const sx of [-1, 1]) for (const y of [b.minY, b.maxY]) for (const z of [b.minZ, b.maxZ]) {
    out.push({ x: position.x + sx * b.halfX * scale, y: position.y + y * scale, z: position.z + z * scale });
  }
  return out;
}

/**
 * Where the castle floats, where the den entrance is, and how high the monsters leap. West of the slab when the den is
 * left of the slab centre, else east; x = minX - 20 s or maxX + 20 s; z = minZ + 0.25 × depth; y = 94. `seed` is kept
 * for the call sites; the rule has no randomness. With no junctions or no den, the castle sits above the slab centre and
 * `denEntryScene` is the slab centre.
 */
export function castlePlacement(maze: Maze, slabBox: SlabBox, _seed: number): CastlePlacement {
  const scale = castleScale(slabBox);
  const c: Vec2 = { x: (slabBox.minX + slabBox.maxX) / 2, z: (slabBox.minZ + slabBox.maxZ) / 2 };
  const leapHeight = CASTLE_Y_M + LEAP_HOP_M * scale;
  const den = maze.junctions.find((j) => j.id === maze.den);
  if (den === undefined) {
    return { position: { x: c.x, y: CASTLE_Y_M, z: c.z }, denEntryScene: { x: c.x, y: 0, z: c.z }, leapHeight, scale };
  }
  const denEntryScene = toScene(den.x, den.y);
  const gap = CASTLE_EDGE_GAP_M * scale;
  const x = denEntryScene.x < c.x ? slabBox.minX - gap : slabBox.maxX + gap;
  const z = slabBox.minZ + CASTLE_DEPTH_SHARE * (slabBox.maxZ - slabBox.minZ);
  return { position: { x, y: CASTLE_Y_M, z }, denEntryScene, leapHeight, scale };
}
