// characters-feel-world task 13.1 (Requirements 36.1 to 36.3): the geometric own-disc mask of the FC5 ring.
// **Validates: Requirements 36.1, 36.2, 36.3**
import { describe, expect, it } from "vitest";
import { CLASS_ID } from "../../../../game/render3d/frame-check/classes";
import { measureFrame } from "../../../../game/render3d/frame-check/metrics";
import { ownDiscMask, poolVisibleRadius, type OwnDiscMask } from "../../../../game/render3d/frame-check/own-disc-mask";
import { POOL_PEAK_ALPHA } from "../../../../game/render3d/ground-discs";

/** Ground coordinates are pixel coordinates: x is the column, z the row. */
const flat = (x: number, _y: number, z: number): [number, number] => [x, z];
const peak = POOL_PEAK_ALPHA;

describe("poolVisibleRadius", () => {
  it("is the part of the pool whose alpha passes the 0.01 cut, and 0 for a hidden pool", () => {
    const r = poolVisibleRadius({ x: 0, z: 0, r: 10, inner: 0.5, intensity: 1 }, peak);
    expect(r).toBeCloseTo(10 * (0.5 + 0.5 * (1 - Math.sqrt(0.01 / peak))), 6);
    expect(poolVisibleRadius({ x: 0, z: 0, r: 10, inner: 0.5, intensity: 0 }, peak)).toBe(0);
    expect(poolVisibleRadius({ x: 0, z: 0, r: 0, inner: 0.5, intensity: 1 }, peak)).toBe(0);
    expect(poolVisibleRadius(null, peak)).toBe(0);
  });
});

describe("ownDiscMask", () => {
  const mask = ownDiscMask({ x: 50, z: 50, r: 10 }, { x: 50, z: 50, r: 20, inner: 0.5, intensity: 1 }, 0, peak, flat);
  it("contains the disc inside and the pool beyond it, not the edge's outside", () => {
    expect(mask.contains(50, 50)).toBe(true); // disc centre
    expect(mask.contains(59.5, 50)).toBe(true); // just inside the disc edge
    expect(mask.contains(50, 50 + mask.poolRadius - 0.5)).toBe(true); // inside the pool, outside the disc
    expect(mask.contains(50, 50 + mask.poolRadius + 0.5)).toBe(false); // just outside the pool
    expect(mask.contains(5, 5)).toBe(false);
  });
  it("is empty for a hidden disc and falls back to the class rule when the outline cannot be projected", () => {
    expect(ownDiscMask({ x: 50, z: 50, r: 0 }, null, 0, peak, flat).contains(50, 50)).toBe(false);
    expect(ownDiscMask({ x: 50, z: 50, r: 5 }, null, 0, peak, () => null).contains(50, 50)).toBe(false);
  });
});

describe("FC5 ring with the own-disc mask (synthetic frame)", () => {
  const W = 100, H = 100;
  const DARK = 30, BRIGHT = 200;
  const mummie = CLASS_ID.actorMummie;
  /** Mummie fills columns and rows 40 to 59. Two bright `other` blobs: one over her own disc, one over another actor's disc. */
  function frame(): { rgba: Uint8Array; ids: Uint8Array } {
    const ids = new Uint8Array(W * H).fill(CLASS_ID.asphalt);
    const rgba = new Uint8Array(W * H * 4);
    const paint = (cx: number, cy: number, r: number): void => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) ids[y * W + x] = CLASS_ID.other;
    };
    paint(50, 66, 10); // blob over Mummie's own disc (radius 6)
    paint(33, 50, 4); // blob over another actor's disc (radius 4), touching the ring's left side
    for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) ids[y * W + x] = mummie;
    for (let i = 0; i < W * H; i++) {
      const v = ids[i] === mummie ? 255 : ids[i] === CLASS_ID.other ? BRIGHT : DARK;
      rgba.set([v, v, v, 255], i * 4);
    }
    return { rgba, ids };
  }
  const ownMask: OwnDiscMask = ownDiscMask({ x: 50, z: 66, r: 6 }, null, 0, peak, flat);
  const otherMask: OwnDiscMask = ownDiscMask({ x: 33, z: 50, r: 4 }, null, 0, peak, flat); // Wolfy's (index 1)
  const mummieCheck = (masks?: (OwnDiscMask | null)[]) => {
    const { rgba, ids } = frame();
    const emitters = new Uint8Array(W * H * 4);
    return measureFrame(rgba, ids, emitters, W, H, undefined, masks).fc5.actors[3]!;
  };

  it("without a mask the own disc under the blob counts in the ring (the fault)", () => {
    expect(mummieCheck().actor).toBe("actorMummie");
    expect(mummieCheck().ringMean).toBeGreaterThan(0.1); // dark ring 0.013, bright blob 0.58: the blob pulls the mean up
  });

  it("drops exactly the pixels inside the own disc, and only those", () => {
    const none = mummieCheck();
    const masked = mummieCheck([null, null, null, ownMask, null]);
    const { ids } = frame();
    // Expected: ring pixels (12 px Chebyshev ring, not the actor) whose centre is inside the own disc circle.
    let expected = 0;
    for (let y = 28; y <= 71; y++) for (let x = 28; x <= 71; x++) {
      if (ids[y * W + x] === mummie) continue;
      if (Math.hypot(x + 0.5 - 50, y + 0.5 - 66) <= 6) expected++;
    }
    expect(expected).toBeGreaterThan(50);
    expect(none.ringPixels - masked.ringPixels).toBeGreaterThanOrEqual(expected - 3);
    expect(none.ringPixels - masked.ringPixels).toBeLessThanOrEqual(expected + 3);
    expect(masked.ringMean).toBeLessThan(none.ringMean);
    expect(masked.ratio).toBeGreaterThan(none.ratio);
  });

  it("another actor's mask also drops its disc under a blob (task 14.4, design F6.6)", () => {
    const none = mummieCheck();
    const withOther = mummieCheck([null, otherMask, null, null, null]);
    expect(withOther.ringPixels).toBeLessThan(none.ringPixels);
    expect(withOther.ringMean).toBeLessThan(none.ringMean);
    // Both masks present: both blobs' disc pixels are gone, so more are removed than by the own mask alone.
    const both = mummieCheck([null, otherMask, null, ownMask, null]);
    expect(both.ringPixels).toBeLessThan(mummieCheck([null, null, null, ownMask, null]).ringPixels);
  });

  it("keeps the 12 px ring away from the masks: pixels outside every mask are unchanged", () => {
    const far = ownDiscMask({ x: 90, z: 5, r: 3 }, null, 0, peak, flat);
    const none = mummieCheck();
    const masked = mummieCheck([null, null, null, far, null]);
    expect(masked.ringPixels).toBe(none.ringPixels);
    expect(masked.ringMean).toBe(none.ringMean);
    expect(masked.ratio).toBe(none.ratio);
  });
});
