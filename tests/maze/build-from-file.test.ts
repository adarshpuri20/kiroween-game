import { describe, expect, it } from "vitest";
import { buildMazeFromFile } from "../../maze/build-from-file";
import { generateMaze } from "../../maze/generate";
import { serializeMaze } from "../../maze/serialize";
import { GASLAMP_PATH, GASLAMP_PRESET } from "./support/gaslamp";

describe("buildMazeFromFile", () => {
  it("builds the Gaslamp Maze, identical to generating from the parsed preset", () => {
    const fromFile = buildMazeFromFile(GASLAMP_PATH, 0);
    const direct = generateMaze(GASLAMP_PRESET, 0);
    expect(fromFile.ok).toBe(true);
    expect(direct.ok).toBe(true);
    if (fromFile.ok && direct.ok) expect(serializeMaze(fromFile.value)).toBe(serializeMaze(direct.value));
  });

  it("returns Invalid_Seed_Error for a bad Seed", () => {
    const r = buildMazeFromFile(GASLAMP_PATH, -5);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("invalid-seed");
  });

  it("returns a preset error for a missing file", () => {
    const r = buildMazeFromFile(`${GASLAMP_PATH}.does-not-exist`, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("preset");
  });
});
