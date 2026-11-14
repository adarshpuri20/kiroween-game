// monster-agents task 2.8: Junction labels from the preset names file.
// Requirements: 2.5, 3.4, 4.5, 6.6, 6.7, 6.8, 7.5
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { LABEL_RADIUS_M, buildJunctionLabels, type NamedWay, type NamesFile } from "../../planner/labels-build";
import { renderIntent } from "../../planner/intent";
import { labelFor } from "../../planner/labels";
import { GASLAMP_PRESET } from "../maze/support/gaslamp";

const maze = { junctions: [{ id: 0, x: 0, y: 0 }, { id: 1, x: 500, y: 0 }] };
const way = (name: string, x: number, y: number): NamedWay => ({ name, points: [[x, y], [x + 100, y]] });

describe("buildJunctionLabels", () => {
  it("gives the name for one street", () => {
    expect(buildJunctionLabels(maze, [way("Market St", 0, 0)]).get(0)).toBe("Market St");
  });

  it("gives `A & B` in sorted order for two streets", () => {
    const labels = buildJunctionLabels(maze, [way("Market St", 0, 0), way("5th Ave", 3, 4)]);
    expect(labels.get(0)).toBe("5th Ave & Market St");
  });

  it("uses the first two sorted names for three streets", () => {
    const labels = buildJunctionLabels(maze, [way("C St", 0, 0), way("A St", 0, 1), way("B St", 1, 0)]);
    expect(labels.get(0)).toBe("A St & B St");
  });

  it("counts a repeated name once", () => {
    const labels = buildJunctionLabels(maze, [way("A St", 0, 0), way("A St", 1, 1)]);
    expect(labels.get(0)).toBe("A St");
  });

  it("uses a 12 m radius", () => {
    expect(LABEL_RADIUS_M).toBe(12);
    expect(buildJunctionLabels(maze, [{ name: "In", points: [[12, 0]] }]).get(0)).toBe("In");
    expect(buildJunctionLabels(maze, [{ name: "Out", points: [[12.01, 0]] }]).has(0)).toBe(false);
  });

  it("gives no entry for no names, so the Intent says the next junction", () => {
    const labels = buildJunctionLabels(maze, [way("Far St", 0, 100)]);
    expect(labels.has(0)).toBe(false);
    expect(labels.has(1)).toBe(false);
    expect(renderIntent("cutting", labelFor(labels, 0))).toBe("cutting you off at the next junction");
  });

  it("is deterministic and independent of way order", () => {
    const ways = [way("B St", 0, 0), way("A St", 1, 0), way("C St", 500, 0)];
    const a = buildJunctionLabels(maze, ways);
    const b = buildJunctionLabels(maze, [...ways].reverse());
    expect([...a]).toEqual([...b]);
    expect([...a]).toEqual([...buildJunctionLabels(maze, ways)]);
  });
});

describe("Gaslamp names file", () => {
  const text = readFileSync("maze/presets/gaslamp.names.json", "utf8");
  const names = JSON.parse(text) as NamesFile;

  it("parses and its ways have names and points", () => {
    expect(names.neighbourhoodId).toMatch(/^gaslamp:/);
    expect(names.ways.length).toBeGreaterThan(0);
    for (const w of names.ways) {
      expect(w.name.trim().length).toBeGreaterThan(0);
      expect(w.points.length).toBeGreaterThan(0);
    }
  });

  it("labels most Gaslamp Junctions", () => {
    const built = generateMaze(GASLAMP_PRESET, 0);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(names.neighbourhoodId).toBe(built.value.neighbourhoodId);
    const labels = buildJunctionLabels(built.value, names.ways);
    expect(labels.size).toBeGreaterThan(built.value.junctions.length / 2);
  });
});
