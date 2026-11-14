// Feature: render-3d, Property 8: Footprint rules
// **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.11, 6.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BLOCK_CELLS,
  buildGrid,
  CELL,
  groupFootprints,
  STREET_REACH,
  streetMask,
} from "../../../game/render3d/footprints";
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
  it("Property 8: footprint cells are inside the box, off Street_Cells, unshared, 4 m wide", () => {
    fc.assert(
      fc.property(corridorsArb, (corridors) => {
        const box = boxOf(corridors);
        const grid = buildGrid(box);
        const mask = streetMask(grid, corridors);
        const feet = groupFootprints(grid, mask);
        const again = groupFootprints(grid, streetMask(grid, corridors));
        if (JSON.stringify(again) !== JSON.stringify(feet)) return false;
        const used = new Set<number>();
        for (const f of feet) {
          let minC = Infinity;
          let maxC = -Infinity;
          let minR = Infinity;
          let maxR = -Infinity;
          for (const i of f.cells) {
            if (used.has(i) || mask[i] !== 0) return false;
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

  it("Property 8: Street_Cell marking matches the 6.5 m distance rule", () => {
    fc.assert(
      fc.property(corridorsArb, (corridors) => {
        const grid = buildGrid(boxOf(corridors));
        const mask = streetMask(grid, corridors);
        for (let i = 0; i < mask.length; i++) {
          const c = i % grid.cols;
          const r = (i - c) / grid.cols;
          const cx = grid.minX + (c + 0.5) * CELL;
          const cy = grid.minY + (r + 0.5) * CELL;
          const d = Math.min(...corridors.map((k) => distToPolyline(cx, cy, k.polyline)));
          if (Math.abs(d - STREET_REACH) < 1e-6) continue;
          if ((mask[i] === 1) !== d < STREET_REACH) return false;
        }
        return true;
      }),
      propConfig("street mask"),
    );
  });

  it("an empty maze gives zero footprints and no error", () => {
    const grid = buildGrid({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
    expect(groupFootprints(grid, streetMask(grid, []))).toEqual([]);
    const wide = buildGrid({ minX: 0, minY: 0, maxX: 100, maxY: 100 });
    expect(groupFootprints(wide, streetMask(wide, []))).toEqual([]);
  });
});
