// Feature: render-3d-readability, Property 3: Street ribbons have the new widths and stay on the centreline
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.9, 9.9**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildStreets,
  SIDEWALK_WIDTH,
  STREET_WIDTH,
  type RibbonGeometry,
} from "../../../game/render3d/streets";
import { propConfig } from "../../support/prop-config";

// Centimetre grid: distinct points are at least 0.01 m apart, never merged as near-duplicates.
const coord = fc.integer({ min: -300000, max: 300000 }).map((n) => n / 100);
const point = fc.tuple(coord, coord);
const polylineArb = fc.array(point, { minLength: 2, maxLength: 12 });

/** True when some left/right vertex pair has its midpoint within `tol` of (x, -y) in the ground plane. */
function hasCentrePoint(r: RibbonGeometry, x: number, y: number, tol: number): boolean {
  const p = r.positions;
  for (let v = 0; v + 1 < p.length / 3; v += 2) {
    const at = (k: number): number => p[k] as number;
    const mx = (at(v * 3) + at((v + 1) * 3)) / 2;
    const mz = (at(v * 3 + 2) + at((v + 1) * 3 + 2)) / 2;
    if (Math.hypot(mx - x, mz + y) <= tol) return true;
  }
  return false;
}

describe("buildStreets", () => {
  it("Property 7: asphalt and sidewalk centrelines pass through every polyline point", () => {
    fc.assert(
      fc.property(polylineArb, (polyline) => {
        const g = buildStreets([{ polyline }]);
        const distinct = polyline.some((p, i) => {
          const prev = polyline[i - 1];
          return i > 0 && prev !== undefined && (p[0] !== prev[0] || p[1] !== prev[1]);
        });
        if (!distinct) return true;
        for (const [x, y] of polyline) {
          // Points within 1e-9 of their predecessor are merged, so skip those.
          if (!hasCentrePoint(g.asphalt, x, y, 1e-6)) return false;
          // Sidewalk strips sit 11 to 14 m beside the centreline (mitre scale 1 to 2), never on it.
          if (hasCentrePoint(g.sidewalk, x, y, 1e-6)) return false;
        }
        return true;
      }),
      propConfig("street centreline"),
    );
  });

  it("Property 7: polylines under two points give no geometry", () => {
    fc.assert(
      fc.property(fc.array(point, { maxLength: 1 }), (polyline) => {
        const g = buildStreets([{ polyline }]);
        return [g.asphalt, g.sidewalk].every((r) => r.positions.length === 0 && r.indices.length === 0);
      }),
      propConfig("short polylines"),
    );
  });

  it("Property 7: repeat calls give identical buffers, indices in range", () => {
    fc.assert(
      fc.property(fc.array(polylineArb, { maxLength: 4 }), (lines) => {
        const corridors = lines.map((polyline) => ({ polyline }));
        const a = buildStreets(corridors);
        const b = buildStreets(corridors);
        for (const k of ["asphalt", "sidewalk"] as const) {
          expect(Array.from(a[k].positions)).toEqual(Array.from(b[k].positions));
          expect(Array.from(a[k].indices)).toEqual(Array.from(b[k].indices));
          const count = a[k].positions.length / 3;
          for (const i of a[k].indices) if (i >= count) return false;
        }
        return true;
      }),
      propConfig("street determinism"),
    );
  });

  it("ribbons have the documented widths on a straight street", () => {
    const g = buildStreets([{ polyline: [[0, 0], [100, 0]] }]);
    const width = (r: RibbonGeometry) => Math.abs((r.positions[2] as number) - (r.positions[5] as number));
    expect(STREET_WIDTH).toBe(22);
    expect(SIDEWALK_WIDTH).toBe(3);
    expect(width(g.asphalt)).toBeCloseTo(STREET_WIDTH, 9);
    expect(width(g.asphalt)).toBeCloseTo(22, 9);
    // The sidewalk is two strips, one each side of the carriageway, 1.6 m wide each (12.4 to 14 m out).
    // Task 15.4 widened the kerb to 10.6 to 12.4 m, so the sidewalk starts at 12.4 m; its outer edge is unchanged.
    expect(width(g.sidewalk)).toBeCloseTo(SIDEWALK_WIDTH - 1.4, 9);
    const zs = Array.from({ length: g.sidewalk.positions.length / 3 }, (_, i) => g.sidewalk.positions[i * 3 + 2] as number);
    expect(Math.max(...zs)).toBeCloseTo(STREET_WIDTH / 2 + SIDEWALK_WIDTH, 9);
    expect(Math.min(...zs)).toBeCloseTo(-(STREET_WIDTH / 2 + SIDEWALK_WIDTH), 9);
  });

  it("sharp corners and reversals stay finite", () => {
    const g = buildStreets([
      { polyline: [[0, 0], [100, 0], [0, 1]] },
      { polyline: [[0, 0], [50, 0], [0, 0.0001]] },
      { polyline: [[0, 0], [0, 0], [10, 0], [10, 0]] },
    ]);
    for (const r of [g.asphalt, g.sidewalk]) {
      for (const v of r.positions) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("an empty list gives empty buffers", () => {
    const g = buildStreets([]);
    for (const r of [g.asphalt, g.sidewalk]) {
      expect(r.positions.length).toBe(0);
      expect(r.indices.length).toBe(0);
    }
  });
});
