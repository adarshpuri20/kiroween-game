// Feature: render-3d, Properties 3, 4, 5: camera fit, constant pose, pixel ratio cap
// **Validates: Requirements 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 12.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bufferRatio,
  fitCamera,
  idleDrift,
  MAX_BUILDING_HEIGHT,
  projectToCanvas,
  TILT_DEG,
  type CameraPose,
} from "../../../game/render3d/camera";
import { RENDER_MARGIN } from "../../../game/render/extent";
import type { CanvasSize, Extent } from "../../../game/render/layout";
import { propConfig } from "../../support/prop-config";

const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });

const extentArb = fc
  .record({ x: num(-2000, 2000), y: num(-2000, 2000), w: num(0, 3000), h: num(0, 3000) })
  .map((r): Extent => ({ minX: r.x, minY: r.y, maxX: r.x + r.w, maxY: r.y + r.h }));

const canvasArb = fc.record({ width: fc.integer({ min: 320, max: 2560 }), height: fc.integer({ min: 240, max: 1600 }) });

function cornersOf(e: Extent) {
  const out = [];
  for (const x of [e.minX, e.maxX]) for (const y of [e.minY, e.maxY]) for (const h of [0, MAX_BUILDING_HEIGHT]) out.push({ x, y: h, z: -y });
  return out;
}

function insideCanvas(pose: CameraPose, canvas: CanvasSize, e: Extent, m: { side: number; top: number; bottom: number }) {
  for (const c of cornersOf(e)) {
    const p = projectToCanvas(pose, canvas, c);
    if (!p) return false;
    if (p.x < m.side || p.x > canvas.width - m.side) return false;
    if (p.y < m.top || p.y > canvas.height - m.bottom) return false;
  }
  return true;
}

// Margins that satisfy the spec: at least 16 px each side, HUD band on top.
const margins = { side: Math.max(RENDER_MARGIN.side, 16), top: RENDER_MARGIN.top, bottom: Math.max(RENDER_MARGIN.bottom, 16) };

describe("camera", () => {
  it("Property 3: fitted camera keeps the extent inside the margins at 50 degrees", () => {
    fc.assert(
      fc.property(extentArb, canvasArb, canvasArb, (e, c1, c2) => {
        for (const c of [c1, c2]) {
          const pose = fitCamera(e, c, margins, TILT_DEG);
          if (Math.abs(pose.tiltDeg - 50) > 1) return false;
          if (!insideCanvas(pose, c, e, margins)) return false;
        }
        return true;
      }),
      propConfig("camera fit"),
    );
  });

  it("Property 4: Reduce_Motion drift is identity; drifted pose still fits; pose is tick-independent", () => {
    fc.assert(
      fc.property(extentArb, canvasArb, fc.integer({ min: 0, max: 100000 }), (e, c, tick) => {
        const pose = fitCamera(e, c, margins, TILT_DEG);
        if (idleDrift(pose, tick, true) !== pose) return false;
        if (JSON.stringify(fitCamera(e, c, margins, TILT_DEG)) !== JSON.stringify(pose)) return false;
        const drifted = idleDrift(pose, tick, false);
        if (drifted.tiltDeg !== pose.tiltDeg) return false;
        return insideCanvas(drifted, c, e, { side: 0, top: 0, bottom: 0 });
      }),
      propConfig("camera drift"),
    );
  });

  it("Property 5: buffer ratio is min(dpr, 2)", () => {
    fc.assert(
      fc.property(fc.double({ min: 1e-6, max: 50, noNaN: true }), (d) => bufferRatio(d) === Math.min(d, 2)),
      propConfig("pixel ratio cap"),
    );
  });

  it("degenerate extent gives a finite pose with distance at least 50 m", () => {
    const pose = fitCamera({ minX: 0, minY: 0, maxX: 0, maxY: 0 }, { width: 800, height: 600 }, margins, TILT_DEG);
    const d = Math.hypot(
      pose.position.x - pose.target.x,
      pose.position.y - pose.target.y,
      pose.position.z - pose.target.z,
    );
    expect(d).toBeGreaterThanOrEqual(50 - 1e-9);
    for (const v of [...Object.values(pose.position), ...Object.values(pose.target)]) expect(Number.isFinite(v)).toBe(true);
  });

  it("tiny canvas with huge margins gives no NaN", () => {
    const pose = fitCamera({ minX: -10, minY: -10, maxX: 10, maxY: 10 }, { width: 10, height: 10 }, margins, TILT_DEG);
    for (const v of [...Object.values(pose.position), ...Object.values(pose.target)]) expect(Number.isFinite(v)).toBe(true);
    const p = projectToCanvas(pose, { width: 10, height: 10 }, { x: 0, y: 0, z: 0 });
    expect(p && Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  });

  it("bufferRatio handles invalid values", () => {
    expect(bufferRatio(0)).toBe(1);
    expect(bufferRatio(Number.NaN)).toBe(1);
    expect(bufferRatio(3)).toBe(2);
    expect(bufferRatio(1.5)).toBe(1.5);
  });
});
