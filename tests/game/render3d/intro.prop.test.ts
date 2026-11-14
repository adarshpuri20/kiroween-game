// Feature: render-3d, Property 15: Intro progress
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fitCamera, projectToCanvas, TILT_DEG, MAX_BUILDING_HEIGHT, RENDER3D_MARGIN, type CameraPose } from "../../../game/render3d/camera";
import { easeOutCubic, INTRO_SECONDS, introProgress, introRise, introTiltDeg } from "../../../game/render3d/intro";
import type { Extent } from "../../../game/render/layout";
import { propConfig } from "../../support/prop-config";

const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const tickArb = fc.integer({ min: 0, max: 100000 });
const rateArb = fc.integer({ min: 1, max: 240 });

/** Same target and distance as `pose`, with a different tilt. */
function withTilt(pose: CameraPose, tiltDeg: number): CameraPose {
  const d = Math.hypot(
    pose.position.x - pose.target.x,
    pose.position.y - pose.target.y,
    pose.position.z - pose.target.z,
  );
  const t = (tiltDeg * Math.PI) / 180;
  return {
    ...pose,
    tiltDeg,
    position: { x: pose.target.x, y: pose.target.y + Math.cos(t) * d, z: pose.target.z + Math.sin(t) * d },
  };
}

describe("intro", () => {
  it("Property 15: progress is bounded, monotonic, deterministic, 1 with Reduce_Motion, 1 at 1.5 s", () => {
    fc.assert(
      fc.property(tickArb, tickArb, rateArb, fc.boolean(), (a, b, rate, reduce) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const pLo = introProgress(lo, rate, reduce);
        const pHi = introProgress(hi, rate, reduce);
        if (pLo < 0 || pLo > 1 || pHi < 0 || pHi > 1 || pLo > pHi) return false;
        if (pLo !== introProgress(lo, rate, reduce)) return false;
        if (reduce && (pLo !== 1 || pHi !== 1)) return false;
        return introProgress(Math.ceil(INTRO_SECONDS * rate), rate, reduce) === 1;
      }),
      propConfig("intro progress"),
    );
  });

  it("Feature: render-3d-readability, Property 2: intro ends at the Play_Tilt (Validates: Requirements 1.2, 1.8)", () => {
    expect(TILT_DEG).toBe(35);
    expect(introTiltDeg(0)).toBe(0);
    fc.assert(
      fc.property(tickArb, rateArb, fc.boolean(), (tick, rate, reduce) => {
        const p = introProgress(tick, rate, reduce);
        if (reduce) return p === 1 && introTiltDeg(p) === TILT_DEG;
        if (tick >= Math.ceil(INTRO_SECONDS * rate)) return p === 1 && introTiltDeg(p) === TILT_DEG;
        return introTiltDeg(p) <= TILT_DEG;
      }),
      propConfig("intro ends at play tilt"),
    );
  });

  it("Property 15: end points of tilt and rise, and rise stays in 0..1 and is monotonic", () => {
    expect(introTiltDeg(0)).toBe(0);
    expect(introTiltDeg(1)).toBe(TILT_DEG);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    fc.assert(
      fc.property(num(0, 1), num(0, 1), num(0, 1), (p, q, jitter) => {
        if (introRise(0, jitter) !== 0 || introRise(1, jitter) !== 1) return false;
        const [lo, hi] = p <= q ? [p, q] : [q, p];
        const rLo = introRise(lo, jitter);
        const rHi = introRise(hi, jitter);
        const tLo = introTiltDeg(lo);
        const tHi = introTiltDeg(hi);
        return rLo >= 0 && rHi <= 1 && rLo <= rHi && tLo <= tHi && tHi <= TILT_DEG;
      }),
      propConfig("intro tilt and rise"),
    );
  });

  it("Property 15: once the tilt is within 10 degrees of final, the full extent projects inside the canvas", () => {
    const extentArb = fc
      .record({ x: num(-500, 500), y: num(-500, 500), w: num(10, 800), h: num(10, 800) })
      .map((r): Extent => ({ minX: r.x, minY: r.y, maxX: r.x + r.w, maxY: r.y + r.h }));
    const canvasArb = fc.record({ width: fc.integer({ min: 640, max: 2560 }), height: fc.integer({ min: 480, max: 1600 }) });
    const margins = RENDER3D_MARGIN;
    fc.assert(
      fc.property(extentArb, canvasArb, num(0, 1), (e, canvas, progress) => {
        const tilt = introTiltDeg(progress);
        if (tilt < TILT_DEG - 10) return true;
        const pose = withTilt(fitCamera(e, canvas, margins, TILT_DEG), tilt);
        for (const x of [e.minX, e.maxX]) {
          for (const y of [e.minY, e.maxY]) {
            for (const h of [0, MAX_BUILDING_HEIGHT]) {
              const p = projectToCanvas(pose, canvas, { x, y: h, z: -y });
              if (!p || p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) return false;
            }
          }
        }
        return true;
      }),
      propConfig("intro fit"),
    );
  });

  it("a catch (resetEpoch > 0, tick past 1.5 s) shows no intro", () => {
    const tick = Math.round(INTRO_SECONDS * 60) + 1;
    const p = introProgress(tick, 60, false);
    expect(p).toBe(1);
    expect(introTiltDeg(p)).toBe(TILT_DEG);
    expect(introRise(p, 0.99)).toBe(1);
  });
});
