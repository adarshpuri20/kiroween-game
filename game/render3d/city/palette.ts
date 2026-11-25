// Gaslamp_Palette: base colours (albedo, sRGB hex) of the city, tuned in visual-city-shape task 13.1
// against Environment_Value_Band_B under the key light of lighting.ts (see city/environment-band.ts and
// tests/game/render3d/city/band-b.test.ts).
// Painterly-neon theme (characters-feel-world task 5.8, Requirement 33): the same values re-hued, not re-lit. Each
// colour keeps the relative luminance of its Gaslamp value (within 1.5%), so FC1, FC2, FC4, FC5 and F4 keep their
// numbers; only the hue moves. Streets, kerbs, slab and plaza go to deep night blue-slate; walls go to coral brick,
// periwinkle stucco and warm rose trim (soft hand-painted warmth against cool streets); trees lean teal. Kerb and stucco
// were lowered 7 to 10% (sidewalk 3%, for the lamp-pool cap of 0.06 in bake-lighting.test.ts) from the equal-luminance value because the warm key light renders
// blue albedo brighter (Band B limits). Rose and violet hues failed the Band B hue rule after lighting, so trim is warm.
// Every colour has HSL saturation at most 0.40, and the albedo hue stays outside 240 to 300 degrees (Band B bans
// that range, so the violet of the theme lives in the lights, fog, sky and the accents below, not in the albedo).
// The numbers are albedo: they look lighter than the rendered result, which is tone mapped at night.

export const BRICK = "#b77065";
export const STUCCO = "#6f7ca3";
export const WOOD_TRIM = "#a77569";
export const ASPHALT = "#4a5162";
export const KERB_STONE = "#60697a";
export const SIDEWALK_STONE = "#555d6a";
export const SLAB_TOP = "#505666";
export const SLAB_STONE = "#555a68";
export const SLAB_SOIL = "#6a5440"; // unchanged: a less saturated soil renders violet under the blue fill (Band B hue rule)
export const GREEN = "#3e5b5d";
export const PLAZA = "#595e6c";
export const TREE_CROWN = "#507d72";
export const TREE_TRUNK = "#524843";
export const MARKING = "#89979f";
export const LAMP_POST = "#525664";
/**
 * Painterly-neon accents (task 5.8). Not part of GASLAMP_PALETTE: they are light colours (rim, glow, circuit line),
 * not albedo, so the Band B hue and saturation rules do not apply. The cyan equals PORTAL_GLOW_COLOUR.
 */
export const NEON_CYAN = "#52d9ff";
export const NEON_MAGENTA = "#ff3df2";
/** Lamp glow stays warm gaslight amber (the quarter is named for its lamps). */
export const LAMP_GLOW_AMBER = "#ffb347";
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
