// Franky on the new character pipeline: triangle cap, table sizes, original design.
// **Validates: Requirements 7.5, 9.4, 9.5, 9.12**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FRANKY_SET } from "../../../game/render3d/characters/franky";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { ACTOR_TRIANGLE_CAP, builtForm, FORM_KEYS, totalTriangles } from "./characters/form-checks";

describe("Franky model", () => {
  for (const form of FORM_KEYS) {
    it(`${form} form stays within the Actor_Triangle_Cap`, () => {
      const t = totalTriangles(builtForm(FRANKY_SET, form));
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
    });
  }

  it("uses no external asset", () => {
    expect(JSON.stringify(FRANKY_SET)).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
    expect(readFileSync("game/render3d/characters/franky.ts", "utf8")).not.toMatch(/import .*\.(png|glb|gltf|obj)|fetch\(/);
  });

  it("uses the table numbers and has distinct forms", () => {
    expect(FRANKY_SET.heightM.active).toBe(HEIGHTS_M[3]);
    expect(FRANKY_SET.footprintM).toEqual(FOOTPRINT_M[3]);
    expect(FRANKY_SET.heightM.den).toBeLessThan(FRANKY_SET.heightM.frightened);
    expect(FRANKY_SET.heightM.frightened).toBeLessThan(FRANKY_SET.heightM.active);
  });

  it("has seams, a chest spark and lime eyes in the active form; no glow when frightened or asleep", () => {
    expect(FRANKY_SET.active.filter((p) => /^seam/.test(p.name)).length).toBeGreaterThanOrEqual(2);
    expect(FRANKY_SET.active.some((p) => p.name === "spark" && p.bloom)).toBe(true);
    expect(FRANKY_SET.active.filter((p) => p.bloom && p.name.startsWith("eye"))).toHaveLength(2);
    expect(FRANKY_SET.frightened.some((p) => p.bloom)).toBe(false);
    expect(FRANKY_SET.den.some((p) => p.bloom)).toBe(false);
  });

  // characters-feel-world 1.7 (Req 1.1): the active form has neck bolts; the head stays round in every form.
  it("has neck bolts with glowing tips in the active form only, and a round head in every form", () => {
    const bolts = FRANKY_SET.active.filter((p) => /^bolt(Left|Right)$/.test(p.name));
    expect(bolts).toHaveLength(2);
    expect(FRANKY_SET.active.filter((p) => /^boltTip/.test(p.name) && p.bloom)).toHaveLength(2);
    for (const form of ["frightened", "den"] as const) {
      expect(FRANKY_SET[form].some((p) => /bolt|neck/i.test(p.name))).toBe(false);
    }
    for (const form of FORM_KEYS) {
      expect(FRANKY_SET[form].find((p) => p.name === "head")?.shape).toBe("sphere");
    }
  });
});
