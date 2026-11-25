// Refined stars (characters-feel-world task 5.5, Requirement 13): 400 instanced billboard quads in one draw call,
// replacing the old `Points` draw. Positions, sizes and phases come from hash32 only (no Math.random).
//
// Size: a star's quad is `STAR_PX_BASE + STAR_PX_PER_SCALE * scale` CSS pixels wide, whatever its distance, so the
// smallest star (scale 0.5) is 2 px and the largest (scale 3.0) is 7 px: never a single-pixel dot (13.4).
// A world-space quad of 0.5 m at 600 m would be well under one pixel at every viewport, hence the screen-space size.
// Twinkle: alpha = sin(uTime + phase)^2 * 0.6 + 0.4. `uTime` is written by `setStarTime`; the caller passes 0 under
// Reduce_Motion, so the stars hold one fixed brightness (13.3).
// Phase: three.js `instanceColor` is RGB only, so the phase offset lives in its own instanced attribute `aPhase`.
import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial,
  Vector2,
} from "three";
import { hash32 } from "../../hash32";

export const STAR_COUNT = 400;
/** Dome radius in metres: outside the 450 m sky dome (which writes no depth), behind the map, castle and moon. */
export const STAR_FIELD_RADIUS = 600;
/** Every 20th star (5%) is large and bright. */
export const BIG_STAR_EVERY = 20;
export const STAR_SCALE_MIN = 0.5;
export const STAR_SCALE_MAX = 3.0;
/** Screen size of a quad in CSS pixels: base + perScale * scale, so scale 0.5..3.0 gives 2..7 px. */
export const STAR_PX_BASE = 1;
export const STAR_PX_PER_SCALE = 2;
/** Radians of twinkle clock per second of simulation time: sin^2 then repeats about every 2 s (soft). */
export const STAR_TWINKLE_RATE = 1.5;
/** Lowest elevation (sine) so no star sits on or below the horizon. */
const MIN_ELEVATION_SINE = 0.05;
const SMALL_BRIGHTNESS = 0.7;
const BIG_BRIGHTNESS = 1;

const unit = (seed: number, i: number, k: number): number => hash32((seed ^ 0x5354_4152) | 0, i * 8 + k) / 4294967296;

/** Quad width in CSS pixels for a star scale. */
export const starPixelSize = (scale: number): number => STAR_PX_BASE + STAR_PX_PER_SCALE * scale;

const VERTEX = /* glsl */ `
uniform vec2 uViewportCss;
attribute float aPhase;
varying vec2 vUv;
varying float vPhase;
varying float vBright;
void main() {
  vec4 clip = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float scale = length(instanceMatrix[0].xyz);
  float px = ${STAR_PX_BASE.toFixed(1)} + ${STAR_PX_PER_SCALE.toFixed(1)} * scale;
  clip.xy += position.xy * (2.0 * px / uViewportCss) * clip.w;
  vUv = position.xy * 2.0;
  vPhase = aPhase;
  vBright = instanceColor.r;
  gl_Position = clip;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uTime;
varying vec2 vUv;
varying float vPhase;
varying float vBright;
void main() {
  float s = sin(uTime + vPhase);
  float twinkle = s * s * 0.6 + 0.4;
  float soft = 1.0 - smoothstep(0.35, 1.0, length(vUv));
  if (soft <= 0.0) discard;
  gl_FragColor = vec4(uColour * vBright, twinkle * soft);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Star material. `viewportCss` is shared with the actors so the size follows the canvas. Not fogged, writes no depth. */
export function createStarMaterial(viewportCss: Vector2 = new Vector2(1280, 720)): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uViewportCss: { value: viewportCss },
      uColour: { value: new Color("#f5eefc") },
      uTime: { value: 0 },
    },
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

/** Scale of star `i`: the large ones in [2.5, 3.0], the rest in [0.5, 2.2]. */
export function starScale(seed: number, i: number): number {
  const u = unit(seed, i, 3);
  return i % BIG_STAR_EVERY === 0 ? 2.5 + 0.5 * u : STAR_SCALE_MIN + 1.7 * u;
}

/** The star field: one `InstancedMesh` of 400 unit quads, positioned on the upper hemisphere of `STAR_FIELD_RADIUS`. */
export function buildStarField(seed: number, material: ShaderMaterial = createStarMaterial()): InstancedMesh {
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, STAR_COUNT);
  mesh.name = "stars";
  mesh.frustumCulled = false; // instances span the whole dome
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const phase = new Float32Array(STAR_COUNT);
  const m = new Matrix4();
  const c = new Color();
  for (let i = 0; i < STAR_COUNT; i++) {
    const sinEl = MIN_ELEVATION_SINE + (1 - MIN_ELEVATION_SINE) * unit(seed, i, 0);
    const cosEl = Math.sqrt(1 - sinEl * sinEl);
    const theta = unit(seed, i, 1) * 2 * Math.PI;
    const s = starScale(seed, i);
    m.makeScale(s, s, s);
    m.setPosition(
      STAR_FIELD_RADIUS * cosEl * Math.cos(theta), STAR_FIELD_RADIUS * sinEl, STAR_FIELD_RADIUS * cosEl * Math.sin(theta),
    );
    mesh.setMatrixAt(i, m);
    const b = i % BIG_STAR_EVERY === 0 ? BIG_BRIGHTNESS : SMALL_BRIGHTNESS;
    mesh.setColorAt(i, c.setRGB(b, b, b));
    phase[i] = unit(seed, i, 2) * 2 * Math.PI;
  }
  mesh.geometry.setAttribute("aPhase", new InstancedBufferAttribute(phase, 1));
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
