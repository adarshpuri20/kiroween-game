// Night lighting: one moon key light and one hemisphere fill. No shadows, no point lights
// (lamp light is baked into the environment and drawn as decals; see Requirement 6).
//
// visual-city-shape task 13.1: the key light comes from above, behind the camera and slightly west
// (KEY_DIR), so the south-facing walls the camera sees are lit by it (Requirement 5.5). The visible moon
// mesh stays at MOON_POSITION; the mismatch cannot be seen because nothing casts a shadow. The hemisphere
// fill is blue-grey (hue about 217 deg) with a warm dark ground bounce, so no surface gets a violet cast
// (Requirement 10.6). Intensities are tuned with pipeline/shading-model.ts against Environment_Value_Band_B;
// the numbers are checked in tests/game/render3d/lighting.test.ts. Two lights in total (a hard limit).
import { DirectionalLight, HemisphereLight } from "three";

export const MOON_COLOUR = "#b4c2ea";
export const HEMI_SKY_COLOUR = "#6e7d96";
export const HEMI_GROUND_COLOUR = "#7a7468";
export const MOON_INTENSITY = 2.2;
export const HEMI_INTENSITY = 4.6;
/** The visible moon sits here relative to the sky group. It is scenery only; the key light uses KEY_DIR. */
export const MOON_POSITION = { x: -190, y: 190, z: -285 } as const;

const KEY_RAW = [-0.35, 0.72, 0.6] as const;
const KEY_LEN = Math.hypot(KEY_RAW[0], KEY_RAW[1], KEY_RAW[2]);
/** Unit direction from a surface toward the key light, Scene_Space (x east, y up, z south). */
export const KEY_DIR = [KEY_RAW[0] / KEY_LEN, KEY_RAW[1] / KEY_LEN, KEY_RAW[2] / KEY_LEN] as const;
/** Distance of the directional light's position from the origin (direction only matters). */
export const KEY_DISTANCE = 400;

export type NightLights = { moonlight: DirectionalLight; hemisphere: HemisphereLight };

/** Builds the two lights. The caller adds them to the scene. */
export function createLights(): NightLights {
  const moonlight = new DirectionalLight(MOON_COLOUR, MOON_INTENSITY);
  moonlight.name = "moonlight";
  moonlight.position.set(KEY_DIR[0] * KEY_DISTANCE, KEY_DIR[1] * KEY_DISTANCE, KEY_DIR[2] * KEY_DISTANCE);
  // Spec C task 2.2: the key light casts; the renderer ignores this while shadowMap.enabled is false.
  moonlight.castShadow = true;
  const hemisphere = new HemisphereLight(HEMI_SKY_COLOUR, HEMI_GROUND_COLOUR, HEMI_INTENSITY);
  hemisphere.name = "hemisphere";
  hemisphere.position.set(0, 1, 0);
  return { moonlight, hemisphere };
}
