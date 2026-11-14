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
import type { WolfyMaterial } from "./actors";
import { createMonsterMaterials, type MonsterMaterials } from "./monster-rigs";
import { WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER, WINDOW_LIT_RGB } from "./window-texture";

export const SKY_COLOUR = "#120826";
export const FOG_COLOUR = "#2a1347";

// Renderer_3D readability colours. The shared palette (used by Renderer_2D) is left untouched.
export const ASPHALT_3D = "#9a88b8";
export const WALL_3D = "#1c1430";
export const ROOF_3D = "#120c20";
export const EDGE_GLOW_3D = "#b98cff";
export const NIGHT_GROUND_COLOUR = "#0e0620";

export type Materials = {
  ground: MeshBasicMaterial;
  asphalt: MeshLambertMaterial;
  sidewalk: MeshLambertMaterial;
  glow: MeshBasicMaterial;
  wall: ShaderMaterial;
  roof: MeshLambertMaterial;
  lampPost: MeshLambertMaterial;
  lampGlow: MeshBasicMaterial;
  treat: MeshLambertMaterial;
  pumpkin: MeshLambertMaterial;
  bat: MeshBasicMaterial;
  sky: MeshBasicMaterial;
  stars: PointsMaterial;
  moon: MeshBasicMaterial;
  moonHalo: MeshBasicMaterial;
  woody: Record<"body" | "dark" | "face", MeshLambertMaterial>;
  wolfy: Record<"body" | "dark" | "eye" | "glowEye", MeshLambertMaterial | MeshBasicMaterial>;
  wolfyTint: Record<WolfyMaterial, MeshLambertMaterial>;
  /** Materials of Drac, Mummie and Franky (slots 1 to 3). */
  monsters: MonsterMaterials;
};

const actor = (colour: string, emissive = "#000000"): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: colour, emissive, fog: false });

export function createMaterials(): Materials {
  const wall = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uRise: { value: 1 },
        uWall: { value: new Color(WALL_3D) },
        uWindowLit: { value: new Color().setRGB(WINDOW_LIT_RGB[0], WINDOW_LIT_RGB[1], WINDOW_LIT_RGB[2]) },
        uWindowDark: { value: new Color("#1a1030") },
      },
    ]),
    vertexShader: WALL_VERTEX_SHADER,
    fragmentShader: WALL_FRAGMENT_SHADER,
    fog: true,
  });
  return {
    ground: new MeshBasicMaterial({ color: NIGHT_GROUND_COLOUR, side: DoubleSide, fog: false }),
    asphalt: new MeshLambertMaterial({ color: ASPHALT_3D, side: DoubleSide }),
    sidewalk: new MeshLambertMaterial({
      color: "#3a2f52", side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }),
    glow: new MeshBasicMaterial({
      color: EDGE_GLOW_3D, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
    wall,
    roof: new MeshLambertMaterial({ color: ROOF_3D }),
    lampPost: new MeshLambertMaterial({ color: "#2a2236" }),
    lampGlow: new MeshBasicMaterial({
      color: "#ffb347", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false,
    }),
    treat: actor(palette.bone, "#6b6250"),
    pumpkin: actor(palette.pumpkin, "#a04e10"),
    bat: new MeshBasicMaterial({ color: "#0a0414", side: DoubleSide, fog: false }),
    sky: new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }),
    stars: new PointsMaterial({ color: "#f5eefc", size: 2, sizeAttenuation: false, fog: false }),
    moon: new MeshBasicMaterial({ color: "#f3efd8", fog: false }),
    moonHalo: new MeshBasicMaterial({
      color: "#9fb4ff", transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false, fog: false,
    }),
    woody: { body: actor(palette.woody), dark: actor("#a8703a"), face: actor("#1a0b2e") },
    wolfy: {
      body: actor("#3d3a5c"),
      dark: actor("#26233d"),
      eye: new MeshBasicMaterial({ color: "#ffffff", fog: false }),
      glowEye: new MeshBasicMaterial({ color: "#b6ff3c", fog: false }),
    },
    wolfyTint: {
      normal: actor("#3d3a5c"),
      pale: actor(palette.frightenedWolfy, "#2a5a52"),
      paleFlash: actor("#ffffff", "#bbbbbb"),
      paleBright: actor("#c8fff4", "#60b0a0"),
      sleepy: actor("#4a4e78"),
    },
    monsters: createMonsterMaterials(),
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
