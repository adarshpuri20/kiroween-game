// Shared helpers for the Drac, Mummie and Franky part-list tests (visual-pipeline-characters task 3.5).
import type { BufferGeometry } from "three";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import type { CharForm, CharPart, CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { DRAC_SET } from "../../../../game/render3d/characters/drac";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import { ACTOR_LIFT } from "../../../../game/render3d/characters/toon";
import { hexToLinear, lambertRadiance, renderedLuminance } from "../../../../game/render3d/pipeline/shading-model";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../../game/render3d/footprint-table";

export const FORMS: readonly FormKey[] = ["active", "frightened", "den"];
export const ACTORS = [
  { name: "drac", slot: 1, set: DRAC_SET },
  { name: "mummie", slot: 2, set: MUMMIE_SET },
  { name: "franky", slot: 3, set: FRANKY_SET },
] as const;
export type Actor = (typeof ACTORS)[number];
export { FOOTPRINT_M, HEIGHTS_M };

export type Bounds = { min: [number, number, number]; max: [number, number, number] };

function extend(b: Bounds, g: BufferGeometry | null): void {
  if (!g) return;
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)] as const;
    for (let k = 0; k < 3; k++) {
      b.min[k] = Math.min(b.min[k]!, v[k]!);
      b.max[k] = Math.max(b.max[k]!, v[k]!);
    }
  }
}

/** Bounds of the body and glow geometry of a Form (the visible mesh, outline excluded). */
export function formBounds(form: CharForm, heightM: number): Bounds {
  const g = buildForm(form, heightM);
  const b: Bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  extend(b, g.body);
  extend(b, g.glow);
  return b;
}

export const partBounds = (p: CharPart, heightM: number): Bounds => formBounds([p], heightM);

export const centreZ = (b: Bounds): number => (b.min[2] + b.max[2]) / 2;
export const extentX = (b: Bounds): number => b.max[0] - b.min[0];
export const extentZ = (b: Bounds): number => b.max[2] - b.min[2];
/** Footprint: the larger horizontal extent of the built geometry. */
export const footprintOf = (b: Bounds): number => Math.max(extentX(b), extentZ(b));

/** Triangles of body, glow and outline hull together (what Actor_Triangle_Cap counts). */
export function totalTriangles(form: CharForm, heightM: number): number {
  const g = buildForm(form, heightM);
  return triangleCount(g.body) + triangleCount(g.glow) + triangleCount(g.hull);
}

/** Mean vertex-colour Value (largest linear channel) of the body geometry between two heights. */
export function meanValueBetween(form: CharForm, heightM: number, y0: number, y1: number): number {
  const body = buildForm(form, heightM).body;
  if (!body) return 0;
  const p = body.getAttribute("position");
  const c = body.getAttribute("color");
  let sum = 0;
  let n = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y >= y0 && y < y1) {
      sum += Math.max(c.getX(i), c.getY(i), c.getZ(i));
      n++;
    }
  }
  return n > 0 ? sum / n : 0;
}

/** Rendered luminance of an up-facing surface in the top toon band, with the Actor lift (same as the shader). */
export function litLuminance(hex: string): number {
  const a = hexToLinear(hex);
  const l = lambertRadiance(a);
  return renderedLuminance([l[0] + a[0] * ACTOR_LIFT, l[1] + a[1] * ACTOR_LIFT, l[2] + a[2] * ACTOR_LIFT]);
}

export const contrastAgainst = (lum: number, other: number): number => (lum + 0.05) / (other + 0.05);

/** HSL hue in degrees of a `#rrggbb` colour (0 for greys). */
export function hueDeg(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

export const mainBody = (set: CharSet, form: FormKey): CharPart => set[form].find((p) => p.name === "body")!;
