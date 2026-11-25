// Shared materials, created once per scene. Palette colours come from render/palette.ts.
// Actors and pickups use fog: false so they never fade into the fog. No GL context is needed to construct these.
import {
  AdditiveBlending,
  Color,
  DataTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  NearestFilter,
  RedFormat,
  UnsignedByteType,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { FACADE_KINDS, patternMeanScale } from "./city/facade-detail";
import { createRoofTexture, ROOF_TEXTURE_MEAN } from "./city/roof-texture";
import { palette } from "../render/palette";
import { ASPHALT, LAMP_POST, SIDEWALK_STONE, SLAB_TOP, STUCCO } from "./city/palette";
import { lambertRadiance, NORMAL_SOUTH, WALL_GAIN } from "./pipeline/shading-model";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER, WINDOW_LIT_RGB } from "./window-texture";
import type { WindowTable } from "./city/windows";
import { patchRoofFade, type FadeUniform } from "./fade-material";
import { createMoonMaterials } from "./world/moon-sphere";
import { createStarMaterial } from "./world/star-field";
import { createSkyBackdropMaterial } from "./world/sky-backdrop";

/** Treat bloom emissive intensity relative to the full bone colour. */
export const TREAT_BLOOM_INTENSITY = 0.03;
export const SKY_COLOUR = "#120826";
export const FOG_COLOUR = "#2a1347";

// Renderer_3D readability colours. The shared palette (used by Renderer_2D) is left untouched.
// Environment base colours are albedo values: the rendered Value (see pipeline/shading-model.ts)
// must sit in 0.01..0.12 even at the baked AO minimum, so they are much lighter than they look
// on screen. HSL saturation is at most 0.45 (visibility.ts). Task 2.4 values:
// Task 13.1: every colour now comes from the Gaslamp_Palette (no lavender albedo) and is tuned against
// Environment_Value_Band_B (city/environment-band.ts). WALL_3D and ROOF_3D are the stucco wall colour and a
// lighter stucco roof; the real-building city colours each building from BUILDING_COLOURS (city/facade.ts).
export const ASPHALT_3D = ASPHALT;
export const WALL_3D = STUCCO;
export const ROOF_3D = STUCCO; // same stucco albedo; an up-facing roof renders lighter than the wall
export const NIGHT_GROUND_COLOUR = SLAB_TOP;
export const SIDEWALK_3D = SIDEWALK_STONE;
export const LAMP_POST_3D = LAMP_POST;

/** Clear colour behind everything (the ground reaches past the sky rim, so it is rarely seen). */
export const NIGHT_BACKGROUND_COLOUR = "#0e0620";

// Environment materials carry the baked colour (albedo x AO + pool light) in vertex colours, so their
// own colour is white. The ground is a lit Lambert material like the streets, so the Value-band model holds.
const env = (extra: ConstructorParameters<typeof MeshLambertMaterial>[0] = {}): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: "#ffffff", vertexColors: true, ...extra });

export type Materials = {
  deck: MeshLambertMaterial;
  mist: MeshBasicMaterial;
  asphalt: MeshLambertMaterial;
  sidewalk: MeshLambertMaterial;
  streetDetail: MeshLambertMaterial;
  wall: ShaderMaterial;
  roof: MeshLambertMaterial;
  /** Fade table uniform of the roof material (its `value` is set with USE_FADE by scene-fade.ts). */
  roofFade: FadeUniform;
  lampPost: MeshLambertMaterial;
  lampGlow: MeshBasicMaterial;
  treat: MeshLambertMaterial;
  pumpkin: MeshLambertMaterial;
  pumpkinFace: MeshBasicMaterial;
  treatProxy: MeshBasicMaterial;
  bat: MeshBasicMaterial;
  sky: ShaderMaterial;
  stars: ShaderMaterial;
  moon: MeshStandardMaterial;
  moonArt: ShaderMaterial; // task 17.3: painted billboard with its own glow (replaces the halo material)
};

const actor = (colour: string, emissive = "#000000"): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: colour, emissive, fog: false });

/** Linear night light scale for the wall shader: radiance of a white south-facing Lambert surface (the shader adds its own shade). */
function wallLight(): Color {
  const [r, g, b] = lambertRadiance([1, 1, 1], NORMAL_SOUTH);
  return new Color().setRGB(r * WALL_GAIN, g * WALL_GAIN, b * WALL_GAIN);
}

export function createMaterials(seed = 0): Materials {
  // No window table yet: scene-world attaches one when a city exists (setWindowTable).
  const wall = createCityWallMaterial(null, seed);
  // Task 8.2: slate map (mean 0.92) and a colour factor of 1 / 0.92, so the mean roof value is unchanged.
  const roofGain = 1 / ROOF_TEXTURE_MEAN;
  const roof = env({ map: createRoofTexture(seed), color: new Color().setRGB(roofGain, roofGain, roofGain) });
  const roofFade: FadeUniform = { value: null };
  patchRoofFade(roof, roofFade);
  return {
    deck: env({ side: DoubleSide, fog: false }),
    // Vertex colour carries the fog colour and a 0.6 to 0 alpha; drawn after the deck, never writes depth.
    mist: new MeshBasicMaterial({
      color: "#ffffff", vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
    }),
    asphalt: env({ side: DoubleSide }),
    sidewalk: env({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    // Kerbs, dashes and crosswalk stripes lie on or just above other street surfaces: pull them toward the camera.
    streetDetail: env({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    wall,
    roof,
    roofFade,
    lampPost: env(),
    lampGlow: new MeshBasicMaterial({
      color: "#ffb347", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false,
    }),
    treat: actor(palette.bone, "#6b6250"),
    // Body colour comes from vertex colours (orange body, green stem); the emissive keeps it readable at night.
    pumpkin: new MeshLambertMaterial({ color: "#ffffff", emissive: "#a04e10", fog: false, vertexColors: true }),
    pumpkinFace: new MeshBasicMaterial({ color: "#ffffff", fog: false, vertexColors: true }),
    // Never drawn on MAIN; the AO and bloom passes swap their own materials for it.
    // Treats glow faintly in the bloom render: the proxy colour is TREAT_BLOOM_INTENSITY x the bone colour. Decision C2
    // set 0.25; the Stage 5 gate (task 11.2) measured that 475 proxies at 0.25 haze every street (asphalt 0.058 vs
    // 0.024 with them out of bloom) and failed FC1/FC2 at High and Medium, so it is now 0.03 (design.md, Measured results).
    treatProxy: new MeshBasicMaterial({ color: new Color(palette.bone).multiplyScalar(TREAT_BLOOM_INTENSITY), fog: false }),
    bat: new MeshBasicMaterial({ color: "#0a0414", side: DoubleSide, fog: false }),
    sky: createSkyBackdropMaterial(), // task 17.4: painted screen-space backdrop in the old dome's slot
    stars: createStarMaterial(), // task 5.5: instanced billboard stars (viewport shared by buildScene)
    ...createMoonMaterials(seed), // task 5.3: lit, textured moon sphere and the painted billboard
  };
}

/** R8 data texture of the lit-window flags, nearest-filtered so `texelFetch` reads exact texels. */
export function createWindowTexture(table: WindowTable): DataTexture {
  const tex = new DataTexture(table.flags, table.width, table.height, RedFormat, UnsignedByteType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Attaches (or, with `null`, removes) the lit-window texture of a city wall material. With no table the
 * `USE_WINDOW_TABLE` define and the texture are gone and every window is dark (Low tier, no city).
 */
export function setWindowTable(material: ShaderMaterial, table: WindowTable | null): void {
  const old = material.uniforms.uLitTable as { value: DataTexture } | undefined;
  if (old) old.value.dispose();
  const defines: Record<string, unknown> = { ...(material.defines ?? {}), WALL_SHADOW_RECEIVE: "" };
  if (table) {
    material.uniforms.uLitTable = { value: createWindowTexture(table) };
    defines.USE_WINDOW_TABLE = "";
  } else {
    delete material.uniforms.uLitTable;
    delete defines.USE_WINDOW_TABLE;
  }
  material.defines = defines;
  material.needsUpdate = true;
}

/**
 * Wall material of the real-building city. With a table the shader reads lit windows from it;
 * with `null` (Low tier) no texture and no `USE_WINDOW_TABLE` define exist and every window is dark.
 */
export function createCityWallMaterial(table: WindowTable | null, seed = 0): ShaderMaterial {
  const uniforms: Record<string, { value: unknown }> = {
    ...UniformsUtils.merge([UniformsLib.fog, UniformsLib.lights]),
    uRise: { value: 1 },
    uWallLight: { value: wallLight() },
    uBloomOnly: { value: 0 },
    uWindowLit: { value: new Color().setRGB(WINDOW_LIT_RGB[0], WINDOW_LIT_RGB[1], WINDOW_LIT_RGB[2]) },
    uWindowDark: { value: new Color("#1a1030") },
    uFadeTable: { value: null }, // set with USE_FADE by scene-fade.ts
    uFacadeSeed: { value: seed | 0 },
    uFacadeScale: { value: new Vector3(...FACADE_KINDS.map(patternMeanScale) as [number, number, number]) },
  };
  if (table) uniforms.uLitTable = { value: createWindowTexture(table) };
  return new ShaderMaterial({
    uniforms,
    defines: table ? { USE_WINDOW_TABLE: "", WALL_SHADOW_RECEIVE: "" } : { WALL_SHADOW_RECEIVE: "" },
    vertexShader: CITY_WALL_VERTEX_SHADER,
    fragmentShader: CITY_WALL_FRAGMENT_SHADER,
    fog: true,
    lights: true, // shadow receive only; the shader reads no light colour
  });
}

/** Releases every material (called from the renderer's dispose). */
export function disposeMaterials(m: Materials): void {
  const walk = (o: unknown): void => {
    if (o && typeof (o as { dispose?: unknown }).dispose === "function") (o as { dispose(): void }).dispose();
    else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(m);
}
