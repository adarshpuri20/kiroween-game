// Screen-space stars (characters-feel-world task 17.5, V.4; Requirement 13): STAR_COUNT instanced quads in one draw
// call, in the slot of the 5.5 world-space stars. Orchestrator decision 2026-11-24 under Forest's standing approval
// (Forest's visual fix pass): the 600 m hemisphere never reached the gameplay camera, so the stars now live in screen
// space over the painted sky backdrop.
//
// Instance data: the instance matrix translation holds (u, v) in 0..1 (v up), `aSize` the core diameter in CSS px,
// `aPhase` the twinkle phase, `aGlow` 1 for the bright stars, `instanceColor` the tint times brightness. The vertex
// shader writes clip-space directly at depth 0.99999 (the backdrop's depth), so the depth test hides a star behind any
// scene geometry; the painted moon billboard (renderOrder 1) draws after the stars and covers them.
// Twinkle: alpha = sin(uTime + phase)^2 * 0.5 + 0.5. `uTime` is written by `setStarTime`; the caller passes 0 under
// Reduce_Motion, so the stars hold one fixed brightness (13.3).
// The layout (star-layout.ts) depends on the canvas, so `placeStars` rewrites the instance data after each camera fit.
import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, Vector2,
} from "three";
import type { CanvasSize, Rect } from "../../render/layout";
import type { PixelPoint } from "../camera";
import { layoutStars, STAR_COUNT, type StarLayout } from "./star-layout";

export { STAR_COUNT };
/** Radians of twinkle clock per second of simulation time: sin^2 then repeats about every 2 s (soft). */
export const STAR_TWINKLE_RATE = 1.5;
/** Quad extent over the core for the bright stars (room for the cross arms and halo). */
export const GLOW_EXTENT = 6;
/** Clip-space depth, the same as the backdrop's. */
export const STAR_DEPTH = 0.99999;
/** Canvas the stars are laid out for before the first camera fit. */
const DEFAULT_CANVAS: CanvasSize = { width: 1280, height: 720 };

const VERTEX = /* glsl */ `
uniform vec2 uViewportCss;
attribute float aSize;
attribute float aPhase;
attribute float aGlow;
varying vec2 vUv;
varying float vPhase;
varying float vGlow;
varying float vExtent;
varying vec3 vColour;
void main() {
  vec2 centre = instanceMatrix[3].xy * 2.0 - 1.0;
  float extent = aGlow > 0.5 ? ${GLOW_EXTENT.toFixed(1)} : 1.0;
  vec2 corner = position.xy * (2.0 * aSize * extent / uViewportCss);
  vUv = position.xy * 2.0;
  vPhase = aPhase;
  vGlow = aGlow;
  vExtent = extent;
  vColour = instanceColor;
  gl_Position = vec4(centre + corner, ${STAR_DEPTH.toFixed(5)}, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vPhase;
varying float vGlow;
varying float vExtent;
varying vec3 vColour;
void main() {
  float s = sin(uTime + vPhase);
  float twinkle = s * s * 0.5 + 0.5;
  vec2 q = vUv * vExtent;
  float k = length(q);
  float a = 1.0 - smoothstep(0.35, 1.0, k);
  if (vGlow > 0.5) {
    float arm = exp(-min(abs(q.x), abs(q.y)) * 6.0) * exp(-max(abs(q.x), abs(q.y)) * 0.55);
    a = clamp(a + 0.8 * arm + 0.3 * exp(-k * k * 0.12), 0.0, 1.0);
  }
  a *= twinkle;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColour, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Star material. `viewportCss` is shared with the actors so the size follows the canvas. Not fogged, writes no depth. */
export function createStarMaterial(viewportCss: Vector2 = new Vector2(1280, 720)): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uViewportCss: { value: viewportCss }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
}

/** Writes this frame's twinkle clock. Pass 0 under Reduce_Motion. */
export function setStarTime(material: ShaderMaterial, time: number): void {
  material.uniforms.uTime!.value = time;
}

function write(mesh: InstancedMesh, l: StarLayout): void {
  const m = new Matrix4();
  const c = new Color();
  for (let i = 0; i < l.count; i++) {
    m.makeTranslation(l.pos[i * 2]!, l.pos[i * 2 + 1]!, 0);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setRGB(l.rgb[i * 3]!, l.rgb[i * 3 + 1]!, l.rgb[i * 3 + 2]!));
  }
  const g = mesh.geometry;
  (g.getAttribute("aSize") as InstancedBufferAttribute).array.set(l.px);
  (g.getAttribute("aPhase") as InstancedBufferAttribute).array.set(l.phase);
  (g.getAttribute("aGlow") as InstancedBufferAttribute).array.set(l.glow);
  for (const n of ["aSize", "aPhase", "aGlow"]) g.getAttribute(n).needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor!.needsUpdate = true;
}

/** Re-lays the stars out for this canvas, keeping clear of the HUD `rects` and the projected `hulls`. */
export function placeStars(
  mesh: InstancedMesh, canvas: CanvasSize, rects: readonly Rect[] = [], hulls: readonly (readonly PixelPoint[])[] = [],
): void {
  write(mesh, layoutStars(mesh.userData.seed as number, canvas, rects, hulls));
}

/** The star field: one `InstancedMesh` of STAR_COUNT unit quads, laid out for a 1280x720 canvas until the first fit. */
export function buildStarField(seed: number, material: ShaderMaterial = createStarMaterial()): InstancedMesh {
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, STAR_COUNT);
  mesh.name = "stars";
  mesh.userData.seed = seed;
  mesh.frustumCulled = false; // the vertices are clip-space; the bounding sphere means nothing
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  for (const n of ["aSize", "aPhase", "aGlow"]) {
    mesh.geometry.setAttribute(n, new InstancedBufferAttribute(new Float32Array(STAR_COUNT), 1));
  }
  mesh.setColorAt(0, new Color());
  write(mesh, layoutStars(seed, DEFAULT_CANVAS));
  return mesh;
}
