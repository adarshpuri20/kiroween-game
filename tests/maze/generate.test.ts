import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { DEFAULT_OPTIONS } from "../../maze/options";
import type { Maze } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

function gaslamp(seed = 0): Maze {
  const r = generateMaze(GASLAMP_PRESET, seed);
  if (!r.ok) throw new Error(`Gaslamp build failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

const totalLength = (m: Maze) => m.corridors.reduce((s, c) => s + c.length, 0);

describe("generateMaze on the real Gaslamp preset", () => {
  it("returns a Maze with enough Junctions, Corridors and Treats", () => {
    const r = generateMaze(GASLAMP_PRESET, 0);
    expect(r.ok).toBe(true);
    const m = gaslamp();
    expect(m.junctions.length).toBeGreaterThanOrEqual(DEFAULT_OPTIONS.minJunctions);
    expect(m.corridors.length).toBeGreaterThanOrEqual(1);
    expect(m.treats.length).toBeGreaterThanOrEqual(1);
    expect(m.neighbourhoodId).toBe("gaslamp:32.70900:-117.16370:32.71440:-117.15730");
    // Real stats, reported in the test output.
    console.log(
      "Gaslamp maze stats:",
      JSON.stringify({
        junctions: m.junctions.length,
        corridors: m.corridors.length,
        totalLengthM: Math.round(totalLength(m) * 10) / 10,
        treats: m.treats.length,
        powerUps: m.powerUps.map((p) => p.junctionId),
        puppyStart: m.puppyStart,
        den: m.den,
        neighbourhoodId: m.neighbourhoodId,
      }),
    );
  });

  it("gives equal counts and total length for the same Seed", () => {
    const a = gaslamp(7);
    const b = gaslamp(7);
    expect(b.junctions.length).toBe(a.junctions.length);
    expect(b.corridors.length).toBe(a.corridors.length);
    expect(totalLength(b)).toBe(totalLength(a));
    expect(b.treats.length).toBe(a.treats.length);
  });

  it("places the requested number of Power-Ups", () => {
    expect(gaslamp().powerUps.length).toBe(DEFAULT_OPTIONS.powerUpCount);
  });
});

describe("generateMaze errors", () => {
  it("returns Maze_Too_Small_Error with junctionCount 0 for an empty extract", () => {
    const empty = { ...GASLAMP_PRESET, extract: { nodes: [], ways: [] } };
    const r = generateMaze(empty, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe("maze-too-small");
      if (r.error.kind === "maze-too-small") {
        expect(r.error.junctionCount).toBe(0);
        expect(r.error.minJunctions).toBe(DEFAULT_OPTIONS.minJunctions);
      }
    }
  });

  it("returns Maze_Too_Small_Error when minJunctions exceeds the real Junction count", () => {
    const n = gaslamp().junctions.length;
    const r = generateMaze(GASLAMP_PRESET, 0, { minJunctions: n + 1 });
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.kind === "maze-too-small") expect(r.error.junctionCount).toBe(n);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 4294967296, "7", null, undefined])(
    "returns Invalid_Seed_Error for seed %s",
    (seed) => {
      const r = generateMaze(GASLAMP_PRESET, seed);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.kind).toBe("invalid-seed");
    },
  );
});
