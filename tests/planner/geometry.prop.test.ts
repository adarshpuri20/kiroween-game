import fc from "fast-check";
import { describe, it } from "vitest";
import { cumulativeLengths, interpolate } from "../../planner/geometry";
import { propConfig } from "../support/prop-config";

type Point = [number, number];

const EPS = 1e-6;

const polylineArb = fc.array(
  fc.tuple(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: -1000, max: 1000 })),
  { minLength: 2, maxLength: 8 },
) as fc.Arbitrary<Point[]>;

function distToSegment(p: { x: number; y: number }, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2));
  return Math.hypot(p.x - (a[0] + t * dx), p.y - (a[1] + t * dy));
}

/** Arc positions at which `p` lies on the polyline (one candidate per segment containing it). */
function arcPositions(pl: Point[], cum: number[], p: { x: number; y: number }): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < pl.length; i++) {
    const a = pl[i] as Point;
    const b = pl[i + 1] as Point;
    if (distToSegment(p, a, b) <= EPS) {
      out.push((cum[i] ?? 0) + Math.hypot(p.x - a[0], p.y - a[1]));
    }
  }
  return out;
}

describe("Property 22: Interpolation follows the polyline", () => {
  // Feature: game-loop, Property 22: Interpolation follows the polyline
  // **Validates: Requirements 4.11, 14.16**
  it("stays on the polyline, matches the scaled distance and is monotone", () => {
    fc.assert(
      fc.property(
        polylineArb,
        fc.double({ min: 0.5, max: 2, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (pl, scale, f1, f2) => {
          const cum = cumulativeLengths(pl);
          const total = cum[cum.length - 1] ?? 0;
          const length = total * scale;
          const [fa, fb] = f1 <= f2 ? [f1, f2] : [f2, f1];
          const d1 = fa * length;
          const d2 = fb * length;
          const factor = length > 0 ? total / length : 0;
          const s1 = d1 * factor;
          const s2 = d2 * factor;

          const p1 = interpolate(pl, cum, s1);
          const p2 = interpolate(pl, cum, s2);

          for (const [p, s] of [
            [p1, s1],
            [p2, s2],
          ] as const) {
            // lies on the polyline, at arc position equal to the scaled distance
            const positions = arcPositions(pl, cum, p);
            if (positions.length === 0) return false;
            if (!positions.some((pos) => Math.abs(pos - s) <= 1e-6 * Math.max(1, total))) return false;
          }

          // monotone: moving further never moves the point more than the extra arc length,
          // and the start and end of the range hit the polyline ends
          const step = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          if (step > s2 - s1 + 1e-6 * Math.max(1, total)) return false;
          const first = pl[0] as Point;
          const last = pl[pl.length - 1] as Point;
          const start = interpolate(pl, cum, 0);
          const end = interpolate(pl, cum, length * factor);
          if (Math.hypot(start.x - first[0], start.y - first[1]) > EPS) return false;
          if (Math.hypot(end.x - last[0], end.y - last[1]) > EPS) return false;
          return true;
        },
      ),
      propConfig("Property 22: Interpolation follows the polyline"),
    );
  });

  it("arc position never decreases as the distance grows", () => {
    fc.assert(
      fc.property(polylineArb, fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 2, maxLength: 10 }), (pl, fs) => {
        const cum = cumulativeLengths(pl);
        const total = cum[cum.length - 1] ?? 0;
        const sorted = [...fs].sort((a, b) => a - b).map((f) => f * total);
        // Track the smallest arc position consistent with each point that is >= the previous one.
        let prev = -Infinity;
        for (const s of sorted) {
          const p = interpolate(pl, cum, s);
          const ok = arcPositions(pl, cum, p).filter((pos) => Math.abs(pos - s) <= 1e-6 * Math.max(1, total));
          if (ok.length === 0) return false;
          const pos = Math.max(...ok);
          if (pos < prev - 1e-6 * Math.max(1, total)) return false;
          prev = pos;
        }
        return true;
      }),
      propConfig("Property 22: Interpolation follows the polyline (monotone)"),
    );
  });
});
