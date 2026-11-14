import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { fitTransform, toScreen } from "../../../game/render/layout";
import { propConfig } from "../../support/prop-config";

// Feature: game-loop, Property 27: Maze fits the Canvas
// **Validates: Requirements 14.2, 14.3**

const EPS = 1e-6;

const extentArb = fc
  .record({
    minX: fc.double({ min: -5000, max: 5000, noNaN: true }),
    minY: fc.double({ min: -5000, max: 5000, noNaN: true }),
    w: fc.double({ min: 1, max: 5000, noNaN: true }),
    h: fc.double({ min: 1, max: 5000, noNaN: true }),
  })
  .map(({ minX, minY, w, h }) => ({ minX, minY, maxX: minX + w, maxY: minY + h }));

const marginArb = fc.integer({ min: 0, max: 40 });
const sizeArb = fc.record({
  width: fc.integer({ min: 100, max: 3000 }),
  height: fc.integer({ min: 100, max: 3000 }),
});
const fracArb = fc.double({ min: 0, max: 1, noNaN: true });

describe("Property 27: Maze fits the Canvas", () => {
  it("maps every extent point inside the margins and keeps the aspect ratio", () => {
    fc.assert(
      fc.property(extentArb, sizeArb, marginArb, fracArb, fracArb, (extent, canvas, margin, fx, fy) => {
        const t = fitTransform(extent, canvas, margin);
        expect(t.scale).toBeGreaterThan(0);

        // Any point inside the extent (corners included via fx, fy in [0, 1]).
        const x = extent.minX + fx * (extent.maxX - extent.minX);
        const y = extent.minY + fy * (extent.maxY - extent.minY);
        const p = toScreen(t, x, y);
        expect(p.x).toBeGreaterThanOrEqual(margin - EPS);
        expect(p.x).toBeLessThanOrEqual(canvas.width - margin + EPS);
        expect(p.y).toBeGreaterThanOrEqual(margin - EPS);
        expect(p.y).toBeLessThanOrEqual(canvas.height - margin + EPS);

        // Aspect ratio unchanged: screen width / height equals extent width / height.
        const a = toScreen(t, extent.minX, extent.minY);
        const b = toScreen(t, extent.maxX, extent.maxY);
        const sw = Math.abs(b.x - a.x);
        const sh = Math.abs(b.y - a.y);
        const ew = extent.maxX - extent.minX;
        const eh = extent.maxY - extent.minY;
        expect(Math.abs(sw * eh - sh * ew)).toBeLessThanOrEqual(1e-6 * Math.max(1, sw * eh));

        // y is flipped: north (larger y) is higher on screen (smaller screen y).
        expect(b.y).toBeLessThan(a.y);
      }),
      propConfig("Property 27: fit and aspect"),
    );
  });

  it("resizing changes only the transform, not the extent", () => {
    fc.assert(
      fc.property(extentArb, sizeArb, sizeArb, marginArb, (extent, c1, c2, margin) => {
        const before = { ...extent };
        const t1 = fitTransform(extent, c1, margin);
        const t2 = fitTransform(extent, c2, margin);
        expect(extent).toEqual(before);
        // Recomputing for the first size gives the identical transform.
        expect(fitTransform(extent, c1, margin)).toEqual(t1);
        // The maze stays inside the second canvas too.
        const p = toScreen(t2, extent.maxX, extent.minY);
        expect(p.x).toBeLessThanOrEqual(c2.width - margin + EPS);
        expect(p.y).toBeLessThanOrEqual(c2.height - margin + EPS);
      }),
      propConfig("Property 27: resize"),
    );
  });
});
