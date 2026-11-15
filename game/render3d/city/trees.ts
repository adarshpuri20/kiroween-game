/**
 * Trees (visual-city-shape task 13.4, Requirements 12.2 to 12.8, 17.3). Pure and deterministic: no Three.js,
 * no Math.random; every choice comes from `hash32`. Positions are Local_Plane metres (x east, y north).
 *
 * Street trees stand on the sidewalk (12.7 m from the centreline), one every 24 m, alternating sides.
 * For trees, "Street_Corridor" means carriageway plus kerbs only, so no tree lies within
 * TREE_EXCLUDE_REACH_M (= KERB_OUTER_M, 12.4 m) of any centreline. Park trees sit on a 12 m lattice with a seeded offset.
 */
import type { Maze } from "../../../maze/types";
import { hash32 } from "../prng";
import { distanceToSegment, pointInRing } from "./ring";
import { KERB_OUTER_M } from "./street-corners";
import type { Point, Ring } from "./ring";

export const TREE_SPACING_M = 24;
export const TREE_LATERAL_M = 12.7;
/** No tree within this distance (m) of a centreline: carriageway plus kerbs. */
export const TREE_EXCLUDE_REACH_M = KERB_OUTER_M;
/** No street tree within this distance (m) of a junction centre. */
export const TREE_JUNCTION_CLEAR_M = 14;
export const PARK_LATTICE_M = 12;
/** Park trees stay this far (m) inside the park edge. */
export const PARK_EDGE_INSET_M = 2;
/** Height (m) of a street tree's footing: the sidewalk top. Park trees stand on the park surface. */
export const TREE_STREET_BASE_Y = 0.2;
export const TREE_PARK_BASE_Y = -0.04;

const TREE_SALT = 0x54524545;
const BUCKET_M = 16;
const TWO_PI = Math.PI * 2;

export type Tree = {
  x: number;
  y: number;
  /** Footing height in Scene_Space metres. */
  base: number;
  /** Size factor 0.85 to 1.15. */
  scale: number;
  /** Yaw in radians. */
  yaw: number;
  /** Keep value in [0, 1): the tree is drawn when `u < treeScale`. */
  u: number;
  inPark: boolean;
};

const unit = (h: number): number => h / 4294967296;

type Seg = { a: Point; b: Point };

function segmentIndex(maze: Pick<Maze, "corridors">): Map<string, Seg[]> {
  const buckets = new Map<string, Seg[]>();
  for (const corridor of maze.corridors) {
    const pl = corridor.polyline;
    for (let i = 0; i + 1 < pl.length; i++) {
      const a = pl[i] as Point;
      const b = pl[i + 1] as Point;
      const seg: Seg = { a, b };
      const bx0 = Math.floor(Math.min(a[0], b[0]) / BUCKET_M);
      const bx1 = Math.floor(Math.max(a[0], b[0]) / BUCKET_M);
      const by0 = Math.floor(Math.min(a[1], b[1]) / BUCKET_M);
      const by1 = Math.floor(Math.max(a[1], b[1]) / BUCKET_M);
      for (let bx = bx0; bx <= bx1; bx++) {
        for (let by = by0; by <= by1; by++) {
          const key = `${bx},${by}`;
          const list = buckets.get(key);
          if (list) list.push(seg);
          else buckets.set(key, [seg]);
        }
      }
    }
  }
  return buckets;
}

function nearCentreline(buckets: Map<string, Seg[]>, p: Point): boolean {
  const cx = Math.floor(p[0] / BUCKET_M);
  const cy = Math.floor(p[1] / BUCKET_M);
  for (let bx = cx - 1; bx <= cx + 1; bx++) {
    for (let by = cy - 1; by <= cy + 1; by++) {
      for (const s of buckets.get(`${bx},${by}`) ?? []) {
        if (distanceToSegment(p, s.a, s.b) < TREE_EXCLUDE_REACH_M) return true;
      }
    }
  }
  return false;
}

type Bounded = { ring: Ring; x0: number; y0: number; x1: number; y1: number };

function bounded(ring: Ring): Bounded {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of ring) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { ring, x0, y0, x1, y1 };
}

function inAny(list: readonly Bounded[], p: Point): boolean {
  return list.some((b) => pointInRing(p, b.ring));
}

function distanceToRingEdge(p: Point, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return best;
}

function makeTree(x: number, y: number, key: number, inPark: boolean): Tree {
  return {
    x,
    y,
    base: inPark ? TREE_PARK_BASE_Y : TREE_STREET_BASE_Y,
    scale: 0.85 + 0.3 * unit(hash32(key, 1)),
    yaw: unit(hash32(key, 2)) * TWO_PI,
    u: unit(key),
    inPark,
  };
}

/** Point and unit left normal at arc length `s` along a polyline, or null past the end. */
function pointAt(pl: readonly Point[], s: number): { p: Point; nx: number; ny: number } | null {
  let run = 0;
  for (let i = 0; i + 1 < pl.length; i++) {
    const a = pl[i] as Point;
    const b = pl[i + 1] as Point;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > 0 && s <= run + len) {
      const t = (s - run) / len;
      const dx = (b[0] - a[0]) / len;
      const dy = (b[1] - a[1]) / len;
      return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nx: -dy, ny: dx };
    }
    run += len;
  }
  return null;
}

/**
 * Every candidate tree (treeScale 1), in a stable order. `footprints` are the clipped building rings and
 * `green` the clipped park rings (both Local_Plane). Same inputs give the same output. With no city,
 * pass empty lists: trees still line the streets (Requirement 12.8).
 */
export function placeTrees(
  maze: Pick<Maze, "corridors" | "junctions">,
  footprints: readonly Ring[],
  green: readonly Ring[],
  seed: number,
): Tree[] {
  const centre = segmentIndex(maze);
  const feet = footprints.map(bounded);
  const parks = green.map(bounded);
  const base = seed ^ TREE_SALT;
  const out: Tree[] = [];

  maze.corridors.forEach((corridor, ci) => {
    const pl = corridor.polyline as readonly Point[];
    for (let k = 0; ; k++) {
      const hit = pointAt(pl, TREE_SPACING_M * (k + 0.5));
      if (!hit) break;
      const side = k % 2 === 0 ? 1 : -1;
      const p: Point = [hit.p[0] + hit.nx * side * TREE_LATERAL_M, hit.p[1] + hit.ny * side * TREE_LATERAL_M];
      if (maze.junctions.some((j) => Math.hypot(j.x - p[0], j.y - p[1]) < TREE_JUNCTION_CLEAR_M)) continue;
      if (nearCentreline(centre, p) || inAny(feet, p) || inAny(parks, p)) continue;
      out.push(makeTree(p[0], p[1], hash32(hash32(base, ci), k), false));
    }
  });

  parks.forEach((park, pi) => {
    const group = hash32(base, 1_000_000 + pi);
    const ox = unit(hash32(group, 0xa)) * PARK_LATTICE_M;
    const oy = unit(hash32(group, 0xb)) * PARK_LATTICE_M;
    for (let i = 0; park.x0 + ox + i * PARK_LATTICE_M <= park.x1; i++) {
      for (let j = 0; park.y0 + oy + j * PARK_LATTICE_M <= park.y1; j++) {
        const p: Point = [park.x0 + ox + i * PARK_LATTICE_M, park.y0 + oy + j * PARK_LATTICE_M];
        if (!pointInRing(p, park.ring) || distanceToRingEdge(p, park.ring) < PARK_EDGE_INSET_M) continue;
        if (nearCentreline(centre, p) || inAny(feet, p)) continue;
        out.push(makeTree(p[0], p[1], hash32(group, i * 4096 + j), true));
      }
    }
  });
  return out;
}

/** The trees kept at `treeScale`. A smaller scale keeps a subset of a larger scale's trees. */
export function selectTrees(trees: readonly Tree[], treeScale: number): Tree[] {
  return trees.filter((t) => t.u < treeScale);
}

export const SWAY_AMPLITUDE_RAD = 0.035;
export const SWAY_PERIOD_TICKS = 180;
export const SWAY_PHASE_PER_INDEX = 0.9;

/** Sway angle (radians) of tree `index` at `tick`. Exactly 0 when Reduce_Motion is on. */
export function treeSway(tick: number, index: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return SWAY_AMPLITUDE_RAD * Math.sin((tick * TWO_PI) / SWAY_PERIOD_TICKS + index * SWAY_PHASE_PER_INDEX);
}
