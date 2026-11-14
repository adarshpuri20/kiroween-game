// Feature: visual-pipeline-characters, Property 5: Motion is zero under Reduce_Motion and bounded otherwise (pickup part)
// **Validates: Requirements 11.4, 11.5, 12.4, 12.5, 10.3**
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BONE_AO_PROXY_TRIANGLES,
  BONE_PROXY_TRIANGLES,
  BONE_RADIAL_SEGMENTS,
  BONE_TRIANGLES_MAX,
  buildBoneAoBoxGeometry,
  buildBoneGeometry,
  buildBoneProxyGeometry,
  triangleCount,
} from "../../../game/render3d/pickup-geometry";
import { BOB_AMPLITUDE_M, bobOffset, PUMPKIN_HOVER_M, spinYaw, TREAT_HOVER_M } from "../../../game/render3d/pickup-motion";
import { TREAT_WIDTH_M } from "../../../game/render3d/readability";

function xExtent(g: ReturnType<typeof buildBoneGeometry>): number {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return b.max.x - b.min.x;
}

describe("bone geometry", () => {
  const bone = buildBoneGeometry();
  it("has 288 triangles, within the cap", () => {
    expect(triangleCount(bone)).toBe(288);
    expect(triangleCount(bone)).toBeLessThanOrEqual(BONE_TRIANGLES_MAX);
  });
  it("x extent equals TREAT_WIDTH_M", () => {
    expect(xExtent(bone)).toBeCloseTo(TREAT_WIDTH_M, 5);
  });
  it("uses at least 16 radial segments", () => {
    expect(BONE_RADIAL_SEGMENTS).toBeGreaterThanOrEqual(16);
  });
  it("has unit smooth normals", () => {
    const n = bone.getAttribute("normal");
    for (let i = 0; i < n.count; i++) {
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
    }
  });
  it("proxies have the stated triangle counts and the bone width", () => {
    const proxy = buildBoneProxyGeometry();
    expect(triangleCount(proxy)).toBe(BONE_PROXY_TRIANGLES);
    expect(xExtent(proxy)).toBeCloseTo(TREAT_WIDTH_M, 5);
    const box = buildBoneAoBoxGeometry();
    expect(triangleCount(box)).toBe(BONE_AO_PROXY_TRIANGLES);
    expect(xExtent(box)).toBeCloseTo(TREAT_WIDTH_M, 5);
  });
  it("is deterministic", () => {
    const a = buildBoneGeometry().getAttribute("position").array;
    const b = buildBoneGeometry().getAttribute("position").array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });
});

describe("pickup motion", () => {
  it("constants", () => {
    expect(BOB_AMPLITUDE_M).toBe(0.3);
    expect(TREAT_HOVER_M).toBe(2.2);
    expect(PUMPKIN_HOVER_M).toBe(3.0);
  });
  it("bob is within +-0.3 and zero under Reduce_Motion (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), fc.integer({ min: 0, max: 5000 }), (tick, index) => {
        expect(Math.abs(bobOffset(tick, index, false))).toBeLessThanOrEqual(BOB_AMPLITUDE_M + 1e-12);
        expect(bobOffset(tick, index, true)).toBe(0);
        expect(spinYaw(tick, index, true)).toBe(0);
        const yaw = spinYaw(tick, index, false);
        expect(yaw).toBeGreaterThanOrEqual(0);
        expect(yaw).toBeLessThan(Math.PI * 2);
        expect(bobOffset(tick, index, false)).toBe(bobOffset(tick, index, false));
        expect(spinYaw(tick, index, false)).toBe(spinYaw(tick, index, false));
      }),
      { numRuns: 100 },
    );
  });
  it("peak to peak over a full period stays within 0.6 m", () => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let t = 0; t < 400; t++) {
      const v = bobOffset(t, 7, false);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(hi - lo).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(hi - lo).toBeGreaterThan(0.5);
  });
  it("different indices are out of phase", () => {
    expect(bobOffset(10, 1, false)).not.toBe(bobOffset(10, 2, false));
  });
  it("sources contain no Math.random", () => {
    for (const f of ["pickup-motion.ts", "pickup-geometry.ts"]) {
      expect(readFileSync(`game/render3d/${f}`, "utf8")).not.toMatch(/Math\.random/);
    }
  });
});
