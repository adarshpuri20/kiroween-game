// Baked_Lighting for the streetDetail mesh (kerbs, lane markings, crosswalks). Each vertex class has
// an albedo; the vertex colour is albedo x AO plus lamp pool light, like the other street meshes.
// Kerbs sit in Environment_Value_Band_B (kerb and sidewalk 0.04 to 0.08 rendered). Markings and
// crosswalk stripes are brighter on purpose; the mesh is on the MAIN layer only, so they never bloom.
import { BufferAttribute, BufferGeometry } from "three";
import { KERB_STONE, MARKING, PORTAL_PAD } from "../city/palette";
import { DetailClass } from "../city/strip";
import { PUMPKIN_BODY_COLOUR } from "../pumpkin-geometry";
import { hexToLinear } from "../pipeline/shading-model";
import { aoFactorGround, bakeVertexColour } from "./bake-lighting";
import type { BakeField } from "./bake-apply";

/**
 * Kerb albedo: the palette's KERB_STONE (task 13.1 tuned it so an up-facing kerb renders at about 0.065,
 * inside the kerb band 0.04 to 0.08 and at least 1.5 times the asphalt).
 */
export const KERB_ALBEDO = KERB_STONE;
/** Paint: a pale stucco, never white, brighter than the kerb on purpose. */
export const MARKING_ALBEDO = MARKING;

/** Albedo (sRGB hex) per DetailClass id. */
export const DETAIL_ALBEDO: Readonly<Record<number, string>> = {
  [DetailClass.KERB_TOP]: KERB_ALBEDO,
  [DetailClass.KERB_FACE]: KERB_ALBEDO,
  [DetailClass.MARKING]: MARKING_ALBEDO,
  [DetailClass.CROSSWALK]: MARKING_ALBEDO,
  [DetailClass.PORTAL]: PORTAL_PAD,
  /** End_Cap fence: the pumpkin body orange, so a capped road end reads as a Halloween barrier. */
  [DetailClass.BARRIER]: PUMPKIN_BODY_COLOUR,
};

/** Geometry with `position` (world metres) and one class id per vertex; writes the `color` attribute. */
export function bakeDetail(g: BufferGeometry, classes: Uint8Array, field: BakeField): void {
  const pos = g.getAttribute("position");
  if (!pos) return;
  const linear = new Map<number, ReturnType<typeof hexToLinear>>();
  for (const [k, hex] of Object.entries(DETAIL_ALBEDO)) linear.set(Number(k), hexToLinear(hex));
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const albedo = linear.get(classes[i] ?? DetailClass.KERB_TOP) ?? hexToLinear(KERB_STONE);
    const c = bakeVertexColour(albedo, aoFactorGround(field.distToFootprint(x, z)), field.distToLamp(x, z));
    out[i * 3] = c[0];
    out[i * 3 + 1] = c[1];
    out[i * 3 + 2] = c[2];
  }
  g.setAttribute("color", new BufferAttribute(out, 3));
}
