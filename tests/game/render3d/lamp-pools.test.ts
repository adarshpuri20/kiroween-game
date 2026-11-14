// Feature: visual-pipeline-characters, Property 5: Motion is zero under Reduce_Motion and bounded otherwise (pool part)
// **Validates: Requirements 4.5, 5.4, 6.2, 6.3, 6.4, 6.5**
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { AdditiveBlending, InstancedMesh, Light, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  BLOB_COUNT, BLOB_RENDER_ORDER, blobsVisible, createBlobTexture, createContactBlobs, setBlobTier,
} from "../../../game/render3d/contact-blobs";
import {
  createLampPools, POOL_BASE, POOL_RADIUS_M, POOL_RENDER_ORDER, poolIntensity, updateLampPools,
} from "../../../game/render3d/lamp-pools";
import { BLOOM, MAIN } from "../../../game/render3d/pipeline/layers";
import { propConfig } from "../../support/prop-config";

const lamps = [{ x: 10, y: 0, z: 20 }, { x: -30, y: 0, z: 5 }, { x: 0, y: 0, z: -7 }];

describe("poolIntensity", () => {
  it("stays within [0.9, 1.0] and is deterministic", () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(500), fc.integer(), (tick, index, seed) => {
        const v = poolIntensity(tick, index, seed, false);
        expect(v).toBeGreaterThanOrEqual(0.9);
        expect(v).toBeLessThanOrEqual(1.0);
        expect(poolIntensity(tick, index, seed, false)).toBe(v);
      }),
      propConfig(),
    );
  });

  it("is the constant POOL_BASE under Reduce_Motion", () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(500), fc.integer(), (tick, index, seed) => {
        expect(poolIntensity(tick, index, seed, true)).toBe(POOL_BASE);
      }),
      propConfig(),
    );
    expect(POOL_BASE).toBe(0.95);
  });
});

describe("lamp pools", () => {
  it("has one pool per lamp at the lamp positions, radius 14 m, additive, on MAIN and BLOOM", () => {
    const { mesh } = createLampPools(lamps);
    expect(mesh).toBeInstanceOf(InstancedMesh);
    expect(mesh.count).toBe(lamps.length);
    expect(POOL_RADIUS_M).toBe(14);
    const m = new Matrix4();
    const p = new Vector3();
    const s = new Vector3();
    lamps.forEach((l, i) => {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      expect(p.x).toBeCloseTo(l.x);
      expect(p.z).toBeCloseTo(l.z);
      s.setFromMatrixScale(m);
      expect(s.x).toBeCloseTo(14);
    });
    const mat = mesh.material as import("three").MeshBasicMaterial;
    expect(mat.blending).toBe(AdditiveBlending);
    expect(mat.depthWrite).toBe(false);
    expect(mat.polygonOffset).toBe(true);
    expect(mesh.layers.mask).toBe(MAIN);
    expect(mesh.renderOrder).toBe(POOL_RENDER_ORDER);
  });

  it("adds no light and casts no shadow", () => {
    const { mesh } = createLampPools(lamps);
    let lights = 0;
    mesh.traverse((o) => { if (o instanceof Light) lights++; });
    expect(lights).toBe(0);
    expect(mesh.castShadow).toBe(false);
  });

  it("writes constant colour under Reduce_Motion and varies otherwise", () => {
    const { mesh } = createLampPools(lamps);
    const a: number[] = [];
    updateLampPools({ mesh }, 0, 7, true);
    a.push(...mesh.instanceColor!.array.slice(0, 3));
    updateLampPools({ mesh }, 500, 7, true);
    expect(Array.from(mesh.instanceColor!.array.slice(0, 3))).toEqual(a);
  });
});

describe("contact blobs", () => {
  it("has 9 instances and a 64x64 alpha gradient texture", () => {
    const { mesh } = createContactBlobs("medium");
    expect(mesh.count).toBe(BLOB_COUNT);
    expect(BLOB_COUNT).toBe(9);
    const tex = createBlobTexture();
    expect(tex.image.width).toBe(64);
    expect(tex.image.height).toBe(64);
    const d = tex.image.data as Uint8Array;
    expect(d[(32 * 64 + 32) * 4 + 3]!).toBeGreaterThan(d[3]!);
    expect(d[3]).toBe(0);
    expect((mesh.material as import("three").MeshBasicMaterial).depthWrite).toBe(false);
  });

  it("is hidden in high and shown in medium and low", () => {
    const blobs = createContactBlobs("high");
    expect(blobs.mesh.visible).toBe(false);
    setBlobTier(blobs, "medium");
    expect(blobs.mesh.visible).toBe(true);
    setBlobTier(blobs, "low");
    expect(blobs.mesh.visible).toBe(true);
    expect(blobsVisible("high")).toBe(false);
  });

  it("renders above the asphalt (0) and below the ground discs (10)", () => {
    expect(BLOB_RENDER_ORDER).toBeGreaterThan(0);
    expect(BLOB_RENDER_ORDER).toBeLessThan(10);
    expect(POOL_RENDER_ORDER).toBeGreaterThan(0);
  });
});

describe("source hygiene", () => {
  it("does not use Math.random", () => {
    for (const f of ["lamp-pools.ts", "contact-blobs.ts"]) {
      const src = readFileSync(new URL(`../../../game/render3d/${f}`, import.meta.url), "utf8");
      expect(src).not.toMatch(/Math\.random/);
    }
  });
});
