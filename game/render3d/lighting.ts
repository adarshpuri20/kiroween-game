// Night lighting: one moon key light and one hemisphere fill. No shadows, no point lights
// (lamp light is baked into the environment and drawn as decals; see Requirement 6).
//
// Intensities (tuned with pipeline/shading-model.ts, task 2.4):
//   MOON_INTENSITY = 1.65, HEMI_INTENSITY = 1.35  (the design started at 1.1 / 0.9)
// With the tuned asphalt colour in materials.ts they render the asphalt inside [0.01, 0.035]
// relative luminance. The numbers are checked in tests/game/render3d/lighting.test.ts.
import { DirectionalLight, HemisphereLight } from "three";

export const MOON_COLOUR = "#9fb4ff";
export const HEMI_SKY_COLOUR = "#4a3a82";
export const HEMI_GROUND_COLOUR = "#1c1236";
export const MOON_INTENSITY = 1.65;
export const HEMI_INTENSITY = 1.35;
/** The moon sits here relative to the sky group; the key light shines from it toward the origin. */
export const MOON_POSITION = { x: -190, y: 190, z: -285 } as const;

export type NightLights = { moonlight: DirectionalLight; hemisphere: HemisphereLight };

/** Builds the two lights. The caller adds them to the scene. */
export function createLights(): NightLights {
  const moonlight = new DirectionalLight(MOON_COLOUR, MOON_INTENSITY);
  moonlight.name = "moonlight";
  moonlight.position.set(MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z);
  moonlight.castShadow = false;
  const hemisphere = new HemisphereLight(HEMI_SKY_COLOUR, HEMI_GROUND_COLOUR, HEMI_INTENSITY);
  hemisphere.name = "hemisphere";
  hemisphere.position.set(0, 1, 0);
  return { moonlight, hemisphere };
}
