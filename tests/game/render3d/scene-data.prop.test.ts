// Feature: render-3d, Property 18: Scene data determinism
// **Validates: Requirements 14.3, 14.6, 6.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSceneData } from "../../../game/render3d/scene-data";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { mazeExtent } from "../../../game/render/extent";
import type { Maze } from "../../../maze/types";
import { propConfig } from "../../support/prop-config";

const coord = fc.integer({ min: 0, max: 30000 }).map((n) => n / 100);
const polylineArb = fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 5 });
const mazeArb = fc
  .record({
    seed: fc.integer({ min: 0, max: 0x7fffffff }),
    polylines: fc.array(polylineArb, { minLength: 1, maxLength: 4 }),
  })
  .map(({ seed, polylines }) => {
    const corridors = polylines.map((polyline, i) => ({ id: `c${i}`, from: i * 2, to: i * 2 + 1, length: 10, polyline }));
    const junctions = corridors.flatMap((c, i) => [
      { id: i * 2, x: (c.polyline[0] as readonly [number, number])[0], y: (c.polyline[0] as readonly [number, number])[1] },
      {
        id: i * 2 + 1,
        x: (c.polyline[c.polyline.length - 1] as readonly [number, number])[0],
        y: (c.polyline[c.polyline.length - 1] as readonly [number, number])[1],
      },
    ]);
    return {
      seed,
      junctions,
      corridors,
      treats: [{ corridorId: "c0", distance: 0 }],
      powerUps: [{ junctionId: 0 }],
    } as unknown as Maze;
  });

describe("buildSceneData", () => {
  it("Property 18: two calls return structurally identical data", () => {
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const a = buildSceneData(maze);
        const b = buildSceneData(maze);
        expect(b).toEqual(a);
        return true;
      }),
      propConfig("scene data determinism"),
    );
  });

  it("extent includes the ribbon half-width and sidewalk", () => {
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const d = buildSceneData(maze);
        const e = mazeExtent(maze);
        const reach = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
        return (
          Math.abs(d.extent.minX - (e.minX - reach)) < 1e-9 &&
          Math.abs(d.extent.maxY - (e.maxY + reach)) < 1e-9 &&
          d.lamps.length === maze.junctions.length &&
          d.treats.length === maze.treats.length &&
          d.powerUps.length === maze.powerUps.length
        );
      }),
      propConfig("scene data extent"),
    );
  });

  it("an empty maze gives empty data without error", () => {
    const d = buildSceneData({ seed: 1, junctions: [], corridors: [], treats: [], powerUps: [] } as unknown as Maze);
    expect(d.city).toBeNull();
    expect(d.trees).toEqual([]);
    expect(d.lamps).toEqual([]);
  });
});
