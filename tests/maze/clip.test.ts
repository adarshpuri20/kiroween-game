import { describe, expect, it } from "vitest";
import { clipWays } from "../../maze/clip";
import type { OsmNode, OsmWay } from "../../maze/types";

const bbox = { south: 0, west: 0, north: 10, east: 10 };
const way = (id: number, nodes: number[]): OsmWay => ({ id, nodes, tags: { highway: "residential" } });
const inside = (id: number, lat = 5, lon = 5): OsmNode => ({ id, lat, lon });

describe("clipWays", () => {
  it("keeps a fully inside way as one segment", () => {
    const r = clipWays([way(1, [1, 2, 3])], [inside(1), inside(2), inside(3)], bbox);
    expect(r).toEqual([{ wayId: 1, nodeIds: [1, 2, 3] }]);
  });

  it("splits a way that leaves and re-enters into two segments", () => {
    const nodes = [inside(1), inside(2), inside(3, 50, 50), inside(4), inside(5)];
    const r = clipWays([way(1, [1, 2, 3, 4, 5])], nodes, bbox);
    expect(r).toEqual([
      { wayId: 1, nodeIds: [1, 2] },
      { wayId: 1, nodeIds: [4, 5] },
    ]);
  });

  it("treats nodes exactly on the bbox edge as inside", () => {
    const nodes = [inside(1, 0, 0), inside(2, 10, 10)];
    expect(clipWays([way(1, [1, 2])], nodes, bbox)).toEqual([{ wayId: 1, nodeIds: [1, 2] }]);
  });

  it("drops runs shorter than two nodes", () => {
    const nodes = [inside(1), inside(2, 50, 50), inside(3, 50, 50)];
    expect(clipWays([way(1, [1, 2, 3])], nodes, bbox)).toEqual([]);
  });

  it("treats a node missing from the node list as outside", () => {
    const r = clipWays([way(1, [1, 99, 2, 3])], [inside(1), inside(2), inside(3)], bbox);
    expect(r).toEqual([{ wayId: 1, nodeIds: [2, 3] }]);
  });

  it("treats a node without lat/lon as outside", () => {
    const r = clipWays([way(1, [1, 2, 3, 4])], [inside(1), { id: 2 }, inside(3), inside(4)], bbox);
    expect(r).toEqual([{ wayId: 1, nodeIds: [3, 4] }]);
  });

  it("treats NaN coordinates as outside", () => {
    const r = clipWays([way(1, [1, 2, 3, 4])], [inside(1), inside(2, NaN, 5), inside(3), inside(4)], bbox);
    expect(r).toEqual([{ wayId: 1, nodeIds: [3, 4] }]);
  });

  it("collapses consecutive repeated node IDs", () => {
    const r = clipWays([way(1, [1, 1, 2])], [inside(1), inside(2)], bbox);
    expect(r).toEqual([{ wayId: 1, nodeIds: [1, 2] }]);
  });

  it("returns no segments when there are no kept ways", () => {
    expect(clipWays([], [inside(1)], bbox)).toEqual([]);
  });

  it("does not mutate its inputs", () => {
    const ways = [way(1, [1, 2, 3])];
    const nodes = [inside(1), inside(2), inside(3, 50, 50)];
    const snap = JSON.stringify([ways, nodes]);
    clipWays(ways, nodes, bbox);
    expect(JSON.stringify([ways, nodes])).toBe(snap);
  });
});
