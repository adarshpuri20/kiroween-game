// Shared materials, created once per scene. Palette colours come from render/palette.ts.
// Actors and pickups use fog: false so they never fade into the fog. No GL context is needed to construct these.
import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PointsMaterial,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from "three";
import { palette } from "../render/palette";
import { lambertRadiance } from "./pipeline/shading-model";
import { WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER, WINDOW_LIT_RGB } from "./window-texture";

/** Treat bloom emissive intensity relative to the full bone colour. */
export const TREAT_BLOOM_INTENSITY = 0.5;
export const SKY_COLOUR = "#120826";
export const FOG_COLOUR = "#2a1347";

// Renderer_3D readability colours. The shared palette (used by Renderer_2D) is left untouched.
// Environment base colours are albedo values: the rendered Value (see pipeline/shading-model.ts)
// must sit in 0.01..0.12 even at the baked AO minimum, so they are much lighter than they look
// on screen. HSL saturation is at most 0.45 (visibility.ts). Task 2.4 values:
export const ASPHALT_3D = "#9a88b8"; // unchanged, sat 0.25, rendered 0.028
export const WALL_3D = "#c0b0dc"; // was #1c1430, sat 0.39
export const ROOF_3D = "#988cb4"; // was #120c20 (sat 0.455), now sat 0.21
export const EDGE_GLOW_3D = "#b98cff";
export const NIGHT_GROUND_COLOUR = "#978ab0"; // was #0e0620 (sat 0.68), now sat 0.19
export const SIDEWALK_3D = "#b0a0cc"; // was #3a2f52, sat 0.30
export const LAMP_POST_3D = "#a090bc"; // was #2a2236, sat 0.25

/** Clear colour behind everything (the ground reaches past the sky rim, so it is rarely seen). */
export const NIGHT_BACKGROUND_COLOUR = "#0e0620";

// Environment materials carry the baked colour (albedo x AO + pool light) in vertex colours, so their
// own colour is white. The ground is a lit Lambert material like the streets, so the Value-band model holds.
const env = (extra: ConstructorParameters<typeof MeshLambertMaterial>[0] = {}): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: "#ffffff", vertexColors: true, ...extra });

export type Materials = {
  ground: MeshLambertMaterial;
  asphalt: MeshLambertMaterial;
  sidewalk: MeshLambertMaterial;
  glow: MeshBasicMaterial;
  wall: ShaderMaterial;
  roof: MeshLambertMaterial;
  lampPost: MeshLambertMaterial;
  lampGlow: MeshBasicMaterial;
  treat: MeshLambertMaterial;
  pumpkin: MeshLambertMaterial;
  pumpkinFace: MeshBasicMaterial;
  treatProxy: MeshBasicMaterial;
  bat: MeshBasicMaterial;
  sky: MeshBasicMaterial;
  stars: PointsMaterial;
  moon: MeshBasicMaterial;
  moonHalo: MeshBasicMaterial;
};

const actor = (colour: string, emissive = "#000000"): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: colour, emissive, fog: false });

/** Linear night light scale for the wall shader: radiance of a white up-facing Lambert surface. */
function wallLight(): Color {
  const [r, g, b] = lambertRadiance([1, 1, 1]);
  return new Color().setRGB(r, g, b);
}

export function createMaterials(): Materials {
  const wall = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uRise: { value: 1 },
        uWallLight: { value: wallLight() },
        uBloomOnly: { value: 0 },
        uWindowLit: { value: new Color().setRGB(WINDOW_LIT_RGB[0], WINDOW_LIT_RGB[1], WINDOW_LIT_RGB[2]) },
        uWindowDark: { value: new Color("#1a1030") },
      },
    ]),
    vertexShader: WALL_VERTEX_SHADER,
    fragmentShader: WALL_FRAGMENT_SHADER,
    fog: true,
  });
  return {
    ground: env({ side: DoubleSide, fog: false }),
    asphalt: env({ side: DoubleSide }),
    sidewalk: env({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    glow: new MeshBasicMaterial({
      color: EDGE_GLOW_3D, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
    wall,
    roof: env(),
    lampPost: env(),
    lampGlow: new MeshBasicMaterial({
      color: "#ffb347", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false,
    }),
    treat: actor(palette.bone, "#6b6250"),
    // Body colour comes from vertex colours (orange body, green stem); the emissive keeps it readable at night.
    pumpkin: new MeshLambertMaterial({ color: "#ffffff", emissive: "#a04e10", fog: false, vertexColors: true }),
    pumpkinFace: new MeshBasicMaterial({ color: "#ffffff", fog: false, vertexColors: true }),
    // Never drawn on MAIN; the AO and bloom passes swap their own materials for it.
    // Treats glow at half intensity in the bloom render (decision C2): the proxy colour is half the bone colour.
    treatProxy: new MeshBasicMaterial({ color: new Color(palette.bone).multiplyScalar(TREAT_BLOOM_INTENSITY), fog: false }),
    bat: new MeshBasicMaterial({ color: "#0a0414", side: DoubleSide, fog: false }),
    sky: new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }),
    stars: new PointsMaterial({ color: "#f5eefc", size: 2, sizeAttenuation: false, fog: false }),
    moon: new MeshBasicMaterial({ color: "#f3efd8", fog: false }),
    moonHalo: new MeshBasicMaterial({
      color: "#9fb4ff", transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false, fog: false,
    }),
  };
}

/** Releases every material (called from the renderer's dispose). */
export function disposeMaterials(m: Materials): void {
  const walk = (o: unknown): void => {
    if (o && typeof (o as { dispose?: unknown }).dispose === "function") (o as { dispose(): void }).dispose();
    else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(m);
}
