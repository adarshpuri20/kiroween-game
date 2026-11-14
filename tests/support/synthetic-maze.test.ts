import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import {
  SYNTHETIC_TREAT_SPACING,
  buildSyntheticMaze,
  positionPairArb,
  shuffleMazeArrays,
  syntheticMazeArb,
} from "./synthetic-maze";

const mazes: Maze[] = fc.sample(syntheticMazeArb, { numRuns: 150, seed: 42 });

function isConnected(m: Maze): boolean {
  const adj = new Map<number, number[]>(m.junctions.map((j) => [j.id, []]));
  for (const c of m.corridors) {
    adj.get(c.from)!.push(c.to);
    adj.get(c.to)!.push(c.from);
  }
  const seen = new Set<number>([m.junctions[0]!.id]);
  const stack = [m.junctions[0]!.id];
  while (stack.length > 0) {
    for (const w of adj.get(stack.pop()!)!) {
      if (!seen.has(w)) {
        seen.add(w);
        stack.push(w);
      }
    }
  }
  return seen.size === m.junctions.length;
}

describe("syntheticMazeArb", () => {
  it("builds connected Mazes with unique IDs and valid references", () => {
    for (const m of mazes) {
      expect(isConnected(m)).toBe(true);
      const jIds = new Set(m.junctions.map((j) => j.id));
      expect(jIds.size).toBe(m.junctions.length);
      expect(new Set(m.corridors.map((c) => c.id)).size).toBe(m.corridors.length);
      for (const c of m.corridors) {
        expect(jIds.has(c.from) && jIds.has(c.to)).toBe(true);
        expect(c.from).toBeLessThanOrEqual(c.to);
      }
      expect(jIds.has(m.puppyStart) && jIds.has(m.den)).toBe(true);
      expect(m.puppyStart).not.toBe(m.den);
      expect(m.powerUps.length).toBeGreaterThanOrEqual(1);
      expect(m.powerUps.length).toBeLessThanOrEqual(3);
      expect(new Set(m.powerUps.map((p) => p.junctionId)).size).toBe(m.powerUps.length);
      expect(m.powerUps.every((p) => jIds.has(p.junctionId))).toBe(true);
    }
  });

  it("has a 3 to 7 by 3 to 7 grid and no zero-length Corridor", () => {
    for (const m of mazes) {
      expect(m.junctions.length).toBeGreaterThanOrEqual(9);
      expect(m.junctions.length).toBeLessThanOrEqual(49);
      for (const c of m.corridors) {
        expect(c.length).toBeGreaterThan(0);
        expect(c.polyline.length).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < c.polyline.length; i++) {
          const [a, b] = [c.polyline[i - 1]!, c.polyline[i]!];
          expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThan(0);
        }
      }
    }
  });

  it("keeps Treat spacing of 12 m and centres Treats on each Corridor", () => {
    for (const m of mazes) {
      const byCorridor = new Map<string, number[]>();
      for (const t of m.treats) {
        byCorridor.set(t.corridorId, [...(byCorridor.get(t.corridorId) ?? []), t.distance]);
      }
      for (const c of m.corridors) {
        const d = (byCorridor.get(c.id) ?? []).sort((a, b) => a - b);
        if (c.length <= SYNTHETIC_TREAT_SPACING) {
          expect(d).toHaveLength(0);
          continue;
        }
        expect(d).toHaveLength(Math.floor(c.length / SYNTHETIC_TREAT_SPACING));
        for (let i = 1; i < d.length; i++) {
          expect(Math.abs(d[i]! - d[i - 1]! - SYNTHETIC_TREAT_SPACING)).toBeLessThan(0.0025);
        }
        expect(Math.abs(d[0]! - (c.length - d[d.length - 1]!))).toBeLessThan(0.0025);
      }
    }
  });

  it("covers parallel Corridors, self-loops and Dead_Ends, with random array order", () => {
    const has = (pred: (m: Maze) => boolean) => mazes.some(pred);
    expect(has((m) => m.corridors.some((c) => c.id.includes("~")))).toBe(true);
    expect(has((m) => m.corridors.some((c) => c.from === c.to))).toBe(true);
    expect(
      has((m) => {
        const deg = new Map<number, number>();
        for (const c of m.corridors) {
          deg.set(c.from, (deg.get(c.from) ?? 0) + 1);
          deg.set(c.to, (deg.get(c.to) ?? 0) + 1);
        }
        return m.junctions.some((j) => deg.get(j.id) === 1);
      }),
    ).toBe(true);
    const sorted = (m: Maze) => m.junctions.every((j, i) => i === 0 || m.junctions[i - 1]!.id < j.id);
    expect(has((m) => !sorted(m))).toBe(true);
  });

  it("is deterministic and shuffleMazeArrays keeps the same content", () => {
    const params = { cols: 4, rows: 5, spacing: 30, seed: 7 };
    expect(buildSyntheticMaze(params)).toEqual(buildSyntheticMaze(params));
    const m = mazes[0]!;
    const s = shuffleMazeArrays(m, 1);
    expect(s).not.toBe(m);
    expect([...s.corridors].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual(
      [...m.corridors].sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    expect(s.treats).toHaveLength(m.treats.length);
  });

  it("generates Positions that lie strictly inside Corridors or on Junctions", () => {
    const m = mazes[3]!;
    const pairs = fc.sample(positionPairArb(m), { numRuns: 100, seed: 1 });
    const byId = new Map(m.corridors.map((c) => [c.id, c]));
    const jIds = new Set(m.junctions.map((j) => j.id));
    for (const p of pairs.flat()) {
      if (p.kind === "junction") expect(jIds.has(p.junctionId)).toBe(true);
      else {
        const c = byId.get(p.corridorId)!;
        expect(p.distance).toBeGreaterThan(0);
        expect(p.distance).toBeLessThan(c.length);
      }
    }
  });
});
