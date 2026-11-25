// Feature: characters-feel-world, Property 9: buildMoonSphere triangle count <= 600 for any seed.
// **Validates: Requirements 12.1, 12.3**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Mesh, MeshStandardMaterial } from "three";
import { buildMoonSphere, createMoonMaterials } from "../../../../game/render3d/world/moon-sphere";
import { propConfig } from "../../../support/prop-config";

const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });

const triangles = (m: Mesh): number => {
  const g = m.geometry;
  return (g.index ? g.index.count : g.attributes.position!.count) / 3;
};

describe("moon sphere properties", () => {
  it("Property 9: sphere has at most 600 triangles and a deterministic crater texture", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const materials = createMoonMaterials(seed);
        const again = createMoonMaterials(seed);
        const parts = buildMoonSphere(seed, materials);
        const bytesA = Array.from((materials.moon.map!.image as { data: Uint8Array }).data);
        const bytesB = Array.from((again.moon.map!.image as { data: Uint8Array }).data);
        const tris = triangles(parts.sphere);
        for (const m of [parts.sphere, parts.billboard, parts.bloomProxy]) m.geometry.dispose();
        parts.bloomProxy.material instanceof Object && (parts.bloomProxy.material as MeshStandardMaterial).dispose();
        for (const mat of [materials, again]) {
          mat.moon.map?.dispose();
          mat.moon.dispose();
          mat.moonArt.dispose(); // task 17.3: the halo material is gone; the painted billboard's shader replaces it
        }
        expect(tris).toBeLessThanOrEqual(600);
        expect(bytesA).toEqual(bytesB);
        return true;
      }),
      propConfig("Feature: characters-feel-world, Property 9: buildMoonSphere triangle count ≤ 600"),
    );
  });
});
