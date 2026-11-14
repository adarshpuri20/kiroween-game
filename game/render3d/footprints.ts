// Footprint grid and grouping: pure, no Three.js. Local_Plane metres (x east, y north).
import type { Extent } from "../render/layout";
import { SIDEWALK_WIDTH, STREET_WIDTH, type CorridorLike } from "./streets";

export const CELL = 4;
/** A cell is a Street_Cell when its centre is this close to a corridor segment. */
export const STREET_REACH = STREET_WIDTH / 2 + SIDEWALK_WIDTH; // 6.5 m
/** Cells farther than this from every street are dropped (hidden mass). */
export const MAX_STREET_DISTANCE = 48;
/** Largest footprint block, in cells per side. */
export const BLOCK_CELLS = 8;

const BUCKET = 32;

export type Grid = { minX: number; minY: number; cols: number; rows: number };
export type Footprint = { id: number; cells: readonly number[] };

/** Cells of 4 m that lie fully inside the bounding box. */
export function buildGrid(extent: Extent): Grid {
  const cols = Math.max(0, Math.floor((extent.maxX - extent.minX) / CELL + 1e-9));
  const rows = Math.max(0, Math.floor((extent.maxY - extent.minY) / CELL + 1e-9));
  return { minX: extent.minX, minY: extent.minY, cols, rows };
}

function segDistSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

/** 1 = Street_Cell. Segments are bucketed so each cell only tests nearby segments. */
export function streetMask(grid: Grid, corridors: readonly CorridorLike[]): Uint8Array {
  const mask = new Uint8Array(grid.cols * grid.rows);
  if (mask.length === 0) return mask;
  const buckets = new Map<string, number[]>();
  const segs: number[] = [];
  for (const corridor of corridors) {
    const pl = corridor.polyline;
    if (pl.length < 2) continue;
    for (let i = 0; i + 1 < pl.length; i++) {
      const a = pl[i] as readonly [number, number];
      const b = pl[i + 1] as readonly [number, number];
      const s = segs.length / 4;
      segs.push(a[0], a[1], b[0], b[1]);
      const x0 = Math.floor((Math.min(a[0], b[0]) - STREET_REACH) / BUCKET);
      const x1 = Math.floor((Math.max(a[0], b[0]) + STREET_REACH) / BUCKET);
      const y0 = Math.floor((Math.min(a[1], b[1]) - STREET_REACH) / BUCKET);
      const y1 = Math.floor((Math.max(a[1], b[1]) + STREET_REACH) / BUCKET);
      for (let bx = x0; bx <= x1; bx++) {
        for (let by = y0; by <= y1; by++) {
          const key = `${bx},${by}`;
          const list = buckets.get(key);
          if (list) list.push(s);
          else buckets.set(key, [s]);
        }
      }
    }
  }
  const reachSq = STREET_REACH * STREET_REACH;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cx = grid.minX + (c + 0.5) * CELL;
      const cy = grid.minY + (r + 0.5) * CELL;
      const list = buckets.get(`${Math.floor(cx / BUCKET)},${Math.floor(cy / BUCKET)}`);
      if (!list) continue;
      for (const s of list) {
        if (segDistSq(cx, cy, segs[s * 4] as number, segs[s * 4 + 1] as number, segs[s * 4 + 2] as number, segs[s * 4 + 3] as number) <= reachSq) {
          mask[r * grid.cols + c] = 1;
          break;
        }
      }
    }
  }
  return mask;
}

/** Chebyshev distance (in cells) from each cell to the nearest Street_Cell; -1 when there is none. */
function streetDistance(grid: Grid, mask: Uint8Array): Int32Array {
  const dist = new Int32Array(mask.length).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 1) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const c = i % grid.cols;
    const r = (i - c) / grid.cols;
    const d = dist[i] as number;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
        const n = nr * grid.cols + nc;
        if (dist[n] !== -1) continue;
        dist[n] = d + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

/** 4-neighbour groups of non-street cells, split into blocks of at most 8x8 cells. Ids follow row-major order. */
export function groupFootprints(grid: Grid, mask: Uint8Array): Footprint[] {
  const out: Footprint[] = [];
  if (mask.length === 0) return out;
  const dist = streetDistance(grid, mask);
  const maxCells = MAX_STREET_DISTANCE / CELL;
  const open = (i: number): boolean => mask[i] === 0 && (dist[i] as number) !== -1 && (dist[i] as number) <= maxCells;
  const block = (c: number, r: number): number => Math.floor(r / BLOCK_CELLS) * 100000 + Math.floor(c / BLOCK_CELLS);
  const seen = new Uint8Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (seen[start] === 1 || !open(start)) continue;
    const sc = start % grid.cols;
    const sr = (start - sc) / grid.cols;
    const key = block(sc, sr);
    const cells: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const i = stack.pop() as number;
      cells.push(i);
      const c = i % grid.cols;
      const r = (i - c) / grid.cols;
      const neighbours: [number, number][] = [
        [c - 1, r],
        [c + 1, r],
        [c, r - 1],
        [c, r + 1],
      ];
      for (const [nc, nr] of neighbours) {
        if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
        const n = nr * grid.cols + nc;
        if (seen[n] === 1 || !open(n) || block(nc, nr) !== key) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    cells.sort((a, b) => a - b);
    out.push({ id: out.length, cells });
  }
  return out;
}
