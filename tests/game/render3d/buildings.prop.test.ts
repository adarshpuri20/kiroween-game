// Feature: render-3d-readability, Properties 4-6: heights, setback, determinism
// **Validates: Requirements 3.1-3.8, 3.10, 3.11, 7.1, 7.5, 9.3, 9.4**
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
import { TILT_DEG } from "../../../game/render3d/camera";
import { CELL, OCCLUSION_TAN } from "../../../game/render3d/footprints";
import { hash32 } from "../../../game/render3d/prng";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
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

type Pl = readonly (readonly [number, number])[];

// Exact distance from an axis-aligned rectangle to a segment: 0 if they cross, else the min of endpoint and corner distances.
function rectToPolyline(x0: number, y0: number, x1: number, y1: number, pl: Pl): number {
  let best = Infinity;
  const corners: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  for (let i = 0; i + 1 < pl.length; i++) {
    const [ax, ay] = pl[i] as readonly [number, number];
    const [bx, by] = pl[i + 1] as readonly [number, number];
    const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    if (inside(ax, ay) || inside(bx, by)) return 0;
    for (const [px, py] of [[ax, ay], [bx, by]] as const) {
      best = Math.min(best, Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1)));
    }
    for (const [cx, cy] of corners) {
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / len2));
      best = Math.min(best, Math.hypot(ax + t * dx - cx, ay + t * dy - cy));
    }
    // Segment crossing a rectangle edge gives distance 0.
    for (let k = 0; k < 4; k++) {
      const [px, py] = corners[k] as [number, number];
      const [qx, qy] = corners[(k + 1) % 4] as [number, number];
      const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      const d2 = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
      const d3 = (qx - px) * (ay - py) - (qy - py) * (ax - px);
      const d4 = (qx - px) * (by - py) - (qy - py) * (bx - px);
      if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
    }
  }
  return best;
}

describe("buildings", () => {
  it("Property 5: real distance from the asphalt edge is at least height * tan(OCCLUSION_ANGLE)", () => {
    // **Validates: Requirements 3.3, 3.4, 3.5**
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const grid = buildingGrid(maze);
        for (const s of buildBuildings(maze)) {
          if (!Number.isInteger(s.height) || s.height < MIN_HEIGHT || s.height > MAX_HEIGHT) return false;
          let real = Infinity;
          for (const cell of s.cells) {
            const c = cell % grid.cols;
            const r = (cell - c) / grid.cols;
            const x0 = grid.minX + c * CELL;
            const y0 = grid.minY + r * CELL;
            for (const k of maze.corridors) {
              real = Math.min(real, rectToPolyline(x0, y0, x0 + CELL, y0 + CELL, k.polyline as Pl));
            }
          }
          const setback = real - STREET_WIDTH / 2;
          if (setback + 1e-9 < s.height * OCCLUSION_TAN) return false;
          if (s.height * Math.tan((TILT_DEG * Math.PI) / 180) > setback + SIDEWALK_WIDTH + 1e-9) return false;
          if (s.clearance + 1e-9 < s.height * OCCLUSION_TAN) return false;
        }
        return true;
      }),
      propConfig("setback"),
    );
  });

  it("Property 6: building does not call Math.random and cells stay inside the bounding box", () => {
    // **Validates: Requirements 3.6, 3.7, 7.1, 7.5**
    const orig = Math.random;
    let calls = 0;
    Math.random = () => {
      calls++;
      return orig();
    };
    try {
      fc.assert(
        fc.property(mazeArb, (maze) => {
          const grid = buildingGrid(maze);
          const xs = maze.corridors.flatMap((k) => k.polyline.map((p) => p[0]));
          const ys = maze.corridors.flatMap((k) => k.polyline.map((p) => p[1]));
          for (const s of buildBuildings(maze)) {
            for (const cell of s.cells) {
              const c = cell % grid.cols;
              const r = (cell - c) / grid.cols;
              if (grid.minX + c * CELL < Math.min(...xs) - 1e-9) return false;
              if (grid.minY + r * CELL < Math.min(...ys) - 1e-9) return false;
              if (grid.minX + (c + 1) * CELL > Math.max(...xs) + 1e-9) return false;
              if (grid.minY + (r + 1) * CELL > Math.max(...ys) + 1e-9) return false;
            }
          }
          return true;
        }),
        propConfig("no random"),
      );
    } finally {
      Math.random = orig;
    }
    expect(calls).toBe(0);
  });

  it("Property 6: heights are integers 3..9, lit share is 15%..45%, and output repeats exactly", () => {
    fc.assert(
      fc.property(mazeArb, (maze) => {
        const a = buildBuildings(maze);
        const b = buildBuildings(maze);
        if (JSON.stringify(a.map(toPlain)) !== JSON.stringify(b.map(toPlain))) return false;
        for (const s of a) {
          if (!Number.isInteger(s.height) || s.height < MIN_HEIGHT || s.height > MAX_HEIGHT) return false;
          const n = s.litWindows.length;
          if (n === 0) continue;
          // With very few windows no whole number of lit windows lies in 15%..45%; the logic then lights the minimum.
          if (Math.ceil(MIN_LIT_SHARE * n) > Math.floor(MAX_LIT_SHARE * n)) continue;
          const lit = s.litWindows.reduce((m, v) => m + v, 0);
          const share = lit / n;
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
