// Building heights, lit windows and merged wall/roof geometry. Pure, no Three.js.
// Local_Plane input, Scene_Space output (x east, y up, z = -y). Inputs: Maze data and maze.seed only.
import type { Maze } from "../../maze/types";
import { mazeExtent } from "../render/extent";
import {
  buildGrid,
  CELL,
  cellClearance,
  groupFootprints,
  MAX_HEIGHT,
  MIN_HEIGHT,
  OCCLUSION_TAN,
  setbackMask,
  streetDistanceField,
  type Grid,
} from "./footprints";
import { hash32, mulberry32 } from "./prng";

export { MAX_HEIGHT, MIN_HEIGHT };
/** Window bays across one 4 m wall quad, and metres per floor. */
export const BAYS = 2;
export const FLOOR_HEIGHT = 3;
export const MIN_LIT_SHARE = 0.15;
export const MAX_LIT_SHARE = 0.45;

const WINDOW_SALT = 0x57494e44;

export type BuildingSpec = {
  id: number;
  cells: readonly number[];
  height: number;
  /** Conservative metres from the asphalt edge to the nearest wall of this footprint. */
  clearance: number;
  floors: number;
  /** Exposed wall edges as `cell * 4 + side` (0 west, 1 east, 2 south, 3 north), in a fixed order. */
  edges: Int32Array;
  windowSeed: number;
  /** A window k is lit when hash32(windowSeed, k) <= litThreshold. */
  litThreshold: number;
  /** One flag per window; index = (edge * floors + floor) * BAYS + bay. */
  litWindows: Uint8Array;
};

export type WallBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  /** u = metres along the edge (0..4), v = unscaled height in metres. */
  uvs: Float32Array;
  /** Per vertex lit-window bitmask of the edge; bit (floor * BAYS + bay). */
  lit: Float32Array;
  indices: Uint32Array;
};
export type RoofBuffers = { positions: Float32Array; indices: Uint32Array };

/** Seeded building height in metres, an integer from 3 to 9. */
export function buildingHeight(seed: number, id: number): number {
  return MIN_HEIGHT + (hash32(seed, id) % (MAX_HEIGHT - MIN_HEIGHT + 1));
}

/** The lit flags for `count` windows. Pure function of the seed and the threshold. */
export function litWindowSet(windowSeed: number, litThreshold: number, count: number): Uint8Array {
  const out = new Uint8Array(count);
  for (let k = 0; k < count; k++) out[k] = hash32(windowSeed, k) <= litThreshold ? 1 : 0;
  return out;
}

// Chooses how many windows are lit (share in [0.15, 0.45)) and the hash threshold that lights exactly that many.
function litThresholdFor(windowSeed: number, count: number): number {
  if (count === 0) return -1;
  const share = MIN_LIT_SHARE + (MAX_LIT_SHARE - MIN_LIT_SHARE) * mulberry32(windowSeed)();
  const lo = Math.ceil(MIN_LIT_SHARE * count);
  const hi = Math.max(lo, Math.floor(MAX_LIT_SHARE * count));
  const lit = Math.min(hi, Math.max(lo, Math.round(share * count)));
  const hashes = new Array<number>(count);
  for (let k = 0; k < count; k++) hashes[k] = hash32(windowSeed, k);
  hashes.sort((a, b) => a - b);
  return hashes[lit - 1] as number;
}

/** The footprint grid used for a maze (same extent as the street ribbons). */
export function buildingGrid(maze: Maze): Grid {
  return buildGrid(mazeExtent(maze));
}

// Side vectors in Scene_Space (x, z): outward normal of each cell side.
const SIDE_N: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
];
const SIDE_DC: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** Footprints with deterministic heights and lit windows. Empty when the maze has no corridors. */
export function buildBuildings(maze: Maze): BuildingSpec[] {
  if (maze.corridors.length === 0) return [];
  const grid = buildingGrid(maze);
  const field = streetDistanceField(grid, maze.corridors);
  const feet = groupFootprints(grid, setbackMask(field));
  const clearance = feet.map((f) => {
    let m = Infinity;
    for (const c of f.cells) m = Math.min(m, cellClearance(field[c] as number));
    return m;
  });
  const height = feet.map((f, i) => {
    const cap = Math.floor((clearance[i] as number) / OCCLUSION_TAN - 1e-9);
    return Math.max(MIN_HEIGHT, Math.min(buildingHeight(maze.seed, f.id), cap));
  });
  // Cell -> footprint index, so a wall between two buildings is drawn only on the lower one.
  const owner = new Int32Array(grid.cols * grid.rows).fill(-1);
  feet.forEach((f, i) => {
    for (const c of f.cells) owner[c] = i;
  });
  return feet.map((f, i) => {
    const h = height[i] as number;
    const edges: number[] = [];
    for (const cell of f.cells) {
      const c = cell % grid.cols;
      const r = (cell - c) / grid.cols;
      for (let side = 0; side < 4; side++) {
        const d = SIDE_DC[side] as readonly [number, number];
        const nc = c + d[0];
        const nr = r + d[1];
        const inGrid = nc >= 0 && nr >= 0 && nc < grid.cols && nr < grid.rows;
        const o = inGrid ? (owner[nr * grid.cols + nc] as number) : -1;
        if (o === i) continue;
        if (o !== -1 && (height[o] as number) >= h) continue;
        edges.push(cell * 4 + side);
      }
    }
    const floors = Math.floor(h / FLOOR_HEIGHT);
    const windowSeed = hash32(maze.seed ^ WINDOW_SALT, f.id);
    const count = edges.length * floors * BAYS;
    const litThreshold = litThresholdFor(windowSeed, count);
    return {
      id: f.id,
      cells: f.cells,
      height: h,
      clearance: clearance[i] as number,
      floors,
      edges: Int32Array.from(edges),
      windowSeed,
      litThreshold,
      litWindows: litWindowSet(windowSeed, litThreshold, count),
    };
  });
}

/** Greedy roof rectangles (cell units, end exclusive) for one footprint. */
export function roofRects(grid: Grid, cells: readonly number[]): { c0: number; r0: number; c1: number; r1: number }[] {
  const rects: { c0: number; r0: number; c1: number; r1: number }[] = [];
  let open = new Map<string, { c0: number; r0: number; c1: number; r1: number }>();
  let i = 0;
  while (i < cells.length) {
    const row = Math.floor((cells[i] as number) / grid.cols);
    const next = new Map<string, { c0: number; r0: number; c1: number; r1: number }>();
    while (i < cells.length && Math.floor((cells[i] as number) / grid.cols) === row) {
      const c0 = (cells[i] as number) % grid.cols;
      let c1 = c0 + 1;
      i++;
      while (i < cells.length && (cells[i] as number) === row * grid.cols + c1) {
        c1++;
        i++;
      }
      const key = `${c0},${c1}`;
      const prev = open.get(key);
      if (prev && prev.r1 === row) {
        prev.r1 = row + 1;
        next.set(key, prev);
      } else {
        const rect = { c0, r0: row, c1, r1: row + 1 };
        rects.push(rect);
        next.set(key, rect);
      }
    }
    open = next;
  }
  return rects;
}

/** All wall quads in one buffer and all roof rectangles in another. Draw calls do not depend on building count. */
export function mergeBuildingGeometry(
  grid: Grid,
  specs: readonly BuildingSpec[],
): { walls: WallBuffers; roofs: RoofBuffers } {
  let quads = 0;
  for (const s of specs) quads += s.edges.length;
  const wp = new Float32Array(quads * 12);
  const wn = new Float32Array(quads * 12);
  const wuv = new Float32Array(quads * 8);
  const wlit = new Float32Array(quads * 4);
  const wi = new Uint32Array(quads * 6);
  let q = 0;
  const half = CELL / 2;
  for (const s of specs) {
    s.edges.forEach((edge, e) => {
      const cell = Math.floor(edge / 4);
      const side = edge % 4;
      const c = cell % grid.cols;
      const r = (cell - c) / grid.cols;
      const n = SIDE_N[side] as readonly [number, number];
      const ax = n[1]; // along = (nz, -nx)
      const az = -n[0];
      const cx = grid.minX + (c + 0.5) * CELL + n[0] * half;
      const cz = -(grid.minY + (r + 0.5) * CELL) + n[1] * half;
      let mask = 0;
      for (let f = 0; f < s.floors; f++) {
        for (let b = 0; b < BAYS; b++) {
          if (s.litWindows[(e * s.floors + f) * BAYS + b] === 1) mask += 2 ** (f * BAYS + b);
        }
      }
      const corners = [
        [cx - ax * half, 0, cz - az * half, 0, 0],
        [cx + ax * half, 0, cz + az * half, CELL, 0],
        [cx + ax * half, s.height, cz + az * half, CELL, s.height],
        [cx - ax * half, s.height, cz - az * half, 0, s.height],
      ] as const;
      for (let k = 0; k < 4; k++) {
        const p = corners[k] as readonly number[];
        const v = q * 4 + k;
        wp.set([p[0] as number, p[1] as number, p[2] as number], v * 3);
        wn.set([n[0], 0, n[1]], v * 3);
        wuv.set([p[3] as number, p[4] as number], v * 2);
        wlit[v] = mask;
      }
      const b0 = q * 4;
      wi.set([b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3], q * 6);
      q++;
    });
  }

  const rectList: { c0: number; r0: number; c1: number; r1: number; h: number }[] = [];
  for (const s of specs) for (const rc of roofRects(grid, s.cells)) rectList.push({ ...rc, h: s.height });
  const rp = new Float32Array(rectList.length * 12);
  const ri = new Uint32Array(rectList.length * 6);
  rectList.forEach((rc, k) => {
    const xa = grid.minX + rc.c0 * CELL;
    const xb = grid.minX + rc.c1 * CELL;
    const za = -(grid.minY + rc.r1 * CELL); // far (north) edge
    const zb = -(grid.minY + rc.r0 * CELL); // near (south) edge
    rp.set([xa, rc.h, za, xb, rc.h, za, xb, rc.h, zb, xa, rc.h, zb], k * 12);
    const b0 = k * 4;
    ri.set([b0, b0 + 3, b0 + 2, b0, b0 + 2, b0 + 1], k * 6);
  });
  return {
    walls: { positions: wp, normals: wn, uvs: wuv, lit: wlit, indices: wi },
    roofs: { positions: rp, indices: ri },
  };
}
