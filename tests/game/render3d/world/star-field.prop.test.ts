// Feature: characters-feel-world, Property 10: buildStarField is deterministic for any seed.
// **Validates: Requirements 13.1, 13.4**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { InstancedBufferAttribute, InstancedMesh, ShaderMaterial } from "three";
import { BIG_STAR_EVERY, STAR_COUNT, buildStarField } from "../../../../game/render3d/world/star-field";
import { propConfig } from "../../../support/prop-config";

const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });

const snapshot = (mesh: InstancedMesh) => ({
  count: mesh.count,
  matrices: Array.from(mesh.instanceMatrix.array),
  colours: Array.from(mesh.instanceColor!.array),
  phases: Array.from((mesh.geometry.getAttribute("aPhase") as InstancedBufferAttribute).array),
});

const dispose = (mesh: InstancedMesh): void => {
  mesh.geometry.dispose();
  (mesh.material as ShaderMaterial).dispose();
  mesh.dispose();
};

describe("star field properties", () => {
  it("Property 10: same seed gives identical matrices, colours, phases and scales", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const a = buildStarField(seed);
        const b = buildStarField(seed);
        const sa = snapshot(a);
        const sb = snapshot(b);
        dispose(a);
        dispose(b);
        expect(sa).toEqual(sb);
        expect(sa.count).toBe(STAR_COUNT);
        let big = 0;
        let bad = 0;
        for (let i = 0; i < STAR_COUNT; i++) {
          const o = i * 16;
          const scale = sa.matrices[o]!; // makeScale puts the x scale at element 0
          if (scale < 0.5 || scale > 3.0) bad++;
          if (scale >= 2.5) big++;
          if ((i % BIG_STAR_EVERY === 0) !== (scale >= 2.5)) bad++;
          if (!(sa.matrices[o + 13]! > 0)) bad++; // y translation above the horizon
        }
        expect(bad).toBe(0);
        expect(big).toBe(STAR_COUNT / BIG_STAR_EVERY);
      }),
      propConfig("Feature: characters-feel-world, Property 10: buildStarField determinism"),
    );
  });
});
