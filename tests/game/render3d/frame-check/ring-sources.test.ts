// characters-feel-world task 14.1 (Requirements 37.2, 37.3, 37.6): FC5 ring pixels, their sources and the neighbouring actors.
// Synthetic frames only. The golden frame pins `ringMean`, `ringP95` and `ratio` to hand-computed values, and a reference copy
// of the ring loop as it was in metrics.ts before the move must give the same numbers.
// **Validates: Requirements 37.2, 37.3, 37.6**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { ACTOR_CLASSES, CLASS_ID, CLASS_NAMES, ringExcluded } from "../../../../game/render3d/frame-check/classes";
import type { ActorClass, ClassName } from "../../../../game/render3d/frame-check/classes";
import { luminance8, luminanceFrame, measureFrame } from "../../../../game/render3d/frame-check/metrics";
import type { OwnDiscMask } from "../../../../game/render3d/frame-check/own-disc-mask";
import { ringReports } from "../../../../game/render3d/frame-check/ring-report";
import { ringPixels, ringRegion } from "../../../../game/render3d/frame-check/ring-sources";
import { FC5_LUMINANCE_OFFSET, FC5_RING_PX, MIN_CLASS_PIXELS } from "../../../../game/render3d/frame-check/thresholds";

const W = 80;
const H = 60;

function blank(bg: ClassName, grey: number) {
  const rgba = new Uint8Array(W * H * 4);
  const ids = new Uint8Array(W * H).fill(CLASS_ID[bg]);
  for (let i = 0; i < W * H; i++) rgba.fill(grey, i * 4, i * 4 + 3);
  return { rgba, ids };
}
function paint(f: { rgba: Uint8Array; ids: Uint8Array }, c: ClassName, x: number, y: number, w: number, h: number, grey: number) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      f.ids[yy * W + xx] = CLASS_ID[c];
      f.rgba.fill(grey, (yy * W + xx) * 4, (yy * W + xx) * 4 + 3);
    }
  }
}
const rectMask = (x: number, y: number, w: number, h: number): OwnDiscMask => ({
  disc: { x: 0, z: 0, r: 0 }, poolRadius: 0, contains: (px, row) => px >= x && px < x + w && row >= y && row < y + h,
});
const measure = (f: { rgba: Uint8Array; ids: Uint8Array }, masks?: (OwnDiscMask | null)[]) =>
  measureFrame(f.rgba, f.ids, new Uint8Array(W * H * 4), W, H, undefined, masks);
const FRANKY = ACTOR_CLASSES.indexOf("actorFranky");

describe("ring sources (golden frame)", () => {
  const f = blank("asphalt", 40);
  paint(f, "actorFranky", 30, 20, 20, 20, 200);

  it("pins ringMean, ringP95 and ratio of an actor on flat asphalt to hand-computed values", () => {
    const a = measure(f).fc5.actors[FRANKY]!;
    const actor = luminance8(200, 200, 200);
    const ground = luminance8(40, 40, 40);
    expect(a.ringMean).toBeCloseTo(ground, 12); // a sum of identical values, so equal up to rounding
    expect(a.ringP95).toBe(ground);
    expect(a.actorMean).toBeCloseTo(actor, 12);
    expect(a.ratio).toBeCloseTo((actor + FC5_LUMINANCE_OFFSET) / (ground + FC5_LUMINANCE_OFFSET), 12);
    // 20x20 actor dilated by 12 on every side is 44x44, minus the 400 actor pixels.
    expect(a.ringPixels).toBe(44 * 44 - 400);
  });

  it("byClass sums to ringPixels, excluded counts the actor's own pixels, and there are no other actors", () => {
    const check = measure(f).fc5.actors;
    const [r] = [ringReports({ ids: f.ids, lum: luminanceFrame(f.rgba, W * H), width: W, height: H, actors: check })[FRANKY]!];
    expect(r.ringPixels).toBe(check[FRANKY]!.ringPixels);
    expect(r.byClass).toHaveLength(1);
    expect(r.byClass[0]).toMatchObject({ source: "asphalt", kind: "class", pixels: 44 * 44 - 400, share: 1 });
    expect(r.excluded).toEqual({ actorFranky: 400 });
    expect(r.otherActorsInRing).toEqual([]);
    expect(r.byEffect).toEqual([]);
    expect(r.ratioWithout).toEqual({ tension: check[FRANKY]!.ratio, deathLook: check[FRANKY]!.ratio });
  });

  it("hidden or too small actors have an empty ring report", () => {
    const rings = ringReports({ ids: f.ids, lum: luminanceFrame(f.rgba, W * H), width: W, height: H, actors: measure(f).fc5.actors });
    expect(rings).toHaveLength(5);
    expect(rings[0]!.byClass).toEqual([]);
    expect(rings[0]!.otherActorsInRing).toEqual([]);
  });

  it("another actor's pool in the ring is listed by name and reported as its own class", () => {
    const g = blank("asphalt", 40);
    paint(g, "actorFranky", 30, 20, 20, 20, 200);
    paint(g, "spotlightWoody", 52, 20, 6, 20, 120);
    const masks: (OwnDiscMask | null)[] = [rectMask(50, 0, 10, H), null, null, null, null];
    const rings = ringReports({ ids: g.ids, lum: luminanceFrame(g.rgba, W * H), width: W, height: H, actors: measure(g, masks).fc5.actors, masks });
    const r = rings[FRANKY]!;
    expect(r.otherActorsInRing).toEqual(["woody"]);
    // Task 14.4: the pool is no longer counted; it stays visible under `excluded`.
    expect(r.byClass.map((s) => s.source)).not.toContain("spotlightWoody");
    expect(r.excluded.spotlightWoody).toBeGreaterThan(0);
    expect(r.byClass.reduce((n, s) => n + s.pixels, 0)).toBe(r.ringPixels);
  });

  it("an effect-off frame gives byEffect rows and ratioWithout", () => {
    const lum = luminanceFrame(f.rgba, W * H);
    const off = Float64Array.from(lum).map((v) => v * 0.5);
    const check = measure(f).fc5.actors;
    const r = ringReports({
      ids: f.ids, lum, width: W, height: H, actors: check, without: { tension: { lum: off, ratios: [0, 0, 0, 0, 9.5] } },
    })[FRANKY]!;
    expect(r.byEffect.map((e) => e.source)).toEqual(["tension"]);
    expect(r.byEffect[0]!.pixels).toBe(r.ringPixels);
    expect(r.ratioWithout.tension).toBe(9.5);
    expect(r.ratioWithout.deathLook).toBe(check[FRANKY]!.ratio);
  });
});

/** The ring loop as it was inline in metrics.ts `actorCheck` before task 14.1, with the 14.4 rule (every actor's mask drops pixels). */
function referenceRing(name: ClassName, lum: Float64Array, ids: ArrayLike<number>, w: number, h: number, masks: readonly (OwnDiscMask | null)[]) {
  const id = CLASS_ID[name];
  let minX = w, maxX = -1, minY = h, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (ids[y * w + x] !== id) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const r = FC5_RING_PX;
  const x0 = Math.max(0, minX - r), x1 = Math.min(w - 1, maxX + r), y0 = Math.max(0, minY - r), y1 = Math.min(h - 1, maxY + r);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const rowHit = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (ids[(y + y0) * w + x + x0] !== id) continue;
    for (let xx = Math.max(0, x - r); xx <= Math.min(bw - 1, x + r); xx++) rowHit[y * bw + xx] = 1;
  }
  const near = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!rowHit[y * bw + x]) continue;
    for (let yy = Math.max(0, y - r); yy <= Math.min(bh - 1, y + r); yy++) near[yy * bw + x] = 1;
  }
  const excluded = new Uint8Array(CLASS_ID.other + 1);
  for (const e of ringExcluded(name as ActorClass)) excluded[CLASS_ID[e]] = 1;
  const values: number[] = [];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!near[y * bw + x]) continue;
    const i = (y + y0) * w + x + x0;
    const c = ids[i]!;
    if (c < excluded.length && excluded[c]) continue;
    if (masks.some((m) => m?.contains(x + x0 + 0.5, y + y0 + 0.5))) continue;
    values.push(lum[i]!);
  }
  return values;
}

/** Small deterministic generator for the property frames. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const BACKGROUND: ClassName[] = ["asphalt", "wall", "lampPool", "pickup", "other", "actorDisc", "spotlightWoody", "spotlightFranky", "sky", "kerb"];

function randomFrame(seed: number) {
  const rnd = lcg(seed);
  const f = blank("asphalt", 40);
  for (let i = 0; i < W * H; i++) {
    f.ids[i] = CLASS_ID[BACKGROUND[Math.floor(rnd() * BACKGROUND.length)]!];
    f.rgba.fill(Math.floor(rnd() * 256), i * 4, i * 4 + 3);
  }
  const masks: (OwnDiscMask | null)[] = [];
  ACTOR_CLASSES.forEach((c, a) => {
    if (rnd() < 0.6) paint(f, c, 6 + Math.floor(rnd() * 40), 6 + Math.floor(rnd() * 20), 18 + Math.floor(rnd() * 8), 18 + Math.floor(rnd() * 8), 150 + Math.floor(rnd() * 100));
    masks[a] = rnd() < 0.7 ? rectMask(Math.floor(rnd() * W), Math.floor(rnd() * H), 4 + Math.floor(rnd() * 20), 4 + Math.floor(rnd() * 20)) : null;
  });
  return { f, masks };
}

describe("Property 46: ring sources partition the ring", () => {
  it("ringPixels matches the pre-move loop, byClass partitions the ring, otherActorsInRing is exact", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), (seed) => {
        const { f, masks } = randomFrame(seed);
        const lum = luminanceFrame(f.rgba, W * H);
        const report = measure(f, masks);
        const before = JSON.stringify(report.fc5);
        const rings = ringReports({ ids: f.ids, lum, width: W, height: H, actors: report.fc5.actors, masks });
        expect(JSON.stringify(report.fc5)).toBe(before); // the report changes no FC5 value
        ACTOR_CLASSES.forEach((name, a) => {
          const check = report.fc5.actors[a]!;
          const ring = rings[a]!;
          if (check.pixels < MIN_CLASS_PIXELS) {
            expect(ring.byClass).toEqual([]);
            expect(ring.otherActorsInRing).toEqual([]);
            return;
          }
          const ref = referenceRing(name, lum, f.ids, W, H, masks);
          expect(ringPixels(name, f.ids, W, H, masks)).toHaveLength(ref.length);
          expect(check.ringPixels).toBe(ref.length);
          expect(check.ringMean).toBe(ref.length > 0 ? ref.reduce((s, v) => s + v, 0) / ref.length : 0);
          // byClass partition
          expect(ring.byClass.reduce((n, s) => n + s.pixels, 0)).toBe(check.ringPixels);
          if (check.ringPixels > 0) {
            expect(ring.byClass.reduce((n, s) => n + s.share, 0)).toBeCloseTo(1, 9);
            expect(ring.byClass.reduce((n, s) => n + s.meanLum * s.pixels, 0) / check.ringPixels).toBeCloseTo(check.ringMean, 9);
          }
          // other actors: brute force over the ring region
          const region = new Set(ringRegion(name, f.ids, W, H));
          const mine: number[] = [];
          for (let i = 0; i < W * H; i++) if (f.ids[i] === CLASS_ID[name]) mine.push(i);
          const near = (i: number) => mine.some((q) => Math.max(Math.abs((i % W) - (q % W)), Math.abs(Math.floor(i / W) - Math.floor(q / W))) <= FC5_RING_PX);
          for (let i = 0; i < W * H; i++) expect(region.has(i)).toBe(near(i));
          const expected = ACTOR_CLASSES.flatMap((c, j) => {
            if (j === a || !masks[j]) return [];
            for (const i of region) {
              const px = (i % W) + 0.5, row = Math.floor(i / W) + 0.5;
              if (masks[a]?.contains(px, row)) continue;
              if (masks[j]!.contains(px, row)) return [c.slice(5).toLowerCase()];
            }
            return [];
          });
          expect(ring.otherActorsInRing).toEqual(expected);
        });
      }),
      { numRuns: 15 },
    );
  });

  it("class names stay in step with the report keys", () => {
    expect(CLASS_NAMES).toContain("spotlightFranky");
  });
});
