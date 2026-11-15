// visual-gothic-tracking task 8.2: wall and roof shader detail (strings and material set-up; no GL context).
// **Validates: Requirements 7.1, 7.4, 7.7, 7.8, 7.9**
import { describe, expect, it } from "vitest";
import { MeshLambertMaterial } from "three";
import {
  BRICK_H, BRICK_W, FACADE_KINDS, STONE_H, STONE_W, STUCCO_AMPLITUDE, patternMeanScale,
} from "../../../../game/render3d/city/facade-detail";
import { ROOF_TEXTURE_MEAN } from "../../../../game/render3d/city/roof-texture";
import { createMaterials } from "../../../../game/render3d/materials";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../../../../game/render3d/wall-shader";

describe("wall shader facade detail", () => {
  it("draws running-bond brick, stucco noise and ashlar from the TS constants", () => {
    const f = CITY_WALL_FRAGMENT_SHADER;
    expect(f).toContain("facadeBond(uv.x, uv.y, " + BRICK_W.toFixed(4) + ", " + BRICK_H.toFixed(4));
    expect(f).toContain("facadeBond(uv.x, uv.y, " + STONE_W.toFixed(4) + ", " + STONE_H.toFixed(4));
    expect(f).toContain("facadeNoise(uv, 4, 11u)");
    expect(f).toContain("facadeNoise(uv, 8, 29u)");
    expect(f).toContain(STUCCO_AMPLITUDE.toFixed(4));
    expect(f).toContain("facadeMultiplier(vKind, vUv)");
    expect(f).toContain("facadeWindowTint(");
    expect(CITY_WALL_VERTEX_SHADER).toContain("vKind = ");
  });

  it("keeps the lit-window rules: same bloom gain and the same lit test", () => {
    // the tint changes the visible window only; the bloom render is unchanged
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("uWindowLit * winBright * winTint");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("uWindowLit * 0.50 * winBright : vec3(0.0)");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("bool inWindow = inRect || inArch;");
  });

  it("gives the wall material the seed and per-kind mean scales", () => {
    const m = createMaterials(1234);
    expect(m.wall.uniforms.uFacadeSeed?.value).toBe(1234);
    const s = m.wall.uniforms.uFacadeScale?.value as { toArray(): number[] };
    expect(s.toArray()).toEqual(FACADE_KINDS.map(patternMeanScale));
  });
});

describe("roof slate material", () => {
  it("has a repeat-wrapped slate map and a colour factor of 1 / 0.92", () => {
    const m = createMaterials(7);
    const roof: MeshLambertMaterial = m.roof;
    expect(roof.map).not.toBeNull();
    expect(roof.map?.wrapS).toBe(1000); // RepeatWrapping
    expect(roof.map?.wrapT).toBe(1000);
    expect(roof.color.r * ROOF_TEXTURE_MEAN).toBeCloseTo(1, 6);
  });
});
