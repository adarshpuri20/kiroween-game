import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildJunctionLabels, parseNamedWays } from "../../planner";
import { createPresetSource } from "../../mcp-server/presets";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../support/gaslamp";

describe("parseNamedWays", () => {
  it("parses a valid file", () => {
    const text = JSON.stringify({ ways: [{ name: "A St", points: [[0, 0], [1, 2]] }] });
    expect(parseNamedWays(text)).toEqual([{ name: "A St", points: [[0, 0], [1, 2]] }]);
  });

  it("gives [] when ways is missing or not an array", () => {
    expect(parseNamedWays("{}")).toEqual([]);
    expect(parseNamedWays(JSON.stringify({ ways: "x" }))).toEqual([]);
    expect(parseNamedWays("null")).toEqual([]);
  });

  it("skips entries with a non-string name or missing points", () => {
    const text = JSON.stringify({
      ways: [{ name: 5, points: [] }, { name: "B" }, null, { name: "C", points: [] }],
    });
    expect(parseNamedWays(text)).toEqual([{ name: "C", points: [] }]);
  });

  it("drops non-finite and malformed points", () => {
    const text = '{"ways":[{"name":"D","points":[[1,2],[null,3],[1],"x",[4,5]]}]}';
    expect(parseNamedWays(text)).toEqual([{ name: "D", points: [[1, 2], [4, 5]] }]);
  });

  it("gives [] for invalid JSON and empty text", () => {
    expect(parseNamedWays("{not json")).toEqual([]);
    expect(parseNamedWays("")).toEqual([]);
  });

  it.skipIf(!gaslampAvailable)(gaslampName("round-trips with buildJunctionLabels like the server preset"), () => {
    const maze = gaslampMaze!;
    const path = fileURLToPath(new URL("../../maze/presets/gaslamp.names.json", import.meta.url));
    const labels = buildJunctionLabels(maze, parseNamedWays(readFileSync(path, "utf8")));
    const loaded = createPresetSource().get(maze.neighbourhoodId);
    expect(loaded).not.toBeNull();
    expect(labels.size).toBeGreaterThan(0);
    expect([...labels.entries()]).toEqual([...loaded!.labels.entries()]);
  });
});
