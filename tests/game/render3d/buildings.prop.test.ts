// Feature: render-3d, Property 9: Heights and windows are deterministic and in range
// **Validates: Requirements 5.7, 6.6, 6.7, 6.8, 6.9, 6.10, 14.3, 14.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../../maze/types";
import {
  BAYS,
  buildBuildings,
  buildingGrid,
  FLOOR_HEIGHT,
  litWindowSet,
  MAX_HEIGHT,
  MAX_LIT_SHARE,
  mergeBuildingGeometry,
  MIN_HEIGHT,
  MIN_LIT_SHARE,
} from "../../../game/render3d/buildings";
import { hash32 } from "../../../game/render3d/prng";
import { windowLitAt } from "../../../game/render3d/window-texture";
import { propConfig } from "../../support/prop-config";

const coord = fc.integer({ min: 0, max: 30000 }).map((n) => n / 100);
const polylineArb = fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 5 });
const mazeArb = fc
  .record({
    seed: fc.integer({ min: 0, max: 0x7fffffff }),
    polylines: fc.array(polylineArb, { minLength: 1, maxLength: 4 }),
  })
  .map(
    ({ seed, polylines }) =>
      ({
        seed,
        junctions: [],
        corridors: polylines.map((polyline, i) => ({ id: `c${i}`, from: 0, to: 0, length: 1, polyline })),
        treats: [],
        powerUps: [],
      }) as unknown as Maze,
  );

describe("buildings", () => {
  it("Property 9: heights are integers 8..30, lit share is 15%..45%, and output repeats exactly", () => {
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const a = buildBuildings(maze);
        const b = buildBuildings(maze);
        if (JSON.stringify(a.map(toPlain)) !== JSON.stringify(b.map(toPlain))) return false;
        for (const s of a) {
          if (!Number.isInteger(s.height) || s.height < MIN_HEIGHT || s.height > MAX_HEIGHT) return false;
          if (s.litWindows.length === 0) continue;
          const lit = s.litWindows.reduce((n, v) => n + v, 0);
          const share = lit / s.litWindows.length;
          if (share < MIN_LIT_SHARE - 1e-12 || share > MAX_LIT_SHARE + 1e-12) return false;
        }
        return true;
      }),
      propConfig("heights and windows"),
    );
  });

  it("Property 9: merged geometry repeats exactly and the shader mask matches the lit set", () => {
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const grid = buildingGrid(maze);
        const specs = buildBuildings(maze);
        const m1 = mergeBuildingGeometry(grid, specs);
        const m2 = mergeBuildingGeometry(grid, specs);
        if (JSON.stringify(Array.from(m1.walls.positions)) !== JSON.stringify(Array.from(m2.walls.positions))) {
          return false;
        }
        let q = 0;
        for (const s of specs) {
          for (let e = 0; e < s.edges.length; e++, q++) {
            const mask = m1.walls.lit[q * 4] as number;
            for (let f = 0; f < s.floors; f++) {
              for (let bay = 0; bay < BAYS; bay++) {
                const expected = s.litWindows[(e * s.floors + f) * BAYS + bay] === 1;
                if (windowLitAt(mask, bay * 2 + 1, f * FLOOR_HEIGHT + 1.5) !== expected) return false;
              }
            }
          }
        }
        return q * 4 * 3 === m1.walls.positions.length;
      }),
      propConfig("merged walls"),
    );
  });
});

function toPlain(s: ReturnType<typeof buildBuildings>[number]) {
  return { ...s, edges: Array.from(s.edges), litWindows: Array.from(s.litWindows) };
}

describe("window hash and merging", () => {
  it("hash32 returns fixed known values", () => {
    expect([hash32(1, 0), hash32(12345, 7), hash32(0xdeadbeef, 99)]).toEqual([1834104592, 1772903981, 981680372]);
  });

  it("litWindowSet is deterministic and monotone in the threshold", () => {
    const a = litWindowSet(42, 0x40000000, 64);
    expect(Array.from(litWindowSet(42, 0x40000000, 64))).toEqual(Array.from(a));
    const wider = litWindowSet(42, 0x80000000, 64);
    for (let k = 0; k < 64; k++) expect((wider[k] as number) >= (a[k] as number)).toBe(true);
  });

  it("an empty maze gives no buildings", () => {
    expect(buildBuildings({ seed: 1, corridors: [], junctions: [] } as unknown as Maze)).toEqual([]);
  });

  it("merged buffer set is one wall buffer and one roof buffer whatever the building count", () => {
    const one = fc.sample(mazeArb, { numRuns: 1, seed: 1 })[0] as Maze;
    const many = {
      ...one,
      corridors: [0, 1, 2, 3, 4, 5].map((i) => ({
        id: `k${i}`,
        from: 0,
        to: 0,
        length: 1,
        polyline: [
          [i * 90, 0],
          [i * 90, 300],
        ] as [number, number][],
      })),
    } as Maze;
    for (const maze of [one, many]) {
      const merged = mergeBuildingGeometry(buildingGrid(maze), buildBuildings(maze));
      expect(Object.keys(merged).sort()).toEqual(["roofs", "walls"]);
    }
    expect(buildBuildings(many).length).toBeGreaterThan(1);
  });
});
