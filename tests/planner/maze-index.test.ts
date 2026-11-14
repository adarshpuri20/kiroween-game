import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, canonical, positionToXY } from "../../planner/maze-index";

// Junctions: 1 (0,0), 2 (10,0), 3 (10,10, Dead_End). Corridors: A 1-2, B 2-3, L loop at 1.
function makeMaze(reverse = false): Maze {
  const junctions = [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 10, y: 0 },
    { id: 3, x: 10, y: 10 },
  ];
  const corridors = [
    { id: "A", from: 1, to: 2, length: 10, polyline: [[0, 0], [10, 0]] as [number, number][] },
    { id: "B", from: 2, to: 3, length: 10.0004, polyline: [[10, 0], [10, 10]] as [number, number][] },
    {
      id: "L",
      from: 1,
      to: 1,
      length: 4,
      polyline: [[0, 0], [0, 2], [-2, 2], [0, 0]] as [number, number][],
    },
  ];
  const treats = [
    { corridorId: "A", distance: 8 },
    { corridorId: "A", distance: 2 },
    { corridorId: "B", distance: 5 },
  ];
  const powerUps = [{ junctionId: 3 }];
  return {
    generatorVersion: "t",
    attribution: "",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: reverse ? [...junctions].reverse() : junctions,
    corridors: reverse ? [...corridors].reverse() : corridors,
    treats: reverse ? [...treats].reverse() : treats,
    powerUps,
    puppyStart: 1,
    den: 2,
  };
}

describe("buildMazeIndex", () => {
  const index = buildMazeIndex(makeMaze());

  it("adds two incidences for a self-loop and 2 * corridors in total", () => {
    const at1 = index.incident.get(1) ?? [];
    expect(at1.map((i) => `${i.corridorId}:${i.end}`)).toEqual(["A:start", "L:start", "L:end"]);
    expect(at1[1]?.other).toBe(1);
    let total = 0;
    for (const list of index.incident.values()) total += list.length;
    expect(total).toBe(6);
  });

  it("gives a Dead_End degree 1", () => {
    expect(index.incident.get(3)?.length).toBe(1);
    expect(index.incident.get(3)?.[0]).toMatchObject({ corridorId: "B", end: "end", other: 2 });
  });

  it("derives lengthMm and headings", () => {
    const b = index.incident.get(2)?.find((i) => i.corridorId === "B");
    expect(b?.lengthMm).toBe(10000);
    expect(b?.heading).toEqual({ x: 0, y: 1 });
    const a = index.incident.get(2)?.find((i) => i.corridorId === "A");
    expect(a?.end).toBe("end");
    expect(a?.heading).toEqual({ x: -1, y: 0 });
  });

  it("sorts treats by distance and maps Power_Ups", () => {
    const maze = index.maze;
    const ds = (index.treatsByCorridor.get("A") ?? []).map((i) => maze.treats[i]?.distance);
    expect(ds).toEqual([2, 8]);
    expect(index.powerUpAt.get(3)).toBe(0);
    expect(index.powerUpAt.has(1)).toBe(false);
  });

  it("sorts incidences in UTF-16 order, independent of array order", () => {
    const fwd = buildMazeIndex(makeMaze(false));
    const rev = buildMazeIndex(makeMaze(true));
    for (const id of [1, 2, 3]) {
      expect(rev.incident.get(id)).toEqual(fwd.incident.get(id));
    }
    const upper = buildMazeIndex({
      ...makeMaze(),
      corridors: makeMaze().corridors.map((c) => ({ ...c, id: c.id === "A" ? "a" : c.id })),
    });
    expect((upper.incident.get(1) ?? []).map((i) => i.corridorId)).toEqual(["L", "L", "a"]);
  });
});

describe("positionToXY and canonical", () => {
  const index = buildMazeIndex(makeMaze());

  it("maps junction and corridor positions", () => {
    expect(positionToXY(index, { kind: "junction", junctionId: 2 })).toEqual({ x: 10, y: 0 });
    expect(positionToXY(index, { kind: "corridor", corridorId: "A", distance: 4 })).toEqual({ x: 4, y: 0 });
  });

  it("canonicalises distance 0 and length to the end Junction", () => {
    expect(canonical(index, { kind: "corridor", corridorId: "A", distance: 0 })).toEqual({
      kind: "junction",
      junctionId: 1,
    });
    expect(canonical(index, { kind: "corridor", corridorId: "A", distance: 10 })).toEqual({
      kind: "junction",
      junctionId: 2,
    });
    const mid = { kind: "corridor", corridorId: "A", distance: 3 } as const;
    expect(canonical(index, mid)).toBe(mid);
  });
});
