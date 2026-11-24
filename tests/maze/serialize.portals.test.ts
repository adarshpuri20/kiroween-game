import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GENERATOR_VERSION, generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { syntheticPortalMazes } from "./support/portal-synth";

// Task 8.5, Requirements 29.1, 29.2, 29.4, 29.6.
// Golden: Gaslamp, seed 0, portals removed, generatorVersion "1.0.0", serialised by the serialiser
// as it was before task 8.5 (captured from the code before the change: 44375 bytes).
// Re-pinned on purpose (task 3.10): the 1.2.0 generator builds a smaller Gaslamp maze (38 junctions, 59 corridors,
// 464 treats), so the same portal-free serialisation is now 42951 bytes. Old: 44375 bytes, sha256 f4b6fdcf....
// The key order and number formatting are still guarded byte for byte by the preservation goldens.
const GOLDEN_LENGTH = 42951;
const GOLDEN_SHA256 = "aa9dae0d8923ae83907d819f8fcedef8b8f69524ef2e1ae2f5016449de7b5e6d";

function gaslamp(): Maze {
  const r = generateMaze(GASLAMP_PRESET, 0);
  if (!r.ok) throw new Error("Gaslamp must generate");
  return r.value;
}

describe("serializeMaze portals", () => {
  it("GENERATOR_VERSION is 1.2.0", () => {
    expect(GENERATOR_VERSION).toBe("1.2.0");
    expect(gaslamp().generatorVersion).toBe("1.2.0");
  });

  it("a portal-free maze serialises to exactly the pre-8.5 bytes", () => {
    const { portals: _p, endCaps: _c, ...rest } = gaslamp();
    const text = serializeMaze({ ...rest, generatorVersion: "1.0.0" });
    expect(text.length).toBe(GOLDEN_LENGTH);
    expect(createHash("sha256").update(text).digest("hex")).toBe(GOLDEN_SHA256);
    expect(text).not.toContain("portals");
    expect(text).not.toContain("endCaps");
  });

  it("an empty portals array writes no key", () => {
    const { portals: _p, ...rest } = gaslamp();
    expect(serializeMaze({ ...rest, portals: [] })).toBe(serializeMaze(rest));
  });

  it("writes portals last, after den, with keys from, to, fromSide, toSide", () => {
    const m = gaslamp();
    const text = serializeMaze(m);
    expect(Object.keys(JSON.parse(text)).slice(-2)).toEqual(["den", "portals"]);
    // Old: one link, 10040852408 west to 10717988842 east. New: three links sorted by from; no endCaps key (no caps).
    expect(text.endsWith(
      `"portals":[` +
        `{"from":3843174826,"to":10040862974,"fromSide":"north","toSide":"west"},` +
        `{"from":3843174827,"to":10040862980,"fromSide":"north","toSide":"west"},` +
        `{"from":5757928693,"to":10040852408,"fromSide":"east","toSide":"west"}]}`,
    )).toBe(true);
  });

  it("writes endCaps after portals only when non-empty, and round trips them", () => {
    const m = gaslamp();
    const withCap: Maze = { ...m, endCaps: [{ junctionId: m.den, side: "west" }] };
    const text = serializeMaze(withCap);
    expect(Object.keys(JSON.parse(text)).slice(-2)).toEqual(["portals", "endCaps"]);
    expect(serializeMaze({ ...m, endCaps: [] })).toBe(serializeMaze(m));
    const parsed = parseMaze(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(serializeMaze(parsed.value)).toBe(text);
  });

  it("sorts portals by from", () => {
    const m: Maze = {
      ...gaslamp(),
      portals: [
        { from: 5, to: 9, fromSide: "north", toSide: "south" },
        { from: 2, to: 7, fromSide: "west", toSide: "east" },
      ],
    };
    const out = JSON.parse(serializeMaze(m)) as { portals: { from: number }[] };
    expect(out.portals.map((p) => p.from)).toEqual([2, 5]);
  });

  for (const { name, maze } of syntheticPortalMazes()) {
    it(`${name}: round trips with its portals byte for byte`, () => {
      expect(maze.portals?.length ?? 0).toBeGreaterThan(0);
      const text = serializeMaze(maze);
      const parsed = parseMaze(text);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.value.portals).toEqual(maze.portals);
      expect(serializeMaze(parsed.value)).toBe(text);
    });
  }

  it("round trips the Gaslamp maze with its portal byte for byte", () => {
    const m = gaslamp();
    expect(m.portals).toHaveLength(3); // old: 1
    const text = serializeMaze(m);
    const parsed = parseMaze(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value).toEqual(m);
    expect(serializeMaze(parsed.value)).toBe(text);
  });
});
