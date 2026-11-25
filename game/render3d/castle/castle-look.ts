// Castle look (characters-feel-world task 17.2, finding B). Pure numbers and a CPU estimate of the on-screen colour.
//
// Why the castle read lilac (measured in the 17.3b shot, found in castle-mesh.ts):
//  1. Fog. The castle is far from the camera, so scene fog (#2a1347, violet) replaced most of its colour.
//  2. The active glow colour was #6a3a96 (lilac), added on top of the body.
//  3. STONE_HIGH was violet (#2b1a5c), and the base colour #1a0d26 times the vertex colour is almost black, so the
//     lit body was only the emissive terms.
//  4. At idle the opacity 0.25 blended 75% of the backdrop in; raised to 0.4 (Forest, 2026-11-24).
// Fixes: the castle takes only CASTLE_FOG_SHARE of the fog; the body gets a navy lift from its own vertex colour
// (BODY_LIFT); the glow colour is navy-blue; the palette is navy.
import { Color } from "three";
import { CASTLE_GLOW_COLOUR, RIM_CYAN, RIM_MAGENTA, RIM_MAGENTA_SHARE, RIM_STRENGTH } from "./castle-palette";

/** Share of the scene fog the castle takes (1 = full fog). */
export const CASTLE_FOG_SHARE = 0.12;
/** The vertex colour is added to the emissive light at this strength, so stone shows its own navy. */
export const BODY_LIFT = 0.55;
/** Strength of the lit-window emissive term (independent of the castle glow ramp). */
export const WINDOW_GLOW = 1.3;

export type Rgb = { r: number; g: number; b: number };

/** Linear-light colour of a hex string. */
function linear(hex: string): Rgb {
  const c = new Color(hex);
  return { r: c.r, g: c.g, b: c.b };
}

/** Linear to display (sRGB, 0..255). */
function toSrgb(l: number): number {
  const x = Math.min(1, Math.max(0, l));
  return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
}

export type LookInput = {
  /** Vertex colour of the surface (hex). */
  vertexColour: string;
  /** Material opacity written by the state machine (0.4 idle, 1 active). */
  opacity: number;
  /** emissiveIntensity written by the state machine (0 idle, 1 fully lit). */
  glow: number;
  /** What is behind the castle (hex). */
  backdrop: string;
  /** Fresnel term 0..1 at this pixel (0 face-on, 1 at the silhouette edge). */
  rim?: number;
  /** Scene fog factor 0..1 at the castle (before CASTLE_FOG_SHARE). */
  fog?: number;
  /** True for a lit window. */
  window?: boolean;
  /** True for the east-facing side of the rim (mixed magenta). */
  east?: boolean;
};

/**
 * CPU estimate of the on-screen colour (display 0..255), following castle-mesh.ts: emissive = vertex colour x BODY_LIFT
 * + glow colour x glow + rim + window, diffuse lighting is negligible (base colour times a dark vertex colour), then
 * the castle's share of fog, then the custom alpha blend over the backdrop.
 */
export function castleScreenColour(i: LookInput): Rgb {
  const v = linear(i.vertexColour);
  const gl = linear(CASTLE_GLOW_COLOUR);
  const rimCol = linear(RIM_CYAN);
  const rimMag = linear(RIM_MAGENTA);
  const m = i.east ? RIM_MAGENTA_SHARE : 0;
  const rim = (i.rim ?? 0) * RIM_STRENGTH;
  const lit = i.window ? WINDOW_GLOW : 0;
  const fog = (i.fog ?? 0) * CASTLE_FOG_SHARE;
  const fogCol = linear("#2a1347");
  const bg = linear(i.backdrop);
  const ch = (k: "r" | "g" | "b"): number => {
    const e = v[k] * BODY_LIFT + gl[k] * i.glow + (rimCol[k] * (1 - m) + rimMag[k] * m) * rim + v[k] * lit;
    const fogged = e * (1 - fog) + fogCol[k] * fog;
    return fogged * i.opacity + bg[k] * (1 - i.opacity);
  };
  return { r: toSrgb(ch("r")), g: toSrgb(ch("g")), b: toSrgb(ch("b")) };
}
