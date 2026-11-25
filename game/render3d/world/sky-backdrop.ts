// Painted sky backdrop (characters-feel-world task 17.4, V.3). One full-screen triangle with one ShaderMaterial in the
// slot the old sky dome used. It is drawn FIRST (lowest render order, opaque list) with no depth test and no depth write,
// so everything else paints over it: the map, surroundings, castle, characters, stars (transparent list, after the
// opaque one) and the moon billboard. The colour function is the GLSL twin of `skyColourAt` in sky-colour.ts; both read
// the same constants. Not fogged, nothing animates (Reduce_Motion needs no switch), no Math.random.
// The aspect comes from the camera's projection matrix (p11 / p00), so no uniform needs updating on resize.
import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from "three";
import { MAIN } from "../pipeline/layers";
import {
  BAND_ANGLE_DEG, BAND_CENTRE_OFFSET, BAND_SIGMA, GLOW_WIDTH, HAZE_GAIN, HAZE_MAGENTA_LIN, HAZE_TEAL_LIN,
  HAZE_VIOLET_LIN, MAGENTA_LIN, SKY_SEED, VIOLET_LIN, ZENITH_LIN,
} from "./sky-colour";

/** Lower than every other render order in the scene, so the backdrop is the first opaque draw. */
export const BACKDROP_RENDER_ORDER = -1000;

const f = (x: number): string => x.toFixed(6);
const v3 = (c: readonly number[]): string => `vec3(${f(c[0]!)}, ${f(c[1]!)}, ${f(c[2]!)})`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vAspect;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vAspect;
const vec2 SEED = vec2(${f(SKY_SEED.x)}, ${f(SKY_SEED.y)});
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), q.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), q.x), q.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p + SEED);
    p = p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return v / 0.9375;
}
float bandWeight(vec2 p) {
  float s = p.x * -${f(Math.sin((BAND_ANGLE_DEG * Math.PI) / 180))} + (p.y - ${f(BAND_CENTRE_OFFSET)}) * ${f(Math.cos((BAND_ANGLE_DEG * Math.PI) / 180))};
  s += (fbm(p * 2.4 + 11.3) - 0.5) * 0.22;
  float core = exp(-(s * s) / ${f(2 * BAND_SIGMA * BAND_SIGMA)});
  return core * (0.35 + 1.1 * smoothstep(0.25, 0.8, fbm(p * 4.0 + 3.7)));
}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * vAspect, vUv.y - 0.5);
  float g = 1.0 - smoothstep(0.0, 1.05, length(vec2((vUv.x - 0.5) * vAspect * ${f(GLOW_WIDTH)}, vUv.y)));
  g = clamp(g + (fbm(p * 2.0 + 5.1) - 0.5) * 0.18, 0.0, 1.0);
  vec3 base = mix(${v3(ZENITH_LIN)}, ${v3(VIOLET_LIN)}, smoothstep(0.0, 0.65, g));
  base = mix(base, ${v3(MAGENTA_LIN)}, smoothstep(0.55, 1.0, g) * 0.9);
  vec3 haze = mix(${v3(HAZE_VIOLET_LIN)}, ${v3(HAZE_MAGENTA_LIN)}, smoothstep(0.3, 0.7, fbm(p * 1.6 + 23.1)));
  haze = mix(haze, ${v3(HAZE_TEAL_LIN)}, smoothstep(0.52, 0.72, fbm(p * 2.2 + 51.9)) * 0.85);
  gl_FragColor = vec4(base + haze * bandWeight(p) * ${f(HAZE_GAIN)}, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The backdrop material: opaque, no depth test, no depth write, no fog. */
export function createSkyBackdropMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, fog: false,
  });
}

/** One triangle that covers the whole screen (clip-space corners (-1,-1), (3,-1), (-1,3)). */
export function buildSkyBackdrop(material: ShaderMaterial): Mesh {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new Mesh(g, material);
  mesh.name = "skyBackdrop";
  mesh.frustumCulled = false; // clip-space vertices; the bounding sphere means nothing
  mesh.renderOrder = BACKDROP_RENDER_ORDER;
  mesh.layers.mask = MAIN; // not in AO, bloom or occluder passes
  return mesh;
}
