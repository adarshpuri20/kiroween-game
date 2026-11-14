// Window pattern for the merged wall mesh: GLSL strings plus the TS mirror of the bit lookup.
// No Three.js import. The lit bit is baked per wall quad (see buildings.ts), so the shader and the
// TS code read the same data and cannot disagree. Bit index = floor * BAYS + bay (at most 20 bits,
// exact in a float32). Requires WebGL2 (integer shifts), which the Three.js version in use needs anyway.
import { BAYS, FLOOR_HEIGHT } from "./buildings";

/** Warm yellow of a lit window. */
export const WINDOW_LIT_RGB: readonly [number, number, number] = [1, 0.81, 0.36];
/** Metres per bay along the wall. */
export const BAY_WIDTH = 2;

/** TS mirror of the shader lookup: is the window at metres (u, v) on a quad with this mask lit? */
export function windowLitAt(mask: number, u: number, v: number): boolean {
  const bay = Math.min(BAYS - 1, Math.max(0, Math.floor(u / BAY_WIDTH)));
  const floor = Math.max(0, Math.floor(v / FLOOR_HEIGHT));
  return Math.floor(mask / 2 ** (floor * BAYS + bay)) % 2 === 1;
}

export const WALL_VERTEX_SHADER = /* glsl */ `
attribute float aLit;
uniform float uRise;
varying vec2 vUv;
varying float vLit;
varying vec3 vNormal;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vLit = aLit;
  vNormal = normalize(normalMatrix * normal);
  vec3 p = position;
  p.y *= uRise;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const WALL_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uWall;
uniform vec3 uWindowLit;
uniform vec3 uWindowDark;
varying vec2 vUv;
varying float vLit;
varying vec3 vNormal;
#include <fog_pars_fragment>
void main() {
  float bayF = vUv.x / ${BAY_WIDTH.toFixed(1)};
  float floorF = vUv.y / ${FLOOR_HEIGHT.toFixed(1)};
  vec2 cell = vec2(fract(bayF), fract(floorF));
  bool inWindow = cell.x > 0.2 && cell.x < 0.8 && cell.y > 0.25 && cell.y < 0.75;
  int bay = int(clamp(floor(bayF), 0.0, ${(BAYS - 1).toFixed(1)}));
  int fl = int(max(floor(floorF), 0.0));
  int bits = int(vLit + 0.5);
  bool lit = ((bits >> (fl * ${BAYS} + bay)) & 1) == 1;
  float shade = 0.75 + 0.25 * max(dot(vNormal, normalize(vec3(0.3, 0.6, 0.5))), 0.0);
  vec3 colour = uWall * shade;
  if (inWindow) colour = lit ? uWindowLit : uWindowDark;
  gl_FragColor = vec4(colour, 1.0);
  #include <fog_fragment>
}
`;
