// visual-pipeline-characters task 3.4: Woody and Wolfy part lists.
// **Validates: Requirements 7.1, 7.5, 7.7, 8.1, 8.5, 8.6, 9.1, 9.5, 9.6, 9.7, 9.10, 9.11, 17.4, 19.1, 19.2, 20.2, 20.3**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../../game/render3d/footprint-table";
import type { CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { WOODY, WOODY_COLOURS } from "../../../../game/render3d/characters/woody";
import { WOLFY, WOLFY_COLOURS } from "../../../../game/render3d/characters/wolfy";
import { ASPHALT_RENDERED_MAX_LUM, hexToLinear } from "../../../../game/render3d/pipeline/shading-model";
import { ACTOR_SAT_MIN, hslSaturation, relativeLuminance } from "../../../../game/render3d/visibility";
import { BAND_B } from "../../../../game/render3d/city/environment-band";
import { WOODY_DISC_COLOUR } from "../../../../game/render3d/readability";
import {
  ACTOR_TRIANGLE_CAP, FORM_KEYS, builtForm, formBox, hasFrontCue, mainBody, thirdsValue, totalTriangles,
} from "./form-checks";

const ACTORS: readonly { name: string; set: CharSet }[] = [
  { name: "Woody", set: WOODY },
  { name: "Wolfy", set: WOLFY },
];
const CASES = ACTORS.flatMap((a) => FORM_KEYS.map((key) => ({ ...a, key })));
const lum = (hex: string): number => relativeLuminance(hexToLinear(hex));

describe.each(CASES)("$name $key form", ({ set, key }) => {
  const form = set[key];
  const built = builtForm(set, key);
  const box = formBox(built);

  it("height and footprint match the table within 2%", () => {
    expect(Math.abs(box.maxY / set.heightM[key] - 1)).toBeLessThanOrEqual(0.02);
    expect(box.minY).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.abs((box.maxZ - box.minZ) / set.footprintM[key] - 1)).toBeLessThanOrEqual(0.02);
  });

  it("stays at or below the actor triangle cap, outline included", () => {
    expect(totalTriangles(built)).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
  });

  it("uses 16 to 24 radial segments on curved parts", () => {
    for (const p of form) {
      if (p.shape !== "roundedBox") {
        expect(p.radial).toBeGreaterThanOrEqual(16);
        expect(p.radial).toBeLessThanOrEqual(24);
      }
    }
  });

  it("keeps every accent part at or above one third of the height", () => {
    for (const p of form) if (p.accent) expect(p.pos[1], p.name).toBeGreaterThanOrEqual(set.heightM[key] / 3);
  });

  it("has a frontCue part on the front side of the form centre", () => {
    expect(hasFrontCue(form, box)).toBe(true);
  });

  it("has a lighter upper third than lower third", () => {
    const { upper, lower } = thirdsValue(built.body!, set.heightM[key]);
    expect(upper).toBeGreaterThan(lower);
  });

  it("body colour contrasts at least 3:1 against the asphalt", () => {
    const l = lum(mainBody(form).colour);
    expect((l + 0.05) / (ASPHALT_RENDERED_MAX_LUM + 0.05)).toBeGreaterThanOrEqual(3);
  });
});

describe("table agreement", () => {
  it("Wolfy active height and every footprint equal footprint-table.ts", () => {
    expect(WOLFY.heightM.active).toBe(HEIGHTS_M[0]);
    for (const k of FORM_KEYS) expect(WOLFY.footprintM[k]).toBe(FOOTPRINT_M[0]![k]);
  });
});

describe("Woody", () => {
  it("keeps the body colour and the HUD colour", () => {
    expect(mainBody(WOODY.active).colour).toBe("#f2c27b");
    expect(WOODY_COLOURS.body).toBe("#f2c27b");
    expect(WOODY_DISC_COLOUR).toBe("#fff1d6");
  });

  it("has floppy ears, a wagging tail and four legs with rigs, and nothing glows", () => {
    const f = WOODY.active;
    expect(f.filter((p) => p.rig?.kind === 3 && p.shape === "lathe")).toHaveLength(2);
    expect(f.filter((p) => p.rig?.kind === 2)).toHaveLength(1);
    // task 15.2: each of the four legs is a thigh and a shin of one limb slot (0 to 3)
    const legs = f.filter((p) => p.rig?.limb);
    expect(legs).toHaveLength(8);
    expect(legs.filter((p) => p.rig!.limb!.segment === 0).map((p) => p.rig!.limb!.slot).sort()).toEqual([0, 1, 2, 3]);
    expect(legs.filter((p) => p.rig!.limb!.segment === 1).map((p) => p.rig!.limb!.slot).sort()).toEqual([0, 1, 2, 3]);
    expect(legs.every((p) => p.rig!.kind === 1 || p.rig!.kind === -1)).toBe(true);
    expect(f.some((p) => p.bloom)).toBe(false);
    expect(f.find((p) => p.name === "collar")?.colour).toBe("#3fc1c9");
  });
});

describe("Wolfy", () => {
  const glow = (k: FormKey): number => WOLFY[k].filter((p) => p.bloom).length;

  it("has no scarf (characters-feel-world 1.4)", () => {
    expect(WOLFY.active.some((p) => p.name.startsWith("scarf"))).toBe(false);
    expect("scarf" in WOLFY_COLOURS).toBe(false);
  });

  it("has glowing eyes only in the active form", () => {
    expect(glow("active")).toBe(2);
    expect(WOLFY.active.filter((p) => p.bloom).every((p) => p.colour === "#b8f53c" && p.accent)).toBe(true);
    expect(glow("frightened")).toBe(0);
    expect(glow("den")).toBe(0);
    expect(builtForm(WOLFY, "den").glow).toBeNull();
  });

  it("frightened silhouette height and width differ from the active form", () => {
    const a = formBox(builtForm(WOLFY, "active"));
    const f = formBox(builtForm(WOLFY, "frightened"));
    expect(Math.abs(f.maxY - a.maxY)).toBeGreaterThan(1);
    expect(Math.abs(f.maxZ - f.minZ - (a.maxZ - a.minZ))).toBeGreaterThan(1);
  });

  it("frightened and den body Value is above the Environment band", () => {
    for (const k of ["frightened", "den"] as const) expect(lum(mainBody(WOLFY[k]).colour)).toBeGreaterThan(Math.max(BAND_B.wall.max, BAND_B.roof.max));
  });
});

describe("Feature: visual-pipeline-characters, Property 17: Environment stays inside the value band and the saturation limit (actor part, Woody and Wolfy)", () => {
  it("the active main body colour is at or above ACTOR_SAT_MIN", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ACTORS), (a) => hslSaturation(mainBody(a.set.active).colour) >= ACTOR_SAT_MIN),
      { numRuns: 20 },
    );
    expect(hslSaturation(mainBody(WOODY.active).colour)).toBeCloseTo(0.82, 2);
    expect(hslSaturation(mainBody(WOLFY.active).colour)).toBeCloseTo(1, 2); // was 0.49 for #bd7f40; #e54f00 is fully saturated
  });
});

describe("Feature: visual-pipeline-characters, Property 23: The value gradient is lighter at the head and accents stay high (per Form, Woody and Wolfy)", () => {
  it("every Form is lighter in the upper third and keeps accents in the upper two thirds", () => {
    fc.assert(
      fc.property(fc.constantFrom(...CASES), ({ set, key }) => {
        const { upper, lower } = thirdsValue(builtForm(set, key).body!, set.heightM[key]);
        return upper > lower && set[key].every((p) => !p.accent || p.pos[1] >= set.heightM[key] / 3);
      }),
      { numRuns: 30 },
    );
  });
});
