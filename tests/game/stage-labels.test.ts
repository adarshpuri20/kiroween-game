import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMaze, parsePreset } from "../../maze";
import { buildStageLabels } from "../../game/stage-labels";

const presetText = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const namesText = readFileSync(new URL("../../maze/presets/gaslamp.names.json", import.meta.url), "utf8");

function gaslampMaze() {
  const parsed = parsePreset(presetText);
  if (!parsed.ok) throw new Error("preset failed");
  const built = generateMaze(parsed.value, 0);
  if (!built.ok) throw new Error("maze failed");
  return built.value;
}

describe("buildStageLabels", () => {
  it("empty text gives an empty map", () => {
    expect(buildStageLabels(gaslampMaze(), "").size).toBe(0);
  });

  it("malformed text gives an empty map without throwing", () => {
    expect(buildStageLabels(gaslampMaze(), "not json").size).toBe(0);
  });

  it("real Gaslamp text gives a non-empty map", () => {
    expect(buildStageLabels(gaslampMaze(), namesText).size).toBeGreaterThan(0);
  });

  it("is deterministic for the same input", () => {
    const maze = gaslampMaze();
    expect([...buildStageLabels(maze, namesText)]).toEqual([...buildStageLabels(maze, namesText)]);
  });
});
