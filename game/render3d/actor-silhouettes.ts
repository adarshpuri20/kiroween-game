/**
 * Merged Actor silhouette mesh (visual-gothic-tracking task 2.4, Requirements 2.4, 6.4, 15.2).
 * One geometry holds the five Actor bodies in a static pose, with a per-vertex actor index `aActor` and five
 * model matrices in a uniform array. In this task it is drawn in the shadow pass only (task 6.3 adds the
 * through-wall colour-pass draw).
 *
 * Spike S2 (three 0.187, read from source, no browser): a `customDepthMaterial` (MeshDepthMaterial patched with
 * `onBeforeCompile`) works as a shadow caster for one merged mesh. WebGLShadowMap.getDepthMaterial returns
 * `object.customDepthMaterial` for a directional light, so the patched shader is used and its uniforms are shared
 * by reference. Our patch replaces `begin_vertex` so `transformed` is the vertex moved by `uModels[aActor]`; the
 * mesh matrix stays identity and `frustumCulled` is off (the bounds describe the model pose, not the world pose).
 * The shadow pass does not draw `material.visible === false` objects, so the shadow-only draw is done with a
 * layer: WebGLShadowMap uses `shadow.camera.layers` when it has a bit besides layer 0, so the mesh sits on
 * SHADOW_ONLY_LAYER, which the main camera never renders. `applyShadowTier` sets the shadow camera mask.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  GreaterDepth,
  Mesh,
  MeshDepthMaterial,
  AddEquation,
  CustomBlending,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  RGBADepthPacking,
  ShaderMaterial,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildForm, triangleCount } from "./characters/build-geometry";
import type { CharForm, CharSet } from "./characters/parts";
import type { ActorKind } from "./characters/pose";
import type { ActorRig } from "./characters/rig";
import type { WolfyForm } from "./actors";
import { MAIN } from "./pipeline/layers";
import { relativeLuminance } from "../render/palette";
import { ACTOR_RENDER_ORDER, discColour } from "./readability";

export const ACTOR_COUNT = 5;
/** Largest triangle count of one Actor body in the merged mesh. */
export const SILHOUETTE_MAX_TRIANGLES = 1200;
/** Layer index of the shadow-only draw. The main camera never renders it. */
export const SHADOW_ONLY_LAYER_INDEX = 5;
export const SHADOW_ONLY = 1 << SHADOW_ONLY_LAYER_INDEX;
/** Mask the shadow camera uses: everything the main pass casts plus the shadow-only silhouettes. */
export const SHADOW_CAMERA_MASK = MAIN | SHADOW_ONLY;

const RADIAL_STEPS = [8, 6, 5, 4, 3] as const;

/** One Actor: its rig, its part list and its signature colour (sRGB hex). */
export type RigSource = { rig: ActorRig; set: CharSet; colour: string };

export type SilhouetteSet = {
  mesh: Mesh;
  /** Five column-major 4x4 model matrices, Woody first. Kept in step with `models`. */
  matrices: Float32Array;
  /** Five linear-free sRGB colours as 0..1 triples. */
  colours: Float32Array;
  models: Matrix4[];
  /** Triangle count of each Actor body in the merged geometry. */
  bodyTriangles: number[];
};

/** Body-only copy of the active Form at the coarsest radial count that fits the triangle limit. */
function bodyGeometry(set: CharSet, frontYaw: number): BufferGeometry {
  let best: BufferGeometry | null = null;
  for (const radial of RADIAL_STEPS) {
    const parts: CharForm = set.active
      .filter((p) => !p.bloom)
      .map((p) => ({ ...p, radial, outline: false, rig: undefined }));
    const form = buildForm(parts, set.heightM.active);
    form.glow?.dispose();
    form.hull?.dispose();
    best?.dispose();
    best = form.body;
    if (best && triangleCount(best) <= SILHOUETTE_MAX_TRIANGLES) break;
  }
  if (!best) throw new Error("actor silhouette has no body parts");
  const out = new BufferGeometry();
  out.setAttribute("position", best.getAttribute("position").clone());
  const index = best.getIndex();
  if (index) out.setIndex(index.clone());
  const normal = best.getAttribute("normal");
  if (normal) out.setAttribute("normal", normal.clone());
  else out.computeVertexNormals(); // the rim term needs normals
  best.dispose();
  if (frontYaw !== 0) out.rotateY(frontYaw);
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function createDepthMaterial(models: Matrix4[]): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uModels = { value: models };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "attribute float aActor;\nuniform mat4 uModels[5];\nvoid main() {")
      .replace("#include <begin_vertex>", "vec3 transformed = (uModels[int(aActor + 0.5)] * vec4(position, 1.0)).xyz;");
  };
  material.customProgramCacheKey = () => "actor-silhouette-depth";
  return material;
}

/**
 * Metres the through-wall draw is moved toward the camera. The merged bodies use a coarse radial count, so they
 * sit slightly inside the real Actor; without this the strict GreaterDepth test would draw the outline over the
 * visible Actor. A wall hides the outline only if it is more than this in front of the Actor (Requirement 6.3).
 */
export const SILHOUETTE_BIAS_M = 0.5;
/** After the pickups (15) and the environment, before the actors (20): only the environment can hide an actor from it. */
export const SILHOUETTE_RENDER_ORDER = ACTOR_RENDER_ORDER - 1;
const ALPHA_BASE = 0.35;
const ALPHA_RIM = 0.6;

const THROUGH_WALL_VERTEX = /* glsl */ `
attribute float aActor;
uniform mat4 uModels[5];
uniform vec3 uColours[5];
uniform float uBias;
varying vec3 vColour;
varying float vRim;
void main() {
  int k = int(aActor + 0.5);
  mat4 mv = viewMatrix * uModels[k];
  vec4 p = mv * vec4(position, 1.0);
  vec3 n = normalize(mat3(mv) * normal);
  vec3 v = normalize(-p.xyz);
  vRim = 1.0 - abs(dot(n, v));
  vColour = uColours[k];
  p.xyz += v * uBias;
  gl_Position = projectionMatrix * p;
}`;

const THROUGH_WALL_FRAGMENT = /* glsl */ `
uniform float uAlphaBase;
uniform float uAlphaRim;
varying vec3 vColour;
varying float vRim;
void main() {
  gl_FragColor = vec4(pow(vColour, vec3(2.2)), uAlphaBase + uAlphaRim * clamp(vRim, 0.0, 1.0));
  #include <colorspace_fragment>
}`;

/** Colour pass material: draws only where the Actor is behind the depth buffer (Requirement 6.1, 6.3). */
function createThroughWallMaterial(models: Matrix4[], colours: Float32Array): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uModels: { value: models },
      uColours: { value: colours },
      uBias: { value: SILHOUETTE_BIAS_M },
      uAlphaBase: { value: ALPHA_BASE },
      uAlphaRim: { value: ALPHA_RIM },
    },
    vertexShader: THROUGH_WALL_VERTEX,
    fragmentShader: THROUGH_WALL_FRAGMENT,
    depthFunc: GreaterDepth,
    depthTest: true,
    depthWrite: false,
    // Task 15.9: NOT `transparent: true`. three draws the transparent list after the whole opaque list whatever the
    // renderOrder, so the actors, their outlines and the face quads (pushed far toward the camera) were already in the
    // depth buffer and the strict GreaterDepth test passed over them: a pale rest-pose ghost over every actor. The mesh
    // stays in the opaque list, drawn before the actors (SILHOUETTE_RENDER_ORDER), with the same blend as a custom blend
    // (three disables a normal blend on a non-transparent material).
    transparent: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
}

/** Minimum WCAG relative luminance of an outline tint (gives 3:1 against the lightest Environment colour, 0.18). */
export const OUTLINE_TINT_MIN_LUMINANCE = 0.64;

function toHex(rgb: readonly number[]): string {
  return "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
}

/**
 * Brightened outline tint of a Signature_Colour: the colour mixed toward white by the smallest step that reaches
 * `OUTLINE_TINT_MIN_LUMINANCE`. Mixing with white keeps the hue. A colour already bright enough is returned as is.
 * Used for the through-wall outline only; bodies, spotlights and discs keep the Signature_Colour.
 */
export function outlineTint(hex: string): string {
  const base = hexToRgb(hex).map((c) => c * 255);
  const at = (t: number): string => toHex(base.map((c) => c + (255 - c) * t));
  if (relativeLuminance(at(0)) >= OUTLINE_TINT_MIN_LUMINANCE) return at(0);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (relativeLuminance(at(mid)) >= OUTLINE_TINT_MIN_LUMINANCE) hi = mid;
    else lo = mid;
  }
  // 8-bit rounding can land just under the target; step up until it is met.
  let t = hi;
  while (relativeLuminance(at(t)) < OUTLINE_TINT_MIN_LUMINANCE && t < 1) t = Math.min(1, t + 0.002);
  return at(t);
}

/**
 * Outline colour: the brightened tint of the Signature_Colour, or of frightened cyan for a frightened monster
 * (Requirements 6.1, 6.2, 6.7).
 */
export function silhouetteColour(actor: ActorKind, form: WolfyForm, own: string): string {
  if (actor === "woody") return outlineTint(discColour("woody", form));
  if (actor === "wolfy") return outlineTint(discColour("wolfy", form));
  return outlineTint(discColour("monster", form, own));
}

/** Writes one Actor's outline colour into the uniform array. Call once per frame per Actor. */
export function setSilhouetteColour(set: SilhouetteSet, k: number, hex: string): void {
  set.colours.set(hexToRgb(hex), k * 3);
}

/** Builds the merged mesh from the five rigs (Woody, then the four monsters). */
export function buildSilhouettes(rigs: readonly RigSource[]): SilhouetteSet {
  if (rigs.length !== ACTOR_COUNT) throw new Error(`expected ${ACTOR_COUNT} actors, got ${rigs.length}`);
  const parts: BufferGeometry[] = [];
  const bodyTriangles: number[] = [];
  rigs.forEach((src, k) => {
    const g = bodyGeometry(src.set, src.rig.forms.active.rotation.y);
    const count = g.getAttribute("position").count;
    g.setAttribute("aActor", new BufferAttribute(new Float32Array(count).fill(k), 1));
    bodyTriangles.push(triangleCount(g));
    parts.push(g);
  });
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("actor silhouettes could not be merged");
  for (const g of parts) g.dispose();
  const models = rigs.map(() => new Matrix4());
  const colours = new Float32Array(ACTOR_COUNT * 3);
  rigs.forEach((src, k) => colours.set(hexToRgb(outlineTint(src.colour)), k * 3));
  const mesh = new Mesh(merged, createThroughWallMaterial(models, colours));
  mesh.name = "actorSilhouettes";
  mesh.renderOrder = SILHOUETTE_RENDER_ORDER;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.customDepthMaterial = createDepthMaterial(models);
  // MAIN only: one colour-pass draw (never BLOOM or AO) and, through SHADOW_CAMERA_MASK, one shadow draw.
  mesh.layers.mask = MAIN;
  return { mesh, matrices: new Float32Array(ACTOR_COUNT * 16), colours, models, bodyTriangles };
}

function visibleChain(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Copies each Actor's world matrix into the uniform array. A hidden Actor collapses to a point. Call once per frame. */
export function updateSilhouettes(set: SilhouetteSet, rigs: readonly ActorRig[]): void {
  for (let k = 0; k < ACTOR_COUNT; k++) {
    const rig = rigs[k];
    const m = set.models[k]!;
    if (!rig || !visibleChain(rig.root)) {
      m.copy(HIDDEN);
    } else {
      rig.inner.updateWorldMatrix(true, false);
      m.copy(rig.inner.matrixWorld);
    }
    m.toArray(set.matrices, k * 16);
  }
}

export function disposeSilhouettes(set: SilhouetteSet): void {
  set.mesh.geometry.dispose();
  (set.mesh.material as ShaderMaterial).dispose();
  (set.mesh.customDepthMaterial as MeshDepthMaterial).dispose();
}
