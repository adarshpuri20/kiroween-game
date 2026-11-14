// Synthetic_Maze_Arbitrary: builds a valid Maze object directly from fast-check values.
// The builder is pure; its only randomness is a seeded PRNG fed by a fast-check integer.

import fc from "fast-check";
import { placeTreats } from "../../maze/treats";
import type { Corridor, Junction, Maze, PowerUp, Treat } from "../../maze/types";
import type { Position } from "../../planner/types";

export const SYNTHETIC_TREAT_SPACING = 12;

export type SyntheticParams = {
  cols: number; // 3 to 7
  rows: number; // 3 to 7
  spacing: number; // 10 to 80 m
  seed: number; // drives every other choice
};

type Rng = {
  int: (lo: number, hi: number) => number; // inclusive
  chance: (p: number) => boolean;
  shuffle: <T>(items: readonly T[]) => T[];
};

/** mulberry32: small deterministic PRNG. */
function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  return { int, chance: (p) => next() < p, shuffle };
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

type Pt = [number, number];

/** Polyline from a to b with `bends` interior points pushed sideways by at least 1 m. */
function bentPolyline(a: Pt, b: Pt, bends: number, maxOffset: number, rng: Rng): Pt[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const out: Pt[] = [a];
  for (let i = 1; i <= bends; i++) {
    const t = i / (bends + 1);
    const off = rng.int(1, maxOffset) * (rng.chance(0.5) ? 1 : -1);
    out.push([round3(a[0] + dx * t - (dy / len) * off), round3(a[1] + dy * t + (dx / len) * off)]);
  }
  out.push(b);
  return out;
}

function polylineLength(points: readonly Pt[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  return round3(sum);
}

type Edge = { u: number; v: number }; // grid indices

/** Random spanning tree plus a random share of the other grid edges: connected by construction. */
function chooseEdges(cols: number, rows: number, rng: Rng): Edge[] {
  const all: Edge[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (c + 1 < cols) all.push({ u: k, v: k + 1 });
      if (r + 1 < rows) all.push({ u: k, v: k + cols });
    }
  }
  const parent = Array.from({ length: cols * rows }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  const kept: Edge[] = [];
  for (const e of rng.shuffle(all)) {
    const ru = find(e.u);
    const rv = find(e.v);
    if (ru !== rv) {
      parent[ru] = rv;
      kept.push(e);
    } else if (rng.chance(0.5)) {
      kept.push(e);
    }
  }
  return kept;
}

/** Shuffles the order of every Maze array. Returns a new Maze; the input is not changed. */
export function shuffleMazeArrays(maze: Maze, seed: number): Maze {
  const rng = makeRng(seed);
  return {
    ...maze,
    junctions: rng.shuffle(maze.junctions),
    corridors: rng.shuffle(maze.corridors),
    treats: rng.shuffle(maze.treats),
    powerUps: rng.shuffle(maze.powerUps),
  };
}

/** Pure builder: same params give the same Maze. */
export function buildSyntheticMaze(params: SyntheticParams): Maze {
  const { cols, rows, spacing } = params;
  const rng = makeRng(params.seed);
  const n = cols * rows;
  const maxOffset = Math.max(1, Math.floor(spacing / 3));

  // Shuffled Junction IDs: grid index k gets id ids[k].
  const ids = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const pos = (k: number): Pt => [(k % cols) * spacing, Math.floor(k / cols) * spacing];
  const junctions: Junction[] = ids.map((id, k) => ({ id, x: pos(k)[0], y: pos(k)[1] }));

  const corridors: Corridor[] = [];
  const usedIds = new Set<string>();
  const addBetween = (u: number, v: number, bends: number): void => {
    const lowFirst = ids[u]! <= ids[v]!;
    const lowK = lowFirst ? u : v;
    const highK = lowFirst ? v : u;
    const polyline = bentPolyline(pos(lowK), pos(highK), bends, maxOffset, rng);
    const base = `${ids[lowK]}-${ids[highK]}`;
    let id = base;
    for (let i = 2; usedIds.has(id); i++) id = `${base}~${i}`;
    usedIds.add(id);
    corridors.push({ id, from: ids[lowK]!, to: ids[highK]!, length: polylineLength(polyline), polyline });
  };

  const edges = chooseEdges(cols, rows, rng);
  for (const e of edges) addBetween(e.u, e.v, rng.int(0, 3));

  // Parallel Corridors: a second route between the same two Junctions, always with bends.
  for (let i = rng.int(0, 3); i > 0; i--) {
    const e = edges[rng.int(0, edges.length - 1)]!;
    addBetween(e.u, e.v, rng.int(1, 3));
  }

  // Self-loops: a small square that starts and ends at the same Junction.
  for (let i = rng.int(0, 2); i > 0; i--) {
    const k = rng.int(0, n - 1);
    const s = rng.int(4, 10);
    const [x, y] = pos(k);
    const polyline: Pt[] = [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
    const id = `${ids[k]}-${ids[k]}-${900 + i}`;
    usedIds.add(id);
    corridors.push({ id, from: ids[k]!, to: ids[k]!, length: polylineLength(polyline), polyline });
  }

  const treats: Treat[] = placeTreats(
    corridors.map((c) => ({ id: c.id, length: c.length })),
    SYNTHETIC_TREAT_SPACING,
  );

  const picks = rng.shuffle(ids);
  const powerUps: PowerUp[] = picks.slice(2, 2 + rng.int(1, 3)).map((junctionId) => ({ junctionId }));
  const maze: Maze = {
    generatorVersion: "synthetic",
    attribution: "© OpenStreetMap contributors",
    neighbourhoodId: "synthetic",
    seed: 0,
    bbox: { south: 0, west: 0, north: 0, east: 0 },
    origin: { lat: 0, lon: 0 },
    junctions,
    corridors,
    treats,
    powerUps,
    puppyStart: picks[0]!,
    den: picks[1]!,
  };
  return shuffleMazeArrays(maze, params.seed ^ 0x9e3779b9);
}

export const syntheticParamsArb: fc.Arbitrary<SyntheticParams> = fc.record({
  cols: fc.integer({ min: 3, max: 7 }),
  rows: fc.integer({ min: 3, max: 7 }),
  spacing: fc.integer({ min: 10, max: 80 }),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
});

/** Synthetic_Maze_Arbitrary. */
export const syntheticMazeArb: fc.Arbitrary<Maze> = syntheticParamsArb.map(buildSyntheticMaze);

/** A Position on a Junction or strictly inside a Corridor (0 < distance < length). */
export function positionArb(maze: Maze): fc.Arbitrary<Position> {
  const onJunction = fc
    .constantFrom(...maze.junctions)
    .map((j): Position => ({ kind: "junction", junctionId: j.id }));
  const midCorridor = fc
    .constantFrom(...maze.corridors)
    .chain((c) => midOf(c.id, c.length));
  return fc.oneof(onJunction, midCorridor);
}

function midOf(corridorId: string, length: number): fc.Arbitrary<Position> {
  const mm = Math.round(length * 1000);
  return fc
    .integer({ min: 1, max: mm - 1 })
    .map((d): Position => ({ kind: "corridor", corridorId, distance: d / 1000 }));
}

/** Pairs of Positions: any two, two on one Corridor, or the same Position twice. */
export function positionPairArb(maze: Maze): fc.Arbitrary<[Position, Position]> {
  const any = fc.tuple(positionArb(maze), positionArb(maze));
  const sameCorridor = fc
    .constantFrom(...maze.corridors)
    .chain((c) => fc.tuple(midOf(c.id, c.length), midOf(c.id, c.length)));
  const equal = positionArb(maze).map((p): [Position, Position] => [p, p]);
  return fc.oneof(any, sameCorridor, equal);
}
