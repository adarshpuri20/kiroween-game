// Drac's part lists on the new character pipeline: triangle cap, original design (hood, no collar), table sizes.
// Validates: Requirements 7.5, 9.2, 9.5, 9.12
import { describe, expect, it } from "vitest";
import { DRAC_SET } from "../../../game/render3d/characters/drac";
import { WOLFY } from "../../../game/render3d/characters/wolfy";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { ACTOR_TRIANGLE_CAP, builtForm, FORM_KEYS, totalTriangles } from "./characters/form-checks";

describe("Drac parts", () => {
  it.each(FORM_KEYS)("%s form is at most Actor_Triangle_Cap triangles with outline", (form) => {
    expect(totalTriangles(builtForm(DRAC_SET, form))).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
  });

  it("is built in code only, with no external asset reference", () => {
    expect(JSON.stringify(DRAC_SET)).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
  });

  it("uses the table numbers and differs from Wolfy and between forms", () => {
    expect(DRAC_SET.heightM.active).toBe(HEIGHTS_M[1]);
    expect(DRAC_SET.footprintM).toEqual(FOOTPRINT_M[1]);
    expect(DRAC_SET.heightM.active).toBeGreaterThan(WOLFY.heightM.active);
    expect(DRAC_SET.heightM.frightened).toBeLessThan(DRAC_SET.heightM.active);
    expect(DRAC_SET.heightM.den).toBeLessThan(DRAC_SET.heightM.frightened);
  });

  it("has a hood and two fangs, two glowing eyes, and no collar or hairline part", () => {
    const names = DRAC_SET.active.map((p) => p.name);
    expect(names).toContain("hood");
    expect(DRAC_SET.active.filter((p) => p.name.startsWith("fang"))).toHaveLength(2);
    expect(DRAC_SET.active.filter((p) => p.bloom)).toHaveLength(2);
    for (const form of FORM_KEYS) {
      for (const p of DRAC_SET[form]) expect(p.name).not.toMatch(/collar|widow|peak|hairline/i);
    }
  });
});
