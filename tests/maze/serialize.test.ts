import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { parseMaze } from "../../maze/parse-maze";
import { serializeMaze } from "../../maze/serialize";
import type { Maze } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

function gaslamp(): Maze {
  const r = generateMaze(GASLAMP_PRESET, 3);
  if (!r.ok) throw new Error("Gaslamp build failed");
  return r.value;
}

describe("serializeMaze", () => {
  it("serialise, parse, serialise gives the same bytes", () => {
    const first = serializeMaze(gaslamp());
    const parsed = parseMaze(first);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(serializeMaze(parsed.value)).toBe(first);
  });

  it("is compact JSON with the fixed key order", () => {
    const text = serializeMaze(gaslamp());
    expect(text).not.toContain("\n");
    expect(Object.keys(JSON.parse(text))).toEqual([
      "generatorVersion", "attribution", "neighbourhoodId", "seed", "bbox", "origin",
      "junctions", "corridors", "treats", "powerUps", "puppyStart", "den",
      "portals", // Gaslamp has one portal since task 8.2; old value had no "portals" key (task 8.5)
    ]);
  });

  it("does not mutate its input", () => {
    const m = gaslamp();
    const before = JSON.stringify(m);
    serializeMaze(m);
    expect(JSON.stringify(m)).toBe(before);
  });
});
