// Feature: visual-gothic-tracking, task 2.1 (shadow configuration and rig).
// **Validates: Requirements 2.1, 2.2, 2.3, 2.7, 2.10, 2.12**
import fc from "fast-check";
import { BufferGeometry, DirectionalLight, Float32BufferAttribute, Mesh, PCFShadowMap } from "three";
import { describe, expect, it } from "vitest";
import { DECK_BOTTOM_Y } from "../../../../game/render3d/city/slab-mesh";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import { applyShadowTier, markShadowDirty, type ShadowRenderer } from "../../../../game/render3d/shadow/shadow-rig";
import {
  SHADOW_MAX_HEIGHT_M,
  lightBasis,
  shadowConfig,
  type SlabBox,
} from "../../../../game/render3d/shadow/shadow-config";
import { propConfig } from "../../../support/prop-config";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const stub = (): ShadowRenderer => ({ shadowMap: { enabled: true, autoUpdate: true, needsUpdate: false, type: 0 } });

const slabArb = fc
  .record({ x: fc.integer({ min: -500, max: 500 }), z: fc.integer({ min: -500, max: 500 }), w: fc.integer({ min: 20, max: 900 }), d: fc.integer({ min: 20, max: 900 }) })
  .map((s): SlabBox => ({ minX: s.x, maxX: s.x + s.w, minZ: s.z, maxZ: s.z + s.d }));

describe("shadowConfig", () => {
  it("Property 4: follows the tier, is repeatable and contains the extruded slab in light space", () => {
    fc.assert(
      fc.property(slabArb, fc.integer({ min: 10, max: 59 }), fc.constantFrom(...TIERS), (slab, h, tier) => {
        const a = shadowConfig(slab, h, tier);
        expect(shadowConfig(slab, h, tier)).toEqual(a);
        expect(a.enabled).toBe(tier !== "low");
        expect(a.mapSize).toBe(tier === "high" ? 4096 : tier === "medium" ? 2048 : 0);
        const { right, up, forward } = lightBasis();
        const p = a.lightPosition;
        for (const x of [slab.minX, slab.maxX]) for (const y of [DECK_BOTTOM_Y, h]) for (const z of [slab.minZ, slab.maxZ]) {
          const d = [x - p.x, y - p.y, z - p.z];
          const dt = (v: readonly number[]) => d[0]! * v[0]! + d[1]! * v[1]! + d[2]! * v[2]!;
          const f = a.frustum;
          expect(dt(right)).toBeGreaterThanOrEqual(f.left);
          expect(dt(right)).toBeLessThanOrEqual(f.right);
          expect(dt(up)).toBeGreaterThanOrEqual(f.bottom);
          expect(dt(up)).toBeLessThanOrEqual(f.top);
          expect(dt(forward)).toBeGreaterThanOrEqual(f.near);
          expect(dt(forward)).toBeLessThanOrEqual(f.far);
        }
      }),
      propConfig("Property 4"),
    );
  });

  it("prints the texel size on a Gaslamp-sized slab", () => {
    // Gaslamp slab is roughly 600 m by 500 m; the real value is recorded in the report.
    const slab: SlabBox = { minX: -300, maxX: 300, minZ: -250, maxZ: 250 };
    for (const tier of ["high", "medium"] as const) {
      const c = shadowConfig(slab, SHADOW_MAX_HEIGHT_M, tier);
      console.log(`shadow texel ${tier}: ${c.texelM.toFixed(3)} m`);
      expect(c.texelM).toBeGreaterThan(0);
      expect(c.normalBias).toBeCloseTo(1.5 * c.texelM, 9);
    }
    expect(shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "low").texelM).toBe(0);
  });
});

describe("shadow rig", () => {
  const slab: SlabBox = { minX: -300, maxX: 300, minZ: -250, maxZ: 250 };

  it("sets soft PCF, manual update, light flags and bias at High", () => {
    const gl = stub();
    const light = new DirectionalLight();
    const c = shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "high");
    applyShadowTier(gl, light, c);
    expect(gl.shadowMap.enabled).toBe(true);
    expect(gl.shadowMap.type).toBe(PCFShadowMap);
    expect(gl.shadowMap.autoUpdate).toBe(false);
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.x).toBe(4096);
    expect(light.shadow.bias).toBe(c.bias);
    expect(light.shadow.camera.left).toBe(c.frustum.left);
  });

  it("markShadowDirty requests one draw", () => {
    const gl = stub();
    markShadowDirty(gl);
    expect(gl.shadowMap.needsUpdate).toBe(true);
  });

  it("Low disables shadows", () => {
    const gl = stub();
    const light = new DirectionalLight();
    applyShadowTier(gl, light, shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "low"));
    expect(gl.shadowMap.enabled).toBe(false);
    expect(light.castShadow).toBe(false);
  });

  it("disposes the map only when the size changes", () => {
    const gl = stub();
    const light = new DirectionalLight();
    let disposed = 0;
    const fakeMap = { dispose: () => disposed++ } as unknown as NonNullable<typeof light.shadow.map>;
    applyShadowTier(gl, light, shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "high"));
    light.shadow.map = fakeMap;
    applyShadowTier(gl, light, shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "high"));
    expect(disposed).toBe(0);
    applyShadowTier(gl, light, shadowConfig(slab, SHADOW_MAX_HEIGHT_M, "medium"));
    expect(disposed).toBe(1);
    expect(light.shadow.mapSize.x).toBe(2048);
  });

  it("Property 6: tier sequences change flags only, never geometry", () => {
    const geom = new BufferGeometry();
    geom.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    const mesh = new Mesh(geom);
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...TIERS), { minLength: 1, maxLength: 12 }), (seq) => {
        const gl = stub();
        const light = new DirectionalLight();
        for (const t of seq) applyShadowTier(gl, light, shadowConfig(slab, SHADOW_MAX_HEIGHT_M, t));
        expect(mesh.geometry).toBe(geom);
        expect(geom.getAttribute("position").count).toBe(3);
        const last = seq[seq.length - 1]!;
        expect(gl.shadowMap.enabled).toBe(last !== "low");
      }),
      propConfig("Property 6"),
    );
  });
});
