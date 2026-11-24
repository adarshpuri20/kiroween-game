// characters-feel-world task 15.10, part A: the pure parts of the dev-only FC5 ring dump (frame-check/ring-dump.ts).
// **Validates: Requirements 37.2, 37.3**
import { describe, expect, it } from "vitest";
import { CLASS_ID } from "../../../game/render3d/frame-check/classes";
import type { OwnDiscMask } from "../../../game/render3d/frame-check/own-disc-mask";
import {
  actorBounds, boxesTouch, buildRingDump, cropBox, DUMP_COLUMNS, ellipseBox, idColour, projectEllipse, type DumpLight,
} from "../../../game/render3d/frame-check/ring-dump";
import { ringPixels } from "../../../game/render3d/frame-check/ring-sources";

const W = 60, H = 40;
/** Frame buffer rows run bottom-up. Wolfy: a 3x3 block at x 20..22, rows 15..17. */
function frame(): { ids: Uint8Array; lum: Float64Array } {
  const ids = new Uint8Array(W * H).fill(CLASS_ID.asphalt);
  const lum = new Float64Array(W * H).fill(0.05);
  for (let row = 15; row <= 17; row++) for (let x = 20; x <= 22; x++) ids[row * W + x] = CLASS_ID.actorWolfy;
  ids[15 * W + 10] = CLASS_ID.spotlightWoody; // a spotlight pool pixel in the ring region
  lum[20 * W + 12] = 0.9; // the brightest unexplained pixel: x 12, row 20, so y = 39 - 20 = 19
  return { ids, lum };
}
/** Woody's disc and pool cover every pixel with x >= 30. */
const woodyMask: OwnDiscMask = { disc: { x: 0, z: 0, r: 1 }, poolRadius: 1, contains: (px) => px >= 30 };
const masks = [woodyMask, null, null, null, null];
const meta = { tick: 3060, tier: "high", scenario: "play", phase: "playing" };

describe("buildRingDump", () => {
  const { ids, lum } = frame();
  const lights: DumpLight[] = [
    { kind: "pool", actor: "woody", index: 5, centreM: { x: 1, z: 2 }, radiusM: 3, screen: { cx: 40, cy: 20, rx: 6, ry: 3 } },
    { kind: "lamp", actor: null, index: 0, centreM: { x: 0, z: 0 }, radiusM: 2, screen: { cx: 15, cy: 20, rx: 4, ry: 2 } },
    { kind: "lamp", actor: null, index: 1, centreM: { x: 0, z: 0 }, radiusM: 2, screen: { cx: 55, cy: 2, rx: 2, ry: 1 } },
  ];
  const d = buildRingDump({ actor: "actorWolfy", ids, lum, width: W, height: H, masks, lights, meta });

  it("lists the whole 12 px ring region, with the same counted set as the FC5 ring", () => {
    expect(d.summary.regionPixels).toBe(27 * 27);
    expect(d.pixels).toHaveLength(27 * 27);
    expect(d.columns).toEqual(DUMP_COLUMNS);
    expect(d.pixels.filter((p) => p[5] === 1)).toHaveLength(ringPixels("actorWolfy", ids, W, H, masks).length);
    expect(d.summary.ringPixels).toBe(27 * 27 - 9 - 1 - 5 * 27);
  });

  it("partitions the region by source, and the sources add up to the region", () => {
    const by = Object.fromEntries(d.summary.bySource.map((s) => [s.source, s.pixels]));
    expect(by).toEqual({ counted: 584, "otherMask:woody": 135, "excluded:actorWolfy": 9, "excluded:spotlightWoody": 1 });
    expect(d.summary.bySource.reduce((s, r) => s + r.pixels, 0)).toBe(d.summary.regionPixels);
    expect(d.summary.byClass.reduce((s, r) => s + r.pixels, 0)).toBe(d.summary.regionPixels);
    expect(d.summary.byClass.find((c) => c.class === "asphalt")!.counted).toBe(584);
  });

  it("flags masked pixels with the covering actor and uses y down from the top", () => {
    const masked = d.pixels.find((p) => p[0] === 31 && p[1] === H - 1 - 20)!;
    expect(masked[4]).toBe(0);
    expect(d.actors[0]).toBe("woody");
    const free = d.pixels.find((p) => p[0] === 12)!;
    expect(free[4]).toBe(-1);
    expect(d.summary.brightestCounted[0]).toMatchObject({ x: 12, y: 19, cls: "asphalt", mask: -1 });
    expect(d.summary.brightestCounted[0]!.lum).toBeCloseTo(0.9, 6);
    // Ring mean = mean of counted luminance: 583 x 0.05 + 0.9.
    expect(d.summary.ringMean).toBeCloseTo((583 * 0.05 + 0.9) / 584, 6);
  });

  it("reports the actor's projected bounds (y down) and keeps Woody's pool and the nearby lamp only", () => {
    expect(d.actorBounds.wolfy).toEqual({ minX: 20, maxX: 22, minY: H - 1 - 17, maxY: H - 1 - 15, pixels: 9 });
    expect(d.actorBounds.woody).toBeNull();
    expect(d.lights.map((l) => l.index)).toEqual([5, 0]);
    expect(d.ringBox).toEqual({ minX: 8, maxX: 34, minY: H - 1 - 29, maxY: H - 1 - 3 });
  });

  it("is deterministic: the same input gives the same dump", () => {
    expect(buildRingDump({ actor: "actorWolfy", ids, lum, width: W, height: H, masks, lights, meta })).toEqual(d);
  });

  it("an actor with no pixel gives an empty dump", () => {
    const e = buildRingDump({ actor: "actorDrac", ids, lum, width: W, height: H, masks, lights, meta });
    expect(e.pixels).toEqual([]);
    expect(e.ringBox).toBeNull();
    expect(e.summary.ringMean).toBe(0);
  });
});

describe("projection and crop helpers", () => {
  it("projectEllipse turns the circle into a y-down ellipse and returns null for a hidden or off-screen circle", () => {
    const project = (x: number, _y: number, z: number): [number, number] => [100 + 10 * x, 30 + 5 * z];
    expect(projectEllipse(2, 4, 3, 0, project, 100)).toEqual({ cx: 120, cy: 100 - 50, rx: 30, ry: 15 });
    expect(projectEllipse(2, 4, 0, 0, project, 100)).toBeNull();
    expect(projectEllipse(2, 4, 3, 0, () => null, 100)).toBeNull();
  });

  it("ellipseBox, boxesTouch and cropBox", () => {
    const b = ellipseBox({ cx: 10, cy: 20, rx: 4, ry: 6 });
    expect(b).toEqual({ minX: 4, maxX: 16, minY: 14, maxY: 26 });
    expect(boxesTouch(b, { minX: 16, maxX: 30, minY: 0, maxY: 14 })).toBe(true);
    expect(boxesTouch(b, { minX: 17, maxX: 30, minY: 0, maxY: 30 })).toBe(false);
    expect(cropBox({ minX: 2, maxX: 50, minY: 5, maxY: 38 }, 8, W, H)).toEqual({ minX: 0, maxX: 58, minY: 0, maxY: 39 });
  });

  it("actorBounds finds each actor class and idColour is fixed and distinct per class", () => {
    const { ids } = frame();
    expect(actorBounds(ids, W, H).wolfy!.pixels).toBe(9);
    const colours = [0, 1, 2, 3, 4, 5, 18, 19, 20, 25, 30].map((i) => idColour(i).join(","));
    expect(new Set(colours).size).toBe(colours.length);
    expect(idColour(7)).toEqual(idColour(7));
    expect(idColour(CLASS_ID.sky)).toEqual([0, 0, 0]);
  });
});
