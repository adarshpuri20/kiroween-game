// Mummie on the new character pipeline: triangle cap, table sizes, agreed parts.
// **Validates: Requirements 7.5, 9.3, 9.5**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MUMMIE_SET } from "../../../game/render3d/characters/mummie";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { ACTOR_TRIANGLE_CAP, builtForm, FORM_KEYS, totalTriangles } from "./characters/form-checks";

describe("Mummie model", () => {
  for (const form of FORM_KEYS) {
    it(`${form} form stays within the Actor_Triangle_Cap`, () => {
      const t = totalTriangles(builtForm(MUMMIE_SET, form));
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
    });
  }

  it("uses no external asset", () => {
    expect(JSON.stringify(MUMMIE_SET)).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
    expect(readFileSync("game/render3d/characters/mummie.ts", "utf8")).not.toMatch(/import .*\.(png|glb|gltf|obj)|fetch\(/);
  });

  it("uses the table numbers and has distinct forms", () => {
    expect(MUMMIE_SET.heightM.active).toBe(HEIGHTS_M[2]);
    expect(MUMMIE_SET.footprintM).toEqual(FOOTPRINT_M[2]);
    expect(MUMMIE_SET.heightM.den).toBeLessThan(MUMMIE_SET.heightM.frightened);
    expect(MUMMIE_SET.heightM.frightened).toBeLessThan(MUMMIE_SET.heightM.active);
  });

  it("has the agreed parts: arms forward, one bare glowing eye gap, no glow when frightened or asleep", () => {
    const names = MUMMIE_SET.active.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["armLeft", "armRight", "eyeGap", "bandHead"]));
    expect(MUMMIE_SET.active.filter((p) => p.bloom)).toHaveLength(1);
    expect(MUMMIE_SET.frightened.some((p) => p.bloom)).toBe(false);
    expect(MUMMIE_SET.den.some((p) => p.bloom)).toBe(false);
  });
});
