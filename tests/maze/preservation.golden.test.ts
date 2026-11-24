// Preservation (spec maze-dual-carriageway-and-wraps, task 2, Property 2): examples.
// The goldens were observed on the UNFIXED generator (1.1.0) and must not change when the fix lands.
// Comparisons ignore only `generatorVersion`, so they stay valid after task 3.8 bumps it.
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { carriagewayPairs, closeJunctionPairs, unpairedEdgeEnds } from "./support/bug-condition";
import { readGolden, withoutVersion } from "./support/preservation-golden";
import { preservationFixtures } from "./support/preservation-fixtures";

function build(name: string): Maze {
  const f = preservationFixtures().find((x) => x.name === name)!;
  const r = generateMaze(f.preset, f.seed, f.options);
  if (!r.ok) throw new Error(`${name} failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

describe("Preservation: golden mazes from the unfixed generator", () => {
  for (const f of preservationFixtures()) {
    describe(f.name, () => {
      const maze = build(f.name);

      it("is a non-bug input: no Carriageway_Pair, no junction pair under 12 m, no unpaired Edge_End", () => {
        expect(carriagewayPairs(maze.corridors)).toEqual([]);
        expect(closeJunctionPairs(maze)).toEqual([]);
        expect(unpairedEdgeEnds(maze)).toEqual([]);
      });

      it("equals the golden text apart from generatorVersion", () => {
        expect(withoutVersion(serializeMaze(maze))).toBe(withoutVersion(readGolden(f.golden)));
      });

      it("round trips through parseMaze and serializeMaze", () => {
        const text = serializeMaze(maze);
        const parsed = parseMaze(text);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.value).toEqual(maze);
        expect(serializeMaze(parsed.value)).toBe(text);
      });
    });
  }

  describe("grid-spurs: merge and dead-end rules", () => {
    const maze = build("grid-spurs");
    const ids = new Set(maze.junctions.map((j) => j.id));

    it("8 m merge: the node 5.7 m from a grid node is merged into it", () => {
      expect(ids.has(200)).toBe(false);
      expect(ids.has(12)).toBe(true);
      expect(maze.corridors.some((c) => c.id === "12-201")).toBe(true);
    });

    it("40 m dead-end threshold: 39 m and 25 m spurs are removed, 40 m and 41 m kept", () => {
      expect([100, 103].filter((id) => ids.has(id))).toEqual([]);
      expect([101, 102].filter((id) => ids.has(id))).toEqual([101, 102]);
    });

    it("12 m treat spacing option is honoured (20 m here): 60 m corridor has 3 treats", () => {
      expect(maze.treats.filter((t) => t.corridorId === "10-11").map((t) => t.distance)).toEqual([10, 30, 50]);
    });
  });

  describe("boundary-stubs: boundary-stub exception and wraps", () => {
    const maze = build("boundary-stubs");

    it("keeps the four 20 m stubs (under 40 m) because they end within 25 m of the Bbox edge", () => {
      const ids = new Set(maze.junctions.map((j) => j.id));
      expect([100, 101, 102, 103].every((id) => ids.has(id))).toBe(true);
    });

    it("links the stubs as two portal pairs, west-east and south-north", () => {
      expect(maze.portals).toEqual([
        { from: 100, to: 101, fromSide: "west", toSide: "east" },
        { from: 102, to: 103, fromSide: "south", toSide: "north" },
      ]);
    });
  });

  describe("old format: a Maze JSON with no portals and no endCaps", () => {
    const text = readGolden("grid-spurs.seed0.golden.json");

    it("has neither key", () => {
      expect(text).not.toContain('"portals"');
      expect(text).not.toContain('"endCaps"');
    });

    it("parses and serialises back to its old bytes", () => {
      const parsed = parseMaze(text);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.value.portals).toBeUndefined();
      expect(serializeMaze(parsed.value)).toBe(text);
    });

    it("writes no portals or endCaps key for an old-format maze with empty arrays", () => {
      const parsed = parseMaze(text);
      if (!parsed.ok) throw new Error("golden must parse");
      const out = serializeMaze({ ...parsed.value, portals: [] });
      expect(out).toBe(text);
    });
  });
});
