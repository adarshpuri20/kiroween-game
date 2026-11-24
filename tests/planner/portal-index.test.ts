import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, isPortalIncidence } from "../../planner/maze-index";
import { PORTAL_ID_PREFIX, PORTAL_LENGTH_MM } from "../../planner/types";
import { GASLAMP_PRESET } from "../maze/support/gaslamp";
import { MAZES } from "../support/portal-walk-support";

// Junctions 1 (west stub), 2 (hub), 3 (east stub). Corridors A 1-2, B 2-3.
function makeMaze(withPortal: boolean): Maze {
  const maze: Maze = {
    generatorVersion: "t",
    attribution: "",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: -10, y: 0 },
      { id: 2, x: 0, y: 0 },
      { id: 3, x: 10, y: 0 },
    ],
    corridors: [
      { id: "A", from: 1, to: 2, length: 10, polyline: [[-10, 0], [0, 0]] },
      { id: "B", from: 2, to: 3, length: 10, polyline: [[0, 0], [10, 0]] },
    ],
    treats: [{ corridorId: "A", distance: 5 }],
    powerUps: [{ junctionId: 2 }],
    puppyStart: 2,
    den: 2,
  };
  if (withPortal) maze.portals = [{ from: 1, to: 3, fromSide: "west", toSide: "east" }];
  return maze;
}

describe("planner index portal links", () => {
  const index = buildMazeIndex(makeMaze(true));

  it("adds two symmetric 1000 mm incidences per link with outward headings", () => {
    const at1 = index.incident.get(1)!.find(isPortalIncidence)!;
    const at3 = index.incident.get(3)!.find(isPortalIncidence)!;
    expect(at1).toMatchObject({ corridorId: "portal:1-3", end: "start", other: 3, lengthMm: PORTAL_LENGTH_MM, length: 1 });
    expect(at3).toMatchObject({ corridorId: "portal:1-3", end: "end", other: 1, lengthMm: PORTAL_LENGTH_MM, length: 1 });
    expect(at1.heading).toEqual({ x: -1, y: 0 });
    expect(at3.heading).toEqual({ x: 1, y: 0 });
    expect(index.portals.get("portal:1-3")).toEqual({ from: 1, to: 3, fromSide: "west", toSide: "east" });
  });

  it("keeps incidence lists sorted by (corridorId, end) and leaves corridors untouched", () => {
    expect(index.incident.get(1)!.map((i) => i.corridorId)).toEqual(["A", "portal:1-3"]);
    expect([...index.corridors.keys()]).toEqual(["A", "B"]);
    expect(index.treatsByCorridor.get("portal:1-3")).toBeUndefined();
  });

  it("gives a portal-free maze the same incidences, tables and an empty portal map", () => {
    const plain = buildMazeIndex(makeMaze(false));
    expect(plain.portals.size).toBe(0);
    for (const id of [1, 2, 3]) {
      expect(plain.incident.get(id)!.every((i) => !isPortalIncidence(i))).toBe(true);
      expect(index.incident.get(id)!.filter((i) => !isPortalIncidence(i))).toEqual(plain.incident.get(id));
    }
    expect(index.powerUpAt).toEqual(plain.powerUpAt);
    expect(index.treatsByCorridor).toEqual(plain.treatsByCorridor);
  });

  for (const { name, maze } of MAZES) {
    it(`${name}: every link gives two symmetric 1000 mm incidences and a portal-free index has none`, () => {
      const linked = buildMazeIndex(maze);
      expect(linked.portals.size).toBe(maze.portals?.length ?? 0);
      for (const l of maze.portals ?? []) {
        const a = linked.incident.get(l.from)!.filter(isPortalIncidence);
        const b = linked.incident.get(l.to)!.filter(isPortalIncidence);
        expect(a).toHaveLength(1);
        expect(b).toHaveLength(1);
        expect(a[0]).toMatchObject({ other: l.to, lengthMm: PORTAL_LENGTH_MM });
        expect(b[0]).toMatchObject({ other: l.from, lengthMm: PORTAL_LENGTH_MM });
      }
      const plain = buildMazeIndex(maze, { portals: false });
      expect(plain.portals.size).toBe(0);
      for (const incs of plain.incident.values()) expect(incs.some(isPortalIncidence)).toBe(false);
    });
  }

  // Old: one link (10040852408 to 10717988842). New (1.2.0): three links, six portal ends with one incidence each.
  it("Gaslamp: three links, and no real corridor id starts with the portal prefix", () => {
    const r = generateMaze(GASLAMP_PRESET, 0);
    if (!r.ok) throw new Error("Gaslamp must generate");
    const g = buildMazeIndex(r.value);
    expect(g.portals.size).toBe(3);
    for (const c of r.value.corridors) expect(c.id.startsWith(PORTAL_ID_PREFIX)).toBe(false);
    for (const l of r.value.portals ?? []) {
      for (const id of [l.from, l.to]) expect(g.incident.get(id)!.filter(isPortalIncidence)).toHaveLength(1);
    }
  });
});
