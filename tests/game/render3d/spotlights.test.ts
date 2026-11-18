// Spec C task 9.2: spotlight pools share the ground-disc mesh (no extra draw call, MAIN layer only, no light).
// **Validates: Requirements 8.6, 8.8, 8.10, 8.11**
import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { createGroundDiscs, writeDisc } from "../../../game/render3d/ground-discs";
import { MAIN } from "../../../game/render3d/pipeline/layers";
import { MONSTER_POOL_GAIN, POOL_RING_MIN_M, POOL_SCALE } from "../../../game/render3d/spotlight-model";
import { hideSpotlight, makeSlabDistance, writeSpotlight } from "../../../game/render3d/spotlights";

const BOX = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };

function scaleOf(mesh: { getMatrixAt(i: number, m: Matrix4): void }, i: number): number {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  return new Vector3().setFromMatrixScale(m).x;
}

describe("spotlight pools in the ground-disc mesh", () => {
  it("doubles the instances, keeps one mesh, MAIN-only and shadow-free", () => {
    const d = createGroundDiscs(5);
    expect(d.mesh.count).toBe(10);
    expect(d.mesh.castShadow).toBe(false);
    d.mesh.layers.mask = MAIN;
    expect(d.mesh.children).toHaveLength(0);
  });

  it("marks discs opaque (-1) and pools by inner fraction and intensity", () => {
    const d = createGroundDiscs(5);
    expect(d.pool.getX(0)).toBe(-1);
    expect(d.pool.getX(5)).toBe(0);
    writeSpotlight(d, "drac", "den", 3, 4, 10, 0, true, () => 1000);
    const pool = Math.max(10 * POOL_SCALE, 10 + 2 * POOL_RING_MIN_M); // a 10 m disc is widened by the minimum ring
    expect(d.pool.getX(7)).toBeCloseTo(10 / pool, 6);
    expect(d.pool.getY(7)).toBeCloseTo(0.4 * MONSTER_POOL_GAIN, 6);
    expect(scaleOf(d.mesh, 7)).toBeCloseTo(pool / 2, 5);
    const p = new Vector3();
    const m = new Matrix4();
    d.mesh.getMatrixAt(7, m);
    m.decompose(p, new Quaternion(), new Vector3());
    expect([p.x, p.z]).toEqual([3, 4]);
  });

  it("is static under Reduce_Motion and hides on request", () => {
    const d = createGroundDiscs(5);
    const sizes = [0, 17, 31].map((tick) => {
      writeSpotlight(d, "woody", "active", 0, 0, 8, tick, true, () => 1000);
      return [scaleOf(d.mesh, 5), d.pool.getY(5)];
    });
    expect(sizes[1]).toEqual(sizes[0]);
    expect(sizes[2]).toEqual(sizes[0]);
    hideSpotlight(d, "woody");
    expect(scaleOf(d.mesh, 5)).toBe(0);
  });

  it("does not disturb the disc instances", () => {
    const d = createGroundDiscs(5);
    writeDisc(d, 0, 1, 2, 6, "#ff4040");
    writeSpotlight(d, "woody", "active", 1, 2, 6, 0, true, () => 1000);
    expect(scaleOf(d.mesh, 0)).toBeCloseTo(3, 5);
    expect(d.pool.getX(0)).toBe(-1);
  });

  it("slab distance falls back to the box and measures the outline", () => {
    expect(makeSlabDistance([], BOX)(90, 0)).toBe(10);
    const sq: [number, number][] = [[0, 0], [20, 0], [20, 20], [0, 20]];
    expect(makeSlabDistance(sq, BOX)(5, 10)).toBeCloseTo(5, 9);
  });
});
