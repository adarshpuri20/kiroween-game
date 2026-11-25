// Feature: visual-gothic-tracking, Property 5: Casters and receivers are exactly the specified meshes
// (for the meshes that exist at task 2.2; roofs, roofDetail and actorSilhouettes join in tasks 5.3 and 6.3)
// **Validates: Requirements 2.4, 2.5, 2.8, 2.9, 13.8**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Mesh } from "three";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../../../../game/render3d/wall-shader";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { propConfig } from "../../../support/prop-config";

/** name -> [castShadow, receiveShadow] for every mesh the design table names and that exists today. */
const TABLE: Record<string, readonly [boolean, boolean]> = {
  walls: [true, true],
  trees: [true, true],
  asphalt: [false, true],
  sidewalk: [false, true],
  streetDetail: [false, true],
  deck: [false, true],
  actorSilhouettes: [true, false], // tasks 2.4 and 6.3: custom depth material in the shadow pass, through-wall draw in MAIN
  roofs: [false, true], // coarse roofs + detail, one MAIN draw (Forest 2026-11-24 15:00); receives, casts via roofShadow
  roofShadow: [true, false], // shadow-only twin of the coarse roofs (layer SHADOW_ONLY): the same caster as before
};

// Exception to the "property tests run >= 100 times" rule: this is a build-time flag check, not an input-space
// property. castShadow/receiveShadow are set by mesh name when buildScene runs and do not depend on the maze seed,
// so 100 full scene builds (about 90 ms each, never disposed) only leaked GPU-side objects and heap and made full
// runs stall for up to ~20 minutes. A few seeds still cover different maze layouts; each scene is disposed.
const SHADOW_FLAG_RUNS = 5;

describe("Property 5: shadow casters and receivers", () => {
  it("meshes in the table have the specified flags; every other mesh neither casts nor receives", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1000 }), (seed) => {
        const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 60, seed });
        const h = buildScene(maze, syntheticCity(maze));
        try {
        const seen = new Set<string>();
        h.scene.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh && !(o as { isInstancedMesh?: boolean }).isInstancedMesh && !(o as { isPoints?: boolean }).isPoints) return;
          const expected = TABLE[o.name];
          if (expected) {
            seen.add(o.name);
            expect([m.castShadow, m.receiveShadow], o.name).toEqual(expected);
          } else if (o.name === "wallsLow" || o.name === "roofsLow") {
            // wallsLow and roofsLow only feed AO and bloom. They never cast.
            expect(m.castShadow, o.name).toBe(false);
          } else {
            expect([m.castShadow, m.receiveShadow], o.name).toEqual([false, false]);
          }
        });
        for (const n of ["walls", "asphalt", "sidewalk", "streetDetail", "deck"]) expect(seen.has(n), n).toBe(true);
        } finally {
          disposeScene(h);
        }
      }),
      { ...propConfig("shadow flags"), numRuns: SHADOW_FLAG_RUNS },
    );
  });
});

describe("wall shader shadow receive", () => {
  it("uses three's shadow chunks only behind WALL_SHADOW_RECEIVE and scales only the key-light share", () => {
    expect(CITY_WALL_VERTEX_SHADER).toContain("#include <shadowmap_vertex>");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("#include <shadowmask_pars_fragment>");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("key *= getShadowMask();");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("float shade = 0.75 + 0.25 * key;");
  });
});
