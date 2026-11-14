import { describe, expect, it } from "vitest";
import { selectWays } from "../../maze/select-ways";
import type { OsmWay } from "../../maze/types";

const way = (id: number, tags: Record<string, string>): OsmWay => ({ id, nodes: [1, 2], tags });

describe("selectWays", () => {
  it.each([
    "residential",
    "tertiary",
    "secondary",
    "primary",
    "unclassified",
    "living_street",
    "pedestrian",
  ])("keeps highway=%s", (highway) => {
    expect(selectWays([way(1, { highway })]).kept).toHaveLength(1);
  });

  it.each(["motorway", "trunk", "footway", "cycleway", "path", "track", "steps", "construction"])(
    "excludes highway=%s",
    (highway) => {
      expect(selectWays([way(1, { highway })]).kept).toHaveLength(0);
    },
  );

  it("excludes ways with no highway tag or no tags", () => {
    expect(selectWays([way(1, { name: "x" }), way(2, {})]).kept).toHaveLength(0);
  });

  it("keeps service only with a non-empty name", () => {
    const r = selectWays([
      way(1, { highway: "service", name: "Alley" }),
      way(2, { highway: "service" }),
      way(3, { highway: "service", name: "" }),
    ]);
    expect(r.kept.map((w) => w.id)).toEqual([1]);
  });

  it("excludes access=private and access=no but keeps other access values", () => {
    const r = selectWays([
      way(1, { highway: "residential", access: "private" }),
      way(2, { highway: "residential", access: "no" }),
      way(3, { highway: "residential", access: "yes" }),
      way(4, { highway: "residential", access: "customers" }),
    ]);
    expect(r.kept.map((w) => w.id)).toEqual([3, 4]);
  });

  it("excludes area=yes but keeps area=no", () => {
    const r = selectWays([
      way(1, { highway: "pedestrian", area: "yes" }),
      way(2, { highway: "pedestrian", area: "no" }),
    ]);
    expect(r.kept.map((w) => w.id)).toEqual([2]);
  });

  it("reports counts that sum to the input length, sorted by id", () => {
    const r = selectWays([
      way(9, { highway: "primary" }),
      way(3, { highway: "footway" }),
      way(5, { highway: "residential" }),
    ]);
    expect(r.kept.map((w) => w.id)).toEqual([5, 9]);
    expect(r.waysKept).toBe(2);
    expect(r.waysExcluded).toBe(1);
  });

  it("handles empty input", () => {
    expect(selectWays([])).toEqual({ kept: [], waysKept: 0, waysExcluded: 0 });
  });

  it("does not mutate the input", () => {
    const input = [way(9, { highway: "primary" }), way(2, { highway: "footway" }), way(1, { highway: "tertiary" })];
    const snapshot = JSON.parse(JSON.stringify(input));
    selectWays(input);
    expect(input).toEqual(snapshot);
  });
});
