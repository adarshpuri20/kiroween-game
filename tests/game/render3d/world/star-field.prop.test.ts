// Feature: characters-feel-world, Property 10: the star field is deterministic for any seed and canvas, and its
// instance data stays inside the screen with sizes 1.5..6 px (reworked in task 17.5: screen-space stars).
// **Validates: Requirements 13.1, 13.4**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { InstancedBufferAttribute, InstancedMesh, ShaderMaterial } from "three";
import { buildStarField, placeStars, STAR_COUNT } from "../../../../game/render3d/world/star-field";
import { GLOW_EVERY, STAR_PX_MAX, STAR_PX_MIN } from "../../../../game/render3d/world/star-layout";
import { propConfig } from "../../../support/prop-config";

const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const canvasArb = fc.record({ width: fc.integer({ min: 480, max: 2560 }), height: fc.integer({ min: 480, max: 2000 }) });

const snapshot = (mesh: InstancedMesh) => ({
  count: mesh.count,
  matrices: Array.from(mesh.instanceMatrix.array),
  colours: Array.from(mesh.instanceColor!.array),
  sizes: Array.from((mesh.geometry.getAttribute("aSize") as InstancedBufferAttribute).array),
  phases: Array.from((mesh.geometry.getAttribute("aPhase") as InstancedBufferAttribute).array),
  glow: Array.from((mesh.geometry.getAttribute("aGlow") as InstancedBufferAttribute).array),
});

const dispose = (mesh: InstancedMesh): void => {
  mesh.geometry.dispose();
  (mesh.material as ShaderMaterial).dispose();
  mesh.dispose();
};

describe("star field properties", () => {
  it("Property 10: same seed and canvas give identical instance data, within the screen and the size range", () => {
    fc.assert(
      fc.property(seedArb, canvasArb, (seed, canvas) => {
        const a = buildStarField(seed);
        const b = buildStarField(seed);
        placeStars(a, canvas);
        placeStars(b, canvas);
        const sa = snapshot(a);
        const sb = snapshot(b);
        dispose(a);
        dispose(b);
        expect(sa).toEqual(sb);
        expect(sa.count).toBe(STAR_COUNT);
        let bad = 0, glow = 0;
        for (let i = 0; i < STAR_COUNT; i++) {
          const u = sa.matrices[i * 16 + 12]!, v = sa.matrices[i * 16 + 13]!;
          if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) bad++;
          if (sa.sizes[i]! < STAR_PX_MIN - 1e-6 || sa.sizes[i]! > STAR_PX_MAX + 1e-6) bad++;
          if ((i % GLOW_EVERY === 0) !== (sa.glow[i] === 1)) bad++;
          glow += sa.glow[i]!;
        }
        expect(bad).toBe(0);
        expect(glow).toBe(STAR_COUNT / GLOW_EVERY);
      }),
      propConfig("Feature: characters-feel-world, Property 10: star field determinism"),
    );
  });
});
