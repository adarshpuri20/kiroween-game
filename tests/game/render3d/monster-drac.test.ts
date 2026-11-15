// Drac's part lists on the new character pipeline: triangle cap, original design (hood, no collar), table sizes.
// Validates: Requirements 7.5, 9.2, 9.5, 9.12
import { describe, expect, it } from "vitest";
import { DRAC_BELL_COLOUR, DRAC_BELL_RADIUS_SCALE, DRAC_SET } from "../../../game/render3d/characters/drac";
import { ACTOR_FOOTPRINT_CAP_M } from "../../../game/render3d/readability";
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

  it("bell colour is a deep violet: hue 255-285, saturation >= 0.65, luminance >= the old bell (14.1)", () => {
    const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number];
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (s: string) => { const [r, g, b] = hex(s).map(lin) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const [r, g, b] = hex(DRAC_BELL_COLOUR);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = (max - min) / max;
    const hue = max === b ? 240 + (60 * (r - g)) / (max - min) : NaN;
    expect(hue).toBeGreaterThanOrEqual(255);
    expect(hue).toBeLessThanOrEqual(285);
    expect(sat).toBeGreaterThanOrEqual(0.65);
    expect(lum(DRAC_BELL_COLOUR)).toBeGreaterThanOrEqual(lum("#a35cff"));
    expect(DRAC_SET.active.find((p) => p.name === "body")!.colour).toBe(DRAC_BELL_COLOUR);
  });

  it("the bell is 1.4x wider and the outline hull includes it (14.2)", () => {
    expect(DRAC_BELL_RADIUS_SCALE).toBe(1.4);
    const body = DRAC_SET.active.find((p) => p.name === "body")!;
    expect(body.size[0]).toBeCloseTo(2.39 * 1.4, 9);
    expect(body.outline).toBe(true);
    expect(DRAC_SET.active.find((p) => p.name === "hood")!.outline).toBe(true);
    expect(DRAC_SET.active.find((p) => p.name === "capeEdge")!.outline).toBe(true);
  });

  it("the footprint stays within the 28 m cap and the cape flare is wider than before (14.3)", () => {
    expect(FOOTPRINT_M[1]!.active).toBeLessThanOrEqual(ACTOR_FOOTPRINT_CAP_M);
    expect(FOOTPRINT_M[1]!.active).toBeGreaterThan(9.0);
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
