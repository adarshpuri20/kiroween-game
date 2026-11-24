// Independent test-side check of the bug condition (spec maze-dual-carriageway-and-wraps).
// Re-implements the geometry rules of tests/maze/carriageway-bug-exploration.test.ts so the
// preservation tests can tell non-bug mazes from bug mazes without depending on generator code.
import { BOUNDARY_TOLERANCE_M, edgeInfo, halfExtents } from "../../../maze/portals";
import type { Corridor, Maze } from "../../../maze/types";

type Pt = readonly [number, number];

const STREET_WIDTH_M = 22;
const SAMPLE_M = 4;
const MIN_SHARE = 0.9;
export const CLOSE_JUNCTION_M = 12;

function samplePolyline(poly: readonly Pt[], n: number): Pt[] {
  const cum = [0];
  for (let i = 1; i < poly.length; i++) {
    cum.push(cum[i - 1]! + Math.hypot(poly[i]![0] - poly[i - 1]![0], poly[i]![1] - poly[i - 1]![1]));
  }
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const d = ((k + 0.5) / n) * total;
    while (seg < poly.length - 1 && cum[seg]! < d) seg++;
    const a = poly[seg - 1]!;
    const b = poly[seg]!;
    const len = cum[seg]! - cum[seg - 1]!;
    const t = len > 0 ? (d - cum[seg - 1]!) / len : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function distToPolyline(p: Pt, poly: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1]!;
    const b = poly[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

function share(a: Corridor, b: Corridor): number {
  const n = Math.max(3, Math.round(a.length / SAMPLE_M));
  const samples = samplePolyline(a.polyline, n);
  return samples.filter((s) => distToPolyline(s, b.polyline) < STREET_WIDTH_M).length / samples.length;
}

/** Corridor pairs where each lies at least 90% within 22 m of the other. */
export function carriagewayPairs(corridors: readonly Corridor[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < corridors.length; i++) {
    for (let j = i + 1; j < corridors.length; j++) {
      const a = corridors[i]!;
      const b = corridors[j]!;
      if (share(a, b) >= MIN_SHARE && share(b, a) >= MIN_SHARE) out.push(`${a.id} + ${b.id}`);
    }
  }
  return out;
}

/** Junction pairs closer than 12 m. */
export function closeJunctionPairs(maze: Maze): string[] {
  const out: string[] = [];
  for (let i = 0; i < maze.junctions.length; i++) {
    for (let j = i + 1; j < maze.junctions.length; j++) {
      const p = maze.junctions[i]!;
      const q = maze.junctions[j]!;
      if (Math.hypot(p.x - q.x, p.y - q.y) < CLOSE_JUNCTION_M) out.push(`${p.id} - ${q.id}`);
    }
  }
  return out;
}

/** Degree-1 junctions near the Bbox edge (not start or den) that are in no portal link. */
export function unpairedEdgeEnds(maze: Maze): number[] {
  const degree = new Map<number, number>();
  for (const c of maze.corridors) {
    degree.set(c.from, (degree.get(c.from) ?? 0) + 1);
    degree.set(c.to, (degree.get(c.to) ?? 0) + 1);
  }
  const covered = new Set<number>();
  for (const p of maze.portals ?? []) {
    covered.add(p.from);
    covered.add(p.to);
  }
  const { halfW, halfH } = halfExtents(maze.bbox);
  return maze.junctions
    .filter(
      (j) =>
        degree.get(j.id) === 1 &&
        j.id !== maze.puppyStart &&
        j.id !== maze.den &&
        edgeInfo(halfW, halfH, j).distance <= BOUNDARY_TOLERANCE_M &&
        !covered.has(j.id),
    )
    .map((j) => j.id);
}

/** True when the maze has none of the three bug symptoms (a non-bug input for the fix). */
export function isNonBugMaze(maze: Maze): boolean {
  return (
    closeJunctionPairs(maze).length === 0 &&
    unpairedEdgeEnds(maze).length === 0 &&
    carriagewayPairs(maze.corridors).length === 0
  );
}
