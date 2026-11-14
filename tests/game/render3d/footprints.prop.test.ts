// Feature: render-3d-readability, Property 4: Street_Cells and footprint cells never overlap
// **Validates: Requirements 3.1, 3.2, 3.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BLOCK_CELLS,
  buildGrid,
  CELL,
  groupFootprints,
  keepCell,
  MAX_CLEARANCE_QUERY,
  setbackMask,
  STREET_REACH,
  streetDistanceField,
} from "../../../game/render3d/footprints";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { propConfig } from "../../support/prop-config";

const coord = fc.integer({ min: 0, max: 40000 }).map((n) => n / 100);
const polylineArb = fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 6 });
const corridorsArb = fc.array(fc.record({ polyline: polylineArb }), { minLength: 1, maxLength: 5 });

function boxOf(corridors: { polyline: (readonly [number, number])[] }[]) {
  const xs = corridors.flatMap((c) => c.polyline.map((p) => p[0]));
  const ys = corridors.flatMap((c) => c.polyline.map((p) => p[1]));
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function distToPolyline(px: number, py: number, pl: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pl.length; i++) {
    const [ax, ay] = pl[i] as readonly [number, number];
    const [bx, by] = pl[i + 1] as readonly [number, number];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(ax + t * dx - px, ay + t * dy - py));
  }
  return best;
}

describe("footprints", () => {
  it("the street reach is derived from the street and sidewalk widths (14 m)", () => {
    expect(STREET_REACH).toBe(STREET_WIDTH / 2 + SIDEWALK_WIDTH);
    expect(STREET_REACH).toBe(14);
  });

  it("Property 4: footprint cells are inside the box, off Street_Cells, unshared, 4 m wide", () => {
    fc.assert(
      fc.property(corridorsArb, (corridors) => {
        const box = boxOf(corridors);
        const grid = buildGrid(box);
        const field = streetDistanceField(grid, corridors);
        const mask = setbackMask(field);
        const feet = groupFootprints(grid, mask);
        const again = groupFootprints(grid, setbackMask(streetDistanceField(grid, corridors)));
        if (JSON.stringify(again) !== JSON.stringify(feet)) return false;
        const used = new Set<number>();
        for (const f of feet) {
          let minC = Infinity;
          let maxC = -Infinity;
          let minR = Infinity;
          let maxR = -Infinity;
          for (const i of f.cells) {
            if (used.has(i) || mask[i] !== 0) return false;
            if ((field[i] as number) <= STREET_REACH) return false;
            used.add(i);
            const c = i % grid.cols;
            const r = (i - c) / grid.cols;
            minC = Math.min(minC, c);
            maxC = Math.max(maxC, c);
            minR = Math.min(minR, r);
            maxR = Math.max(maxR, r);
            const x0 = grid.minX + c * CELL;
            const y0 = grid.minY + r * CELL;
            if (x0 < box.minX || y0 < box.minY || x0 + CELL > box.maxX + 1e-9 || y0 + CELL > box.maxY + 1e-9) {
              return false;
            }
          }
          if (maxC - minC >= BLOCK_CELLS || maxR - minR >= BLOCK_CELLS) return false;
        }
        return true;
      }),
      propConfig("footprint rules"),
    );
  });

  it("Property 4: the distance field matches a brute-force distance to the polylines (capped at 30 m)", () => {
    fc.assert(
      fc.property(corridorsArb, (corridors) => {
        const grid = buildGrid(boxOf(corridors));
        const field = streetDistanceField(grid, corridors);
        for (let i = 0; i < field.length; i++) {
          const c = i % grid.cols;
          const r = (i - c) / grid.cols;
          const cx = grid.minX + (c + 0.5) * CELL;
          const cy = grid.minY + (r + 0.5) * CELL;
          const d = Math.min(MAX_CLEARANCE_QUERY, ...corridors.map((k) => distToPolyline(cx, cy, k.polyline)));
          if (Math.abs((field[i] as number) - d) > 1e-9) return false;
          if (keepCell(field[i] as number) && d <= STREET_REACH) return false;
        }
        return true;
      }),
      propConfig("distance field"),
    );
  });

  it("an empty maze gives zero footprints and no error", () => {
    const grid = buildGrid({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
    expect(groupFootprints(grid, setbackMask(streetDistanceField(grid, [])))).toEqual([]);
    const wide = buildGrid({ minX: 0, minY: 0, maxX: 100, maxY: 100 });
    expect(groupFootprints(wide, setbackMask(streetDistanceField(wide, [])))).toEqual([]);
  });
});
