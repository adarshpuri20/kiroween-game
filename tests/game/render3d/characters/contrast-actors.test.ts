// visual-pipeline-characters task 3.7: Actor contrast, mean rendered Value and rim edge, with the lit shading model.
// The lit model mirrors the toon shader: band light x lambert radiance + ACTOR_LIFT x vertex colour + rim, then ACES.
// **Validates: Requirements 8.6, 9.10, 17.4, 17.6, 17.9**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import { DRAC_SET } from "../../../../game/render3d/characters/drac";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import { WOLFY } from "../../../../game/render3d/characters/wolfy";
import { WOODY } from "../../../../game/render3d/characters/woody";
import type { CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { RIM_COLOUR, rimTerm } from "../../../../game/render3d/characters/rim";
import { ACTOR_LIFT, GRADIENT_BANDS } from "../../../../game/render3d/characters/toon";
import { gradientColour } from "../../../../game/render3d/characters/value-gradient";
import {
  ASPHALT_RENDERED_MAX_LUM,
  hexToLinear,
  lambertRadiance,
  renderedLuminance,
} from "../../../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import type { Vec3 } from "../../../../game/render3d/visibility";

const FORMS: readonly FormKey[] = ["active", "frightened", "den"];
const ACTORS: readonly { name: string; set: CharSet }[] = [
  { name: "woody", set: WOODY },
  { name: "wolfy", set: WOLFY },
  { name: "drac", set: DRAC_SET },
  { name: "mummie", set: MUMMIE_SET },
  { name: "franky", set: FRANKY_SET },
];
const TIERS: readonly QualityTier[] = ["high", "medium", "low"];
const TOP_BAND = GRADIENT_BANDS[GRADIENT_BANDS.length - 1]! / 255;
const LOW_BAND = GRADIENT_BANDS[0]! / 255;
const MEAN_VALUE_MIN = 0.3;

const ratio = (lum: number): number => (lum + 0.05) / (ASPHALT_RENDERED_MAX_LUM + 0.05);

/** Rendered luminance of an up-facing surface of linear `albedo` in a toon band, with the Actor lift and a rim weight. */
function litLum(albedo: Vec3, band: number, rim = 0): number {
  const l = lambertRadiance(albedo);
  const rc = hexToLinear(RIM_COLOUR);
  return renderedLuminance([
    l[0] * band + albedo[0] * ACTOR_LIFT + rc[0] * rim,
    l[1] * band + albedo[1] * ACTOR_LIFT + rc[1] * rim,
    l[2] * band + albedo[2] * ACTOR_LIFT + rc[2] * rim,
  ]);
}

/** Area-weighted mean of the lit luminance of the vertex colours of a Form's body (top band), and the mean colour. */
function formStats(set: CharSet, key: FormKey): { meanLum: number; meanColour: Vec3 } {
  const g = buildForm(set[key], set.heightM[key]).body!;
  const col = g.getAttribute("color");
  const pos = g.getAttribute("position");
  const idx = g.getIndex()!;
  let area = 0, lum = 0;
  const c: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
    const [a, b, d] = t;
    const ux = pos.getX(b) - pos.getX(a), uy = pos.getY(b) - pos.getY(a), uz = pos.getZ(b) - pos.getZ(a);
    const vx = pos.getX(d) - pos.getX(a), vy = pos.getY(d) - pos.getY(a), vz = pos.getZ(d) - pos.getZ(a);
    const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (const v of t) {
      const albedo: Vec3 = [col.getX(v), col.getY(v), col.getZ(v)];
      lum += (ar / 3) * litLum(albedo, TOP_BAND);
      for (let k = 0; k < 3; k++) c[k]! += (ar / 3) * albedo[k]!;
    }
    area += ar;
  }
  return { meanLum: lum / area, meanColour: [c[0]! / area, c[1]! / area, c[2]! / area] };
}

describe.each(ACTORS.flatMap((a) => FORMS.map((f) => ({ ...a, form: f }))))("$name $form", ({ set, form }) => {
  const stats = formStats(set, form);
  it("area-weighted body colour has 3:1 contrast against the rendered asphalt (lit model)", () => {
    expect(ratio(litLum(stats.meanColour, TOP_BAND)), "ratio").toBeGreaterThanOrEqual(3);
  });
  it("mean rendered Value is at least 0.30", () => {
    expect(stats.meanLum).toBeGreaterThanOrEqual(MEAN_VALUE_MIN);
  });
});

const EDGE_ACTORS = [
  { name: "drac", set: DRAC_SET },
  { name: "franky", set: FRANKY_SET },
] as const;

/** Edge pixel: lowest band, the darkest vertex colour of the ramp (feet), plus the rim at the given cosine. */
function edgeRatio(set: CharSet, cos: number): number {
  const body = set.active.find((p) => p.name === "body")!;
  const base = hexToLinear(body.colour);
  const foot = gradientColour(base, 0);
  return ratio(litLum(foot, LOW_BAND, rimTerm(cos)));
}

describe.each(TIERS)("rim edge, tier %s", (tier) => {
  for (const a of EDGE_ACTORS) {
    it(`${a.name} edge is at least 3:1 against the asphalt at cosines 0 to 0.35 (${tier})`, () => {
      for (let i = 0; i <= 35; i++) expect(edgeRatio(a.set, i / 100), `${a.name} cos ${i / 100}`).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("Feature: visual-pipeline-characters, Property 16: The rim separates Drac and Franky from the asphalt at every edge angle", () => {
  it("edge luminance ratio is at least 3 for any tier, any cosine in [0, 0.35], Drac and Franky", () => {
    fc.assert(
      fc.property(fc.constantFrom(...TIERS), fc.double({ min: 0, max: 0.35, noNaN: true }), fc.constantFrom(...EDGE_ACTORS), (_tier, cos, a) =>
        edgeRatio(a.set, cos) >= 3,
      ),
      { numRuns: 200 },
    );
  });
});
