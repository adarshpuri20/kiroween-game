// visual-pipeline-characters task 6.4: the Greyscale_Test frame helpers (ring, ratio, tier functions, placement, frame).
// **Validates: Requirements 16.4, 18.1, 18.4, 18.5**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BLOB_MAX_ALPHA } from "../../game/render3d/contact-blobs";
import { buildMazeIndex } from "../../planner/maze-index";
import { ID } from "./cpu-raster";
import { gaslampAvailable, gaslampMaze, gaslampName } from "./gaslamp";
import {
  ACTOR_IDS, ACTOR_NAMES, MIN_SEPARATION_M, RING_INNER, RING_OUTER, buildFrame, contactFactor, frameLuminance,
  groundRing, gtaoContactFactor, listCells, lowContactFactor, luminanceRatio, measureActor, mediumContactFactor,
  pickCell, placeActors, type IdBuffer,
} from "./readability-frame";

/** A `size` square id buffer of ENV with an Actor disc of radius `r` at (cx, cy) and a POOL block. */
function discBuffer(size: number, cx: number, cy: number, r: number, poolBlock: boolean): IdBuffer {
  const id = new Uint8Array(size * size).fill(ID.ENV);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) id[y * size + x] = ID.DRAC;
      else if (poolBlock && x < size / 3 && y < size / 3) id[y * size + x] = ID.POOL;
    }
  }
  return { width: size, height: size, id };
}

describe("groundRing and luminanceRatio", () => {
  it("returns only ENV pixels between 1.2 and 2.0 times the on-screen radius", () => {
    const buf = discBuffer(120, 70, 70, 12, true);
    const ring = groundRing(buf, ID.DRAC);
    expect(ring.pixels.length).toBeGreaterThan(100);
    for (const p of ring.pixels) {
      const d = Math.hypot((p % 120) + 0.5 - ring.cx, Math.floor(p / 120) + 0.5 - ring.cy);
      expect(buf.id[p]).toBe(ID.ENV);
      expect(d).toBeGreaterThanOrEqual(RING_INNER * ring.radiusPx);
      expect(d).toBeLessThanOrEqual(RING_OUTER * ring.radiusPx);
    }
  });

  it("leaves out other Actors, pool pixels and anything that is not ENV", () => {
    const buf = discBuffer(60, 20, 20, 6, true); // the POOL block overlaps the ring
    const ring = groundRing(buf, ID.DRAC);
    expect(Array.from(ring.pixels).some((p) => buf.id[p] === ID.POOL)).toBe(false);
    expect(buf.id.some((v) => v === ID.POOL)).toBe(true);
  });

  it("is empty for an id that is not on screen", () => {
    expect(groundRing(discBuffer(40, 20, 20, 5, false), ID.FRANKY).pixels).toHaveLength(0);
  });

  it("luminanceRatio equals (a + 0.05) / (r + 0.05)", () => {
    expect(luminanceRatio(0.205, 0.035)).toBeCloseTo(3, 12);
    expect(luminanceRatio(0.3, 0.06)).toBeCloseTo(0.35 / 0.11, 12);
    expect(luminanceRatio(0.1, 0.1)).toBe(1);
  });

  it("Feature: visual-pipeline-characters, Property 21: The ground ring and the luminance ratio are well formed", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 18 }), fc.integer({ min: 40, max: 80 }), fc.integer({ min: 40, max: 80 }), fc.boolean(),
        fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }),
        (r, cx, cy, pool, a, g) => {
          const buf = discBuffer(120, cx, cy, r, pool);
          const ring = groundRing(buf, ID.DRAC);
          const inRing = new Set(ring.pixels);
          for (let p = 0; p < buf.id.length; p++) {
            const d = Math.hypot((p % 120) + 0.5 - ring.cx, Math.floor(p / 120) + 0.5 - ring.cy);
            const should = buf.id[p] === ID.ENV && d >= RING_INNER * ring.radiusPx && d <= RING_OUTER * ring.radiusPx;
            if (should !== inRing.has(p)) return false;
          }
          const ratio = luminanceRatio(a, g);
          return Math.abs(ratio - (a + 0.05) / (g + 0.05)) < 1e-12 && (a - g < 1e-9 || ratio > 1);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("tier functions", () => {
  it("gtaoContactFactor is 1 beyond the 4 m radius, in (0, 1] inside and non-decreasing with distance", () => {
    expect(gtaoContactFactor(4)).toBe(1);
    expect(gtaoContactFactor(50)).toBe(1);
    expect(gtaoContactFactor(Infinity)).toBe(1);
    expect(gtaoContactFactor(0)).toBeCloseTo(0.15, 12);
    let prev = 0;
    for (let d = 0; d <= 6; d += 0.1) {
      const f = gtaoContactFactor(d);
      expect(f).toBeGreaterThan(0);
      expect(f).toBeLessThanOrEqual(1);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });

  for (const [name, fn] of [["medium", mediumContactFactor], ["low", lowContactFactor]] as const) {
    it(`${name} blob factor is darkest at the centre, 1 at and beyond the blob edge, and non-decreasing`, () => {
      expect(fn(0, 10)).toBeCloseTo(1 - BLOB_MAX_ALPHA, 12);
      expect(fn(5, 10)).toBe(1);
      expect(fn(40, 10)).toBe(1);
      expect(fn(1, 0)).toBe(1);
      let prev = 0;
      for (let d = 0; d <= 8; d += 0.25) {
        const f = fn(d, 10);
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
    });
  }

  it("contactFactor sends each tier to its own function", () => {
    expect(contactFactor("high", 1, 99, 10)).toBe(gtaoContactFactor(1));
    expect(contactFactor("medium", 99, 2, 10)).toBe(mediumContactFactor(2, 10));
    expect(contactFactor("low", 99, 2, 10)).toBe(lowContactFactor(2, 10));
  });
});

describe(gaslampName("placement"), () => {
  const maze = gaslampMaze;
  it.skipIf(!gaslampAvailable)("chooses junction and straight cells deterministically", () => {
    const a = listCells(maze!);
    const b = listCells(maze!);
    expect(a).toEqual(b);
    const index = buildMazeIndex(maze!);
    expect(a.junctions.length).toBeGreaterThan(0);
    expect(a.straights.length).toBeGreaterThan(0);
    for (const j of a.junctions) {
      expect(j.position.kind).toBe("junction");
      if (j.position.kind === "junction") expect(index.incident.get(j.position.junctionId)!.length).toBeGreaterThanOrEqual(3);
    }
    for (const s of a.straights) expect(s.position.kind).toBe("corridor");
    expect(pickCell(a.junctions, 0, maze!.seed)).toBe(a.junctions[0]);
    expect(pickCell(a.straights, 0, maze!.seed)).toBe(a.straights[0]);
    expect(pickCell(a.junctions, 3, maze!.seed)).toBe(pickCell(a.junctions, 3, maze!.seed));
    for (const variant of [0, 1, 2]) {
      for (const kind of ["junction", "straight"] as const) {
        const p1 = placeActors(maze!, "drac", kind, variant);
        expect(placeActors(maze!, "drac", kind, variant)).toEqual(p1);
        expect(p1.drac.kind).toBe(kind);
        expect(Object.keys(p1).sort()).toEqual([...ACTOR_NAMES].sort());
      }
    }
  });

  it.skipIf(!gaslampAvailable)("keeps the other Actors away from the subject", () => {
    const p = placeActors(maze!, "woody", "junction", 0);
    for (const n of ACTOR_NAMES) {
      if (n === "woody") continue;
      expect(Math.hypot(p[n].x - p.woody.x, p[n].y - p.woody.y)).toBeGreaterThanOrEqual(MIN_SEPARATION_M);
    }
  });
});

describe(gaslampName("frame at 1536x864"), () => {
  it.skipIf(!gaslampAvailable)("builds in well under a few seconds, draws every Actor and has a ring for each", () => {
    const size = { width: 1536, height: 864 };
    const t0 = performance.now();
    const frame = buildFrame(gaslampMaze!, size, placeActors(gaslampMaze!, "drac", "junction", 0));
    const lum = frameLuminance(frame, "high");
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(5000);
    for (const n of ACTOR_NAMES) {
      const m = measureActor(frame, "high", n, lum);
      expect(m.actorPixels, `${n} pixels`).toBeGreaterThan(50);
      expect(m.ringPixels, `${n} ring`).toBeGreaterThan(50);
      expect(Number.isFinite(m.ratio), `${n} ratio`).toBe(true);
      expect(frame.raster.id.includes(ACTOR_IDS[n])).toBe(true);
    }
    expect(frame.raster.id.includes(ID.ENV)).toBe(true);
    expect(frame.raster.id.includes(ID.PICKUP)).toBe(true);
  }, 30_000);

  it.skipIf(!gaslampAvailable)("is deterministic and the contact darkening only lowers luminance", () => {
    const size = { width: 640, height: 360 };
    const cells = placeActors(gaslampMaze!, "woody", "straight", 0);
    const a = buildFrame(gaslampMaze!, size, cells);
    const b = buildFrame(gaslampMaze!, size, cells);
    expect(Buffer.from(a.raster.id).equals(Buffer.from(b.raster.id))).toBe(true);
    const base = frameLuminance(a, "high");
    expect(base).toEqual(frameLuminance(b, "high"));
    for (const tier of ["medium", "low"] as const) {
      const t = frameLuminance(a, tier);
      let darker = 0;
      for (let p = 0; p < t.length; p++) {
        if (t[p]! > (a.base![p]! + 1e-9)) throw new Error(`pixel ${p} brightened at ${tier}`);
        if (t[p]! < a.base![p]!) darker++;
      }
      expect(darker).toBeGreaterThan(0);
    }
  }, 30_000);
});
