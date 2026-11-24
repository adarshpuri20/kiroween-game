// Gaslamp_Palette: base colours (albedo, sRGB hex) of the city, tuned in visual-city-shape task 13.1
// against Environment_Value_Band_B under the key light of lighting.ts (see city/environment-band.ts and
// tests/game/render3d/city/band-b.test.ts). Warm brick, cream stucco and dark wood trim for buildings;
// neutral stone, soil and moss elsewhere. Every colour has HSL saturation at most 0.40, and the rendered
// hue of ground, walls and roofs stays outside 240 to 300 degrees (no lavender or violet cast).
// The numbers are albedo: they look lighter than the rendered result, which is tone mapped at night.

export const BRICK = "#b4725c";
export const STUCCO = "#917f5f";
export const WOOD_TRIM = "#a07a52";
export const ASPHALT = "#4e5256";
export const KERB_STONE = "#706e66";
export const SIDEWALK_STONE = "#625f58";
export const SLAB_TOP = "#58564e";
export const SLAB_STONE = "#5c5a54";
export const SLAB_SOIL = "#6a5440";
export const GREEN = "#4a5a40";
export const PLAZA = "#605e58";
export const TREE_CROWN = "#5f7d4f";
export const TREE_TRUNK = "#5a4636";
export const MARKING = "#9a9680";
export const LAMP_POST = "#5e5648";
/**
 * Portal pad paint (characters-feel-world task 8.15): violet-white, the painterly-neon accent. It is not part of
 * GASLAMP_PALETTE: the ground hue rule (no violet cast) covers the city, and the pad is a deliberate marker.
 * maze-dual-carriageway-and-wraps task 6.1 (criterion 2.17): dimmed from #c9b6ff (relative luminance 0.53) to about
 * 0.20, still violet (hue 252). The brighter pad spilled into the FC5 ring of a tall monster at a junction.
 */
export const PORTAL_PAD = "#7f6ec0";

/** The three wall colours; a building picks one with `hash32(seed, id) % 3`. */
export const BUILDING_COLOURS = [BRICK, STUCCO, WOOD_TRIM] as const;

/** Every palette colour by name. */
export const GASLAMP_PALETTE = {
  BRICK,
  STUCCO,
  WOOD_TRIM,
  ASPHALT,
  KERB_STONE,
  SIDEWALK_STONE,
  SLAB_TOP,
  SLAB_STONE,
  SLAB_SOIL,
  GREEN,
  PLAZA,
  TREE_CROWN,
  TREE_TRUNK,
  MARKING,
  LAMP_POST,
} as const;
