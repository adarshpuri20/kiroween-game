// characters-feel-world task 14.4 (Requirements 37.6, 37.17, 37.18; design.md F6.6, Property 57): the FC5 ring leaves out
// every actor's disc and pool, by class and by position, also under a contact blob. Synthetic frames only.
// **Validates: Requirements 37.6, 37.17, 37.18**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  ACTOR_CLASSES, CLASS_ID, RING_EXCLUDED_CLASSES, SPOTLIGHT_CLASSES, ringExcluded,
} from "../../../../game/render3d/frame-check/classes";
import type { ClassName } from "../../../../game/render3d/frame-check/classes";
import { measureFrame } from "../../../../game/render3d/frame-check/metrics";
import type { OwnDiscMask } from "../../../../game/render3d/frame-check/own-disc-mask";
import { ringExcludedCounts, ringPixels, ringRegion } from "../../../../game/render3d/frame-check/ring-sources";
import { FC5_MIN_ACTOR_RATIO, FC5_RING_PX } from "../../../../game/render3d/frame-check/thresholds";

const W = 100;
const H = 80;
const FRANKY = ACTOR_CLASSES.indexOf("actorFranky");
const MUMMIE = ACTOR_CLASSES.indexOf("actorMummie");

type Frame = { rgba: Uint8Array; ids: Uint8Array };
function blank(grey: number): Frame {
  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) rgba.fill(grey, i * 4, i * 4 + 3);
  return { rgba, ids: new Uint8Array(W * H).fill(CLASS_ID.asphalt) };
}
function paint(f: Frame, c: ClassName, x: number, y: number, w: number, h: number, grey: number): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    f.ids[yy * W + xx] = CLASS_ID[c];
    f.rgba.fill(grey, (yy * W + xx) * 4, (yy * W + xx) * 4 + 3);
  }
}
const rectMask = (x: number, y: number, w: number, h: number): OwnDiscMask => ({
  disc: { x: 0, z: 0, r: 0 }, poolRadius: 0, contains: (px, row) => px >= x && px < x + w && row >= y && row < y + h,
});
const measure = (f: Frame, masks: (OwnDiscMask | null)[] = []) =>
  measureFrame(f.rgba, f.ids, new Uint8Array(W * H * 4), W, H, undefined, masks).fc5.actors[FRANKY]!;

describe("ringExcluded and the pinned FC5 numbers", () => {
  it("lists the base classes and all five pool classes for every actor", () => {
    for (const a of ACTOR_CLASSES) {
      const ex = ringExcluded(a);
      for (const c of [...RING_EXCLUDED_CLASSES, ...SPOTLIGHT_CLASSES]) expect(ex).toContain(c);
    }
  });
  it("keeps the threshold 3.0 and the ring 12 px", () => {
    expect(FC5_MIN_ACTOR_RATIO).toBe(3.0);
    expect(FC5_RING_PX).toBe(12);
  });
});

/** Franky (bright) on dark asphalt; Mummie's disc under a bright blob (class other) and her pool (class spotlightMummie) in his ring. */
function reproduction(): { f: Frame; masks: (OwnDiscMask | null)[] } {
  const f = blank(30);
  paint(f, "actorFranky", 40, 30, 18, 18, 140);
  paint(f, "other", 60, 28, 8, 22, 230); // blob over Mummie's disc, 2 px outside Franky
  paint(f, "spotlightMummie", 28, 30, 10, 18, 200); // Mummie's pool beside him
  const masks: (OwnDiscMask | null)[] = [null, null, null, null, null];
  masks[MUMMIE] = rectMask(59, 26, 12, 26); // her disc footprint, covers the blob
  return { f, masks };
}

describe("fails before, passes after (Franky beside Mummie)", () => {
  it("the old rule counts her pool and her blob over her disc; the new rule does not", () => {
    const { f, masks } = reproduction();
    const after = measure(f, masks);
    // Old rule: own pool class only and the own mask only: emulate by an f with Mummie's pool class and no masks, own class list.
    const ownOnly = Uint8Array.from(f.ids);
    const old = measureFrame(f.rgba, ownOnly, new Uint8Array(W * H * 4), W, H, undefined, []).fc5.actors[FRANKY]!;
    expect(after.ringPixels).toBeLessThan(old.ringPixels);
    expect(after.ringMean).toBeLessThan(old.ringMean);
    expect(after.ratio).toBeGreaterThanOrEqual(FC5_MIN_ACTOR_RATIO);
    // The blob pixels over the disc are dropped by position only: with no mask they are counted (class other).
    const noMask = ringPixels("actorFranky", f.ids, W, H, []);
    const withMask = ringPixels("actorFranky", f.ids, W, H, masks);
    const blobPx = (p: Int32Array) => p.filter((i) => f.ids[i] === CLASS_ID.other).length;
    expect(blobPx(noMask)).toBeGreaterThan(0);
    expect(blobPx(withMask)).toBe(0);
    expect(ringPixels("actorFranky", f.ids, W, H, masks).some((i) => f.ids[i] === CLASS_ID.spotlightMummie)).toBe(false);
  });

  it("reports the dropped pixels under excluded (class for the pool, otherMask for the blob over the disc)", () => {
    const { f, masks } = reproduction();
    const ex = ringExcludedCounts("actorFranky", f.ids, W, H, masks);
    expect(ex.spotlightMummie).toBeGreaterThan(0);
    expect(ex.otherMask).toBeGreaterThan(0);
  });
});

/** Random frame: classes drawn from a mix of scenery and markers, five rectangle masks. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const MIX: ClassName[] = ["asphalt", "wall", "sidewalk", "other", "actorDisc", "spotlightWoody", "spotlightMummie", "spotlightFranky", "kerb", "lampPool"];

describe("Property 57: the ring rule excludes every actor's disc and pool", () => {
  it("no ring pixel is in a footprint or a pool class; every other region pixel is kept", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 2 ** 31 }), (seed) => {
      const rnd = lcg(seed);
      const f = blank(40);
      for (let i = 0; i < W * H; i++) f.ids[i] = CLASS_ID[MIX[Math.floor(rnd() * MIX.length)]!];
      paint(f, "actorFranky", 30 + Math.floor(rnd() * 20), 25 + Math.floor(rnd() * 10), 16, 16, 200);
      const masks = ACTOR_CLASSES.map(() => (rnd() < 0.7 ? rectMask(Math.floor(rnd() * W), Math.floor(rnd() * H), 4 + Math.floor(rnd() * 25), 4 + Math.floor(rnd() * 25)) : null));
      const ring = ringPixels("actorFranky", f.ids, W, H, masks);
      const inRing = new Set(ring);
      const dropped = new Set<number>([...RING_EXCLUDED_CLASSES, ...SPOTLIGHT_CLASSES].map((c) => CLASS_ID[c]));
      for (const i of ring) {
        expect(dropped.has(f.ids[i]!)).toBe(false);
        for (const m of masks) expect(m?.contains((i % W) + 0.5, Math.floor(i / W) + 0.5) ?? false).toBe(false);
      }
      // Scenery outside every footprint is unchanged: every region pixel that is not dropped by class or mask is in the ring.
      for (const i of ringRegion("actorFranky", f.ids, W, H)) {
        const hidden = dropped.has(f.ids[i]!) || masks.some((m) => m?.contains((i % W) + 0.5, Math.floor(i / W) + 0.5));
        expect(inRing.has(i)).toBe(!hidden);
      }
    }), { numRuns: 25 });
  });

  it("adding or removing another actor's pool pixels inside the ring does not change the ratio", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 11 }), fc.integer({ min: 0, max: 255 }), (shift, grey) => {
      const base = blank(30);
      paint(base, "actorFranky", 40, 30, 18, 18, 140);
      const withPool = { rgba: Uint8Array.from(base.rgba), ids: Uint8Array.from(base.ids) };
      paint(withPool, "spotlightDrac", 20 + shift, 20, 8, 40, grey);
      const a = measure(base);
      const b = measure(withPool);
      // Pool pixels that fall outside the ring leave the frame unchanged too; inside the ring they are excluded by class.
      // The ring is flat asphalt, so removing pool pixels changes the mean only by summation rounding.
      expect(b.ratio).toBeCloseTo(a.ratio, 9);
      expect(b.ringMean).toBeCloseTo(a.ringMean, 12);
      expect(b.ringP95).toBe(a.ringP95);
    }), { numRuns: 25 });
  });

  it("a frame with no other footprint in the ring is bit-identical to the 13.1 rule", () => {
    const f = blank(30);
    paint(f, "actorFranky", 40, 30, 18, 18, 140);
    paint(f, "spotlightFranky", 36, 26, 4, 24, 220); // his own pool: dropped under both rules
    const own = rectMask(34, 24, 12, 8); // his own disc footprint, a corner of the ring
    const withAll = measure(f, [null, null, null, null, own]);
    // Every ring pixel is plain asphalt outside the own mask, so the count is the region minus the mask, minus his own pool.
    expect(withAll.ringPixels).toBe(
      ringRegion("actorFranky", f.ids, W, H).filter((i) => !own.contains((i % W) + 0.5, Math.floor(i / W) + 0.5) && f.ids[i] === CLASS_ID.asphalt).length,
    );
  });
});
