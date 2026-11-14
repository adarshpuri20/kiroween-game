// Feature: render-3d, Property 2: World mapping round trip
// **Validates: Requirements 4.1, 4.2, 14.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hash32, mulberry32 } from "../../../game/render3d/prng";
import { toLocal, toScene } from "../../../game/render3d/world";
import { propConfig } from "../../support/prop-config";

describe("world mapping", () => {
  it("Property 2: toLocal(toScene(x, y, h)) equals (x, y); z = -y, x = x", () => {
    const coord = fc.double({ min: -1e5, max: 1e5, noNaN: true });
    fc.assert(
      fc.property(coord, coord, coord, (x, y, h) => {
        const s = toScene(x, y, h);
        const l = toLocal(s);
        return (
          Math.abs(l.x - x) <= 1e-9 && Math.abs(l.y - y) <= 1e-9 && s.z === -y + 0 && s.x === x && s.y === h
        );
      }),
      propConfig("world round trip"),
    );
  });

  it("toScene defaults height to 0", () => {
    expect(toScene(3, 4)).toEqual({ x: 3, y: 0, z: -4 });
  });
});

describe("prng", () => {
  it("mulberry32 is deterministic, in [0, 1), and matches known values", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const seqA = [a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b()];
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(seqA[0]).toBeCloseTo(0.9797282677609473, 12);
  });

  it("mulberry32 differs across seeds", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("hash32 is deterministic, unsigned 32-bit, and matches known values", () => {
    expect(hash32(1, 2)).toBe(hash32(1, 2));
    expect(hash32(1, 2)).not.toBe(hash32(2, 1));
    const pairs: Array<[number, number]> = [[0, 0], [-1, 5], [2 ** 31, 7]];
    for (const [a, b] of pairs) {
      const h = hash32(a, b);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(2 ** 32);
    }
    expect(hash32(0, 0)).toBe(0);
  });
});
