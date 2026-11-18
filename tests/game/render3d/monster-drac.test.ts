// Drac's part lists on the character pipeline: gaunt humanoid (characters-feel-world task 1.2), no bell.
// Validates: Requirements 1.1, 1.8, 1.10, 3.1
import { describe, expect, it } from "vitest";
import { DRAC_SET } from "../../../game/render3d/characters/drac";
import { ACTOR_FOOTPRINT_CAP_M } from "../../../game/render3d/readability";
import { WOLFY } from "../../../game/render3d/characters/wolfy";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { ACTOR_TRIANGLE_CAP, builtForm, FORM_KEYS, totalTriangles } from "./characters/form-checks";

const active = DRAC_SET.active;
const part = (name: string) => active.find((p) => p.name === name)!;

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

  it("has a high collar: collarLeft and collarRight, mirrored about the centre line and above the shoulders", () => {
    const [l, r] = [part("collarLeft"), part("collarRight")];
    expect(l).toBeDefined();
    expect(r).toBeDefined();
    expect(l.pos[0]).toBe(-r.pos[0]);
    expect(l.pos[1]).toBeGreaterThan(part("armLeft").pos[1]);
  });

  it("has two separate coat panels (no single bell) and no lathe body wider than 3.5 m", () => {
    const coats = active.filter((p) => p.name.startsWith("coat"));
    expect(coats.map((p) => p.name).sort()).toEqual(["coatLeft", "coatRight"]);
    expect(coats[0]!.pos[0]).not.toBe(coats[1]!.pos[0]);
    const body = part("body");
    expect(body.shape).not.toBe("lathe");
    for (const p of active) if (p.name === "body" && p.shape === "lathe") expect(p.size[0]).toBeLessThanOrEqual(3.5);
  });

  it("has two glowing violet eyes (bloom parts), two fangs and a face", () => {
    const glow = active.filter((p) => p.bloom);
    expect(glow.map((p) => p.name).sort()).toEqual(["eyeLeft", "eyeRight"]);
    for (const p of glow) expect(p.colour).toBe("#cc44ff");
    expect(active.filter((p) => p.name.startsWith("fang"))).toHaveLength(2);
    expect(part("face")).toBeDefined();
  });

  it("is tall and gaunt: active height at least 20 m, footprint within the actor cap", () => {
    expect(DRAC_SET.heightM.active).toBeGreaterThanOrEqual(20);
    expect(FOOTPRINT_M[1]!.active).toBeLessThanOrEqual(ACTOR_FOOTPRINT_CAP_M);
  });

  it("frightened and den forms have no bloom parts", () => {
    for (const form of ["frightened", "den"] as const) expect(DRAC_SET[form].filter((p) => p.bloom)).toHaveLength(0);
  });
});
