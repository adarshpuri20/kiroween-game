// visual-pipeline-characters task 3.5: Drac, Mummie and Franky part lists.
// **Validates: Requirements 7.1, 7.5, 7.7, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 17.4, 19.1, 19.2, 20.2, 20.3**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { ACTOR_SAT_MIN, hslSaturation } from "../../../../game/render3d/visibility";
import { BAND_B } from "../../../../game/render3d/city/environment-band";
import { ASPHALT_RENDERED_MAX_LUM } from "../../../../game/render3d/pipeline/shading-model";
import { palette } from "../../../../game/render/palette";
import {
  ACTORS,
  FORMS,
  FOOTPRINT_M,
  HEIGHTS_M,
  centreZ,
  contrastAgainst,
  extentX,
  footprintOf,
  formBounds,
  hueDeg,
  litLuminance,
  mainBody,
  meanValueBetween,
  partBounds,
  totalTriangles,
} from "./monster-form-helpers";

const ACTOR_TRIANGLE_CAP = 4000;
// "bolt" is allowed for Franky only (characters-feel-world 1.7, Req 1.1: stitched brute with bolt geometry).
const BANNED_NAMES = ["bolt", "standCollar", "widowsPeak", "flatTop", "skirt"];

const cases = ACTORS.flatMap((a) => FORMS.map((f) => ({ ...a, form: f, label: `${a.name}:${f}` })));
const h = (set: CharSet, f: FormKey): number => set.heightM[f];
const near = (got: number, want: number, tol = 0.02): boolean => Math.abs(got - want) <= want * tol;

describe("table", () => {
  for (const a of ACTORS) {
    it(`${a.name}: heightM and footprintM come from footprint-table.ts`, () => {
      expect(a.set.heightM.active).toBe(HEIGHTS_M[a.slot]);
      for (const f of FORMS) expect(a.set.footprintM[f]).toBe(FOOTPRINT_M[a.slot]![f]);
      expect(a.set.heightM.frightened).toBeLessThan(a.set.heightM.active);
      expect(a.set.heightM.den).toBeLessThanOrEqual(a.set.heightM.active * 0.4);
    });
  }
  it("HUD colours of the three actors are unchanged and each body uses its HUD colour", () => {
    const hud = { drac: "#a35cff", mummie: "#e8c547", franky: "#3f7bff" } as const;
    for (const a of ACTORS) {
      expect(palette[a.name]).toBe(hud[a.name]);
      // Drac's torso is a violet of its own (characters-feel-world 1.2) and Mummie's body is Forest-approved
      // sand gold (characters-feel-world 1.6); the HUD/disc colours are unchanged.
      const body = { drac: "#9a50ff", mummie: "#c8a84b", franky: hud.franky } as const;
      expect(mainBody(a.set, "active").colour).toBe(body[a.name]);
    }
  });
});

describe.each(cases)("$label", ({ set, slot, form, label, name }) => {
  const parts = set[form];
  const height = h(set, form);
  const bounds = formBounds(parts, height);

  it("built bounds match the table within 2%", () => {
    expect(near(bounds.max[1], height), `${label} height ${bounds.max[1]} vs ${height}`).toBe(true);
    expect(Math.abs(bounds.min[1])).toBeLessThan(0.05);
    expect(near(footprintOf(bounds), FOOTPRINT_M[slot]![form]), `${label} footprint ${footprintOf(bounds)}`).toBe(true);
  });

  it("stays within the triangle cap including the outline", () => {
    expect(totalTriangles(parts, height)).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
  });

  it("curved parts use 16 to 24 radial segments", () => {
    for (const p of parts) {
      expect(p.radial).toBeGreaterThanOrEqual(16);
      expect(p.radial).toBeLessThanOrEqual(24);
    }
  });

  it("body colour has 3:1 contrast against the rendered asphalt", () => {
    const ratio = contrastAgainst(litLuminance(mainBody(set, form).colour), ASPHALT_RENDERED_MAX_LUM);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  it("every accent part sits at or above one third of heightM", () => {
    const accents = parts.filter((p) => p.accent);
    expect(accents.length).toBeGreaterThan(0);
    for (const p of accents) expect(partBounds(p, height).min[1], `${label}/${p.name}`).toBeGreaterThanOrEqual(height / 3 - 1e-6);
  });

  it("has a frontCue part on the front side of the form centre", () => {
    const cues = parts.filter((p) => p.frontCue);
    expect(cues.length).toBeGreaterThan(0);
    expect(cues.some((p) => centreZ(partBounds(p, height)) > centreZ(bounds) + 0.1)).toBe(true);
  });

  it("is lighter in the upper third than in the lower third", () => {
    const upper = meanValueBetween(parts, height, (2 * height) / 3, Infinity);
    const lower = meanValueBetween(parts, height, -Infinity, height / 3);
    expect(upper).toBeGreaterThan(lower);
  });

  it("has glowing parts only in the active form", () => {
    const glow = parts.filter((p) => p.bloom);
    if (form === "active") expect(glow.length).toBeGreaterThan(0);
    else expect(glow).toHaveLength(0);
  });

  it("has no banned part names and no wavy-hem parts", () => {
    for (const p of parts) {
      for (const bad of BANNED_NAMES) {
        if (name === "franky" && bad === "bolt") continue;
        expect(p.name.toLowerCase()).not.toContain(bad.toLowerCase());
      }
      expect(p.name).not.toMatch(/hem|wav|scallop|ruffle/i);
    }
    expect(name).toBeTruthy();
  });

  if (form !== "active") {
    it("body Value is above the Environment_Value_Band", () => {
      expect(litLuminance(mainBody(set, form).colour)).toBeGreaterThan(Math.max(BAND_B.wall.max, BAND_B.roof.max));
    });
  }
});

describe("active form specifics", () => {
  it("active main body colours meet the saturation floor", () => {
    for (const a of ACTORS) expect(hslSaturation(mainBody(a.set, "active").colour)).toBeGreaterThanOrEqual(ACTOR_SAT_MIN);
  });

  it("frightened silhouettes differ in height and width from the active form", () => {
    for (const a of ACTORS) {
      const act = formBounds(a.set.active, h(a.set, "active"));
      const fr = formBounds(a.set.frightened, h(a.set, "frightened"));
      expect(Math.abs(fr.max[1] - act.max[1]) / act.max[1]).toBeGreaterThan(0.05);
      expect(Math.abs(extentX(fr) - extentX(act)) / extentX(act), `${a.name} width`).toBeGreaterThan(0.05);
    }
  });

  it("Drac: violet gaunt torso, pale face as frontCue, two coat panels, collar, fangs", () => {
    const p = ACTORS[0].set.active;
    expect(p.find((x) => x.name === "face")).toMatchObject({ colour: "#f0eaf8", frontCue: true, accent: true });
    expect(p.find((x) => x.name === "body")).toMatchObject({ colour: "#9a50ff", shape: "capsule" });
    expect(p.filter((x) => x.name.startsWith("coat"))).toHaveLength(2);
    expect(p.filter((x) => x.name.startsWith("collar"))).toHaveLength(2);
    expect(p.filter((x) => x.name.startsWith("fang"))).toHaveLength(2);
  });

  it("Mummie: sand body, proud lathe ring bands, arms frontCue, one glowing eye", () => {
    const p = ACTORS[1].set.active;
    const bands = p.filter((x) => x.name.startsWith("band"));
    expect(bands.length).toBeGreaterThanOrEqual(3);
    for (const b of bands) expect(b).toMatchObject({ shape: "lathe", colour: "#8a6a20" });
    expect(p.filter((x) => x.name.startsWith("arm") && x.frontCue)).toHaveLength(2);
    expect(p.filter((x) => x.bloom)).toHaveLength(1);
    expect(p.find((x) => x.name === "body")!.colour).toBe("#c8a84b");
  });

  it("Franky: blue body, three panel colours, seams, spark bloom, lime eyes, mismatched ears, no green skin", () => {
    const p = ACTORS[2].set.active;
    const colours = new Set(p.map((x) => x.colour));
    for (const c of ["#3f7bff", "#2f5fd0", "#6f9bff", "#9db8ff", "#10244f", "#9fe0ff", "#b8f53c"]) expect(colours.has(c)).toBe(true);
    expect(p.find((x) => x.name === "spark")).toMatchObject({ bloom: true, accent: true });
    expect(p.filter((x) => x.name.startsWith("seam")).every((x) => x.accent)).toBe(true);
    expect(p.find((x) => x.name === "body")!.shape).toBe("roundedBox");
    const [l, r] = [p.find((x) => x.name === "earLeft")!, p.find((x) => x.name === "earRight")!];
    expect(l.size[0]).not.toBe(r.size[0]);
    for (const f of FORMS) {
      for (const part of ACTORS[2].set[f]) {
        if (part.name.startsWith("eye")) continue;
        const hue = hueDeg(part.colour);
        const sat = hslSaturation(part.colour);
        expect(hue < 75 || hue > 165 || sat < 0.05, `${f}/${part.name} ${part.colour}`).toBe(true);
      }
    }
  });
});

describe("Feature: visual-pipeline-characters, Property 17: Environment stays inside the value band and the saturation limit", () => {
  it("the active main body colour of Drac, Mummie and Franky has saturation at least ACTOR_SAT_MIN", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ACTORS), (a) => hslSaturation(mainBody(a.set, "active").colour) >= ACTOR_SAT_MIN),
      { numRuns: 30 },
    );
  });
});

describe("Feature: visual-pipeline-characters, Property 23: The value gradient is lighter at the head and accents stay high", () => {
  it("every Form is lighter in its upper third and keeps accents above one third of its height", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ACTORS), fc.constantFrom(...FORMS), (a, f) => {
        const height = a.set.heightM[f];
        const upper = meanValueBetween(a.set[f], height, (2 * height) / 3, Infinity);
        const lower = meanValueBetween(a.set[f], height, -Infinity, height / 3);
        const accentsHigh = a.set[f].filter((p) => p.accent).every((p) => partBounds(p, height).min[1] >= height / 3 - 1e-6);
        return upper > lower && accentsHigh;
      }),
      { numRuns: 30 },
    );
  });
});
