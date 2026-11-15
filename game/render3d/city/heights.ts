/**
 * Building heights and the view-direction occlusion cap (visual-city-shape task 7.3, Requirement 4.2).
 * A building can hide a street point only along the camera's view direction: the sight line from the
 * point P to the camera C runs horizontally toward C and rises C.y / H metres per metre (H is the
 * horizontal distance). Where it first crosses a footprint ring at horizontal distance s, the line is
 * s * C.y / H above the street, so any building taller than that hides P. A building's cap is the smallest
 * such value over all targets and poses; it is infinite when no sight line crosses it.
 * Pure and deterministic: no Three.js, no randomness. Rings are Local_Plane [x, y]; scene z = -y.
 */
import type { Maze } from "../../../maze/types";
import type { CanvasSize } from "../../render/layout";
import { driftVariants, fitCameraToPoints, slabFitMargins, TILT_DEG } from "../camera";
import type { CameraPose } from "../camera";
import type { Vec3 } from "../world";
import { framePoints } from "./frame-points";
import { MAX_HEIGHT } from "./max-height";
import type { Point, Ring } from "./ring";
import { slabOutline } from "./slab-outline";
import type { Pt, Seg } from "./slab-outline";

export { MAX_HEIGHT };

/**
 * The Test_Viewports the caps must hold for. The spec lists 1920x1080 twice, so the duplicate slot is
 * 1080x1920 (9:16). The occlusion property (readability-occlusion.prop.test.ts) found hidden street points
 * at 1080x1920 and 2520x1080 with the five-viewport set, so both aspects are added (task 14.1 report).
 */
export const CAP_VIEWPORTS: readonly CanvasSize[] = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 1729 },
  { width: 1536, height: 864 },
  { width: 1080, height: 1920 },
  { width: 2520, height: 1080 },
];
/** Spacing (m) of target samples along corridor centrelines. */
export const TARGET_SPACING_M = 3;
/** Bucket size (m) of the ring-edge grid. */
export const CAP_BUCKET_M = 8;

type Point2 = readonly [number, number];

/** Targets in scene space [x, z] at y = 0: centreline samples every 3 m plus every junction. */
export function streetTargets(maze: Pick<Maze, "corridors" | "junctions">): Point2[] {
  const out: Point2[] = [];
  for (const j of maze.junctions) out.push([j.x, -j.y]);
  for (const c of maze.corridors) {
    const pl = c.polyline;
    for (let i = 0; i + 1 < pl.length; i++) {
      const a = pl[i] as [number, number];
      const b = pl[i + 1] as [number, number];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / TARGET_SPACING_M));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        out.push([a[0] + (b[0] - a[0]) * t, -(a[1] + (b[1] - a[1]) * t)]);
      }
    }
  }
  return out;
}

/** The fitted pose at each viewport times its ten drift variants (50 poses). */
export function capPoses(frame: readonly Vec3[], viewports: readonly CanvasSize[] = CAP_VIEWPORTS): CameraPose[] {
  const poses: CameraPose[] = [];
  for (const canvas of viewports) {
    poses.push(...driftVariants(fitCameraToPoints(frame, canvas, slabFitMargins(canvas), TILT_DEG)));
  }
  return poses;
}

/** CAP_POSES for a maze and its footprints: slab outline, frame points, then `capPoses`. */
export function capPosesFor(maze: Pick<Maze, "corridors" | "junctions">, rings: readonly Ring[]): CameraPose[] {
  const segs: Seg[] = [];
  for (const c of maze.corridors) {
    for (let i = 0; i + 1 < c.polyline.length; i++) segs.push({ a: c.polyline[i] as Pt, b: c.polyline[i + 1] as Pt });
  }
  const pts: Pt[] = rings.flatMap((r) => r.map((p): Pt => [p[0], p[1]]));
  const outline = slabOutline(pts, segs).map((p): Point => [p[0], -p[1]]);
  const sceneRings = rings.map((r) => ({ ring: r.map((p): Point => [p[0], -p[1]]) }));
  return capPoses(framePoints(outline, sceneRings));
}

type EdgeGrid = {
  ax: Float64Array; az: Float64Array; bx: Float64Array; bz: Float64Array; owner: Int32Array;
  cells: Map<number, number[]>;
};

const cellKey = (cx: number, cz: number): number => (cx + 32768) * 65536 + (cz + 32768);

function buildEdgeGrid(rings: readonly Ring[]): EdgeGrid {
  const edges: [number, number, number, number, number][] = [];
  rings.forEach((ring, owner) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i] as Point;
      const b = ring[(i + 1) % ring.length] as Point;
      edges.push([a[0], -a[1], b[0], -b[1], owner]);
    }
  });
  const grid: EdgeGrid = {
    ax: new Float64Array(edges.length), az: new Float64Array(edges.length),
    bx: new Float64Array(edges.length), bz: new Float64Array(edges.length),
    owner: new Int32Array(edges.length), cells: new Map(),
  };
  edges.forEach(([ax, az, bx, bz, owner], e) => {
    grid.ax[e] = ax; grid.az[e] = az; grid.bx[e] = bx; grid.bz[e] = bz; grid.owner[e] = owner;
    const x0 = Math.floor(Math.min(ax, bx) / CAP_BUCKET_M);
    const x1 = Math.floor(Math.max(ax, bx) / CAP_BUCKET_M);
    const z0 = Math.floor(Math.min(az, bz) / CAP_BUCKET_M);
    const z1 = Math.floor(Math.max(az, bz) / CAP_BUCKET_M);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = cellKey(cx, cz);
        const list = grid.cells.get(key);
        if (list) list.push(e);
        else grid.cells.set(key, [e]);
      }
    }
  });
  return grid;
}

/**
 * Walks the grid cells the ray (px, pz) + t (dx, dz), t in [0, tMax], passes through (Amanatides and Woo)
 * and calls `visit` on each cell's edge list.
 */
function walkCells(grid: EdgeGrid, px: number, pz: number, dx: number, dz: number, tMax: number, visit: (edges: number[]) => void): void {
  let cx = Math.floor(px / CAP_BUCKET_M);
  let cz = Math.floor(pz / CAP_BUCKET_M);
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const nextX = dx > 0 ? (cx + 1) * CAP_BUCKET_M : cx * CAP_BUCKET_M;
  const nextZ = dz > 0 ? (cz + 1) * CAP_BUCKET_M : cz * CAP_BUCKET_M;
  let tX = dx === 0 ? Infinity : (nextX - px) / dx;
  let tZ = dz === 0 ? Infinity : (nextZ - pz) / dz;
  const dtX = dx === 0 ? Infinity : CAP_BUCKET_M / Math.abs(dx);
  const dtZ = dz === 0 ? Infinity : CAP_BUCKET_M / Math.abs(dz);
  for (let guard = 0; guard < 4096; guard++) {
    const list = grid.cells.get(cellKey(cx, cz));
    if (list) visit(list);
    if (Math.min(tX, tZ) > tMax) return;
    if (tX < tZ) { cx += stepX; tX += dtX; } else { cz += stepZ; tZ += dtZ; }
  }
}

/**
 * Per-ring cap (m) from the view-direction rule. `Infinity` for a ring no sight line from any target
 * to any pose crosses within the height `MAX_HEIGHT`. `targets` are scene [x, z] points at y = 0.
 */
export function buildingCaps(rings: readonly Ring[], targets: readonly Point2[], poses: readonly CameraPose[]): number[] {
  const caps = new Array<number>(rings.length).fill(Infinity);
  if (rings.length === 0) return caps;
  const grid = buildEdgeGrid(rings);
  for (const pose of poses) {
    const cam = pose.position;
    if (!(cam.y > 0)) continue;
    for (const [px, pz] of targets) {
      const hx = cam.x - px;
      const hz = cam.z - pz;
      const h = Math.hypot(hx, hz);
      if (!(h > 1e-9)) continue;
      const dx = hx / h;
      const dz = hz / h;
      const tMax = (MAX_HEIGHT * h) / cam.y;
      const rise = cam.y / h;
      walkCells(grid, px, pz, dx, dz, tMax, (list) => {
        for (const e of list) {
          const ex = (grid.bx[e] as number) - (grid.ax[e] as number);
          const ez = (grid.bz[e] as number) - (grid.az[e] as number);
          const denom = dx * ez - dz * ex;
          if (Math.abs(denom) < 1e-12) continue;
          const wx = (grid.ax[e] as number) - px;
          const wz = (grid.az[e] as number) - pz;
          const t = (wx * ez - wz * ex) / denom;
          const u = (wx * dz - wz * dx) / denom;
          if (t < 0 || t > tMax || u < 0 || u > 1) continue;
          const o = grid.owner[e] as number;
          const cap = t * rise;
          if (cap < (caps[o] as number)) caps[o] = cap;
        }
      });
    }
  }
  return caps;
}

export type HeightInput = { readonly ring: Ring; readonly height: number };
export type HeightResult = { cap: number; height: number };

/** `h_i = min(raw_i, cap_i, MAX_HEIGHT)` for every building, with the cap that applied. */
export function scaledHeights(
  buildings: readonly HeightInput[],
  maze: Pick<Maze, "corridors" | "junctions">,
  poses: readonly CameraPose[] = capPosesFor(maze, buildings.map((b) => b.ring)),
): HeightResult[] {
  const caps = buildingCaps(buildings.map((b) => b.ring), streetTargets(maze), poses);
  return buildings.map((b, i) => {
    const cap = caps[i] as number;
    return { cap, height: Math.min(b.height, cap, MAX_HEIGHT) };
  });
}
