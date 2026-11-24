// Toon material for Actors: 4-band gradient map, vertex colours, rig displacement in the vertex shader.
// All tint variants of an actor share one RigUniforms object and one shader program (fixed cache key).
import { Color, DataTexture, MeshToonMaterial, NearestFilter, RedFormat, UnsignedByteType, Vector2, Vector4 } from "three";
import type { IUniform } from "three";
import { JOINTS, LIMB_SLOTS, type JointConfig } from "./joints";
import { RIGGED_GLSL, TWIST_GLSL } from "./rig-glsl";
import { RIM_COLOUR, RIM_GLSL, RIM_POWER, RIM_STEP, RIM_STRENGTH, RIM_UNIFORMS_GLSL } from "./rim";

/**
 * Fraction of the vertex colour added to the lit result.
 * Task 3.7 final numbers (checked by tests/game/render3d/characters/contrast-actors.test.ts with shading-model.ts):
 * ACTOR_LIFT 1.5, GRADIENT_BANDS unchanged [96, 150, 208, 255], RIM_STRENGTH 0.45, RAMP_FOOT 0.72 (unchanged).
 * The night key and fill light are dim (a violet body lights to about 0.09 luminance at lift 0.25), so the lift
 * carries the Actor's brightness: it gives every Actor a mean rendered Value of at least 0.30 (Wolfy, the lowest, about 0.34)
 * and every body colour at least 0.205 luminance (3:1 against ASPHALT_RENDERED_MAX_LUM) in every band.
 */
export const ACTOR_LIFT = 1.5;

/** Shared rim and lift uniforms. Constants: nothing writes them per frame, so Reduce_Motion cannot change them. */
export const RIM_UNIFORMS = {
  uRimColour: { value: new Color(RIM_COLOUR) } as IUniform<Color>,
  uRimPower: { value: RIM_POWER } as IUniform<number>,
  uRimStrength: { value: RIM_STRENGTH } as IUniform<number>,
  uRimStep: { value: new Vector2(RIM_STEP[0], RIM_STEP[1]) } as IUniform<Vector2>,
  uActorLift: { value: ACTOR_LIFT } as IUniform<number>,
};

/** Band values (0..255) of the toon gradient map, dark to light. */
export const GRADIENT_BANDS: readonly number[] = [96, 150, 208, 255];

export const TOON_CACHE_KEY = "char-toon-rigged-v2";

export type RigUniforms = {
  uTail: IUniform<number>;
  uEar: IUniform<number>;
  /** Per limb slot (hip, knee, ankle, abduction) in radians, deltas from the rest pose. All 0 = rest. Walk_Pose writes it. */
  uLimb: IUniform<Vector4[]>;
  /** Shoulder twist (rad) and its weight edges (hipY, shoulderY). */
  uTwist: IUniform<number>;
  uTwistY: IUniform<Vector2>;
  /** 1 when the part list faces +z (Drac, Mummie, Franky). */
  uFwdZ: IUniform<number>;
  /** Per-actor multiplier on the shared `uRimStrength` (task 15.10). 1 = the tier's rim. Written by `setActorTier`. */
  uRimMul: IUniform<number>;
};

export function createRigUniforms(cfg: JointConfig = JOINTS.woody): RigUniforms {
  return {
    uTail: { value: 0 }, uEar: { value: 0 },
    uLimb: { value: Array.from({ length: LIMB_SLOTS }, () => new Vector4()) },
    uTwist: { value: 0 },
    uTwistY: { value: new Vector2(cfg.hipY, cfg.shoulderY) },
    uFwdZ: { value: cfg.fwdZ },
    uRimMul: { value: 1 },
  };
}

/** Adds every rig uniform to a shader's uniform table (the objects are shared, never copied). */
export function shareRigUniforms(target: Record<string, unknown>, u: RigUniforms): void {
  Object.assign(target, u);
}

/** 4 bands, NearestFilter, no mipmaps. Needs no GL context. */
export function createGradientMap(): DataTexture {
  const tex = new DataTexture(Uint8Array.from(GRADIENT_BANDS), GRADIENT_BANDS.length, 1, RedFormat, UnsignedByteType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export { RIGGED_GLSL, TWIST_GLSL };

/**
 * One toon material. `tint` multiplies the vertex colours (white for the active Form).
 * Same uniforms object + same cache key means one compiled program for every variant.
 */
export function createToonMaterial(gradientMap: DataTexture, uniforms: RigUniforms, tint = 0xffffff): MeshToonMaterial {
  const m = new MeshToonMaterial({ gradientMap, vertexColors: true, fog: false, color: tint });
  m.onBeforeCompile = (shader) => {
    shareRigUniforms(shader.uniforms, uniforms);
    Object.assign(shader.uniforms, RIM_UNIFORMS);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${RIM_UNIFORMS_GLSL}\nvoid main() {`)
      .replace("#include <opaque_fragment>", `${RIM_GLSL}\n#include <opaque_fragment>`);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${RIGGED_GLSL}\nvoid main() {`)
      .replace("#include <begin_vertex>", "vec3 transformed = rigged(vec3(position));");
  };
  m.customProgramCacheKey = () => TOON_CACHE_KEY;
  return m;
}
