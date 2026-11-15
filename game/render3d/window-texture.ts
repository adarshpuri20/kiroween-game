// City wall shader (visual-city-shape task 8.3): GLSL strings only, no Three.js import.
// Lit windows come from an R8 table read with `texelFetch`; `aWin` = (offset, bays, floors) per vertex.
// With USE_WINDOW_TABLE undefined (Low tier, or no table) every window is dark and no texture exists.
// In the bloom-only render the lit colour is scaled by WINDOW_BLOOM_GAIN and everything else is black,
// so only windows reach the Bloom_Set.
import { BAY_WIDTH as CITY_BAY_WIDTH, FLOOR_HEIGHT as CITY_FLOOR_HEIGHT, WINDOW_BLOOM_GAIN } from "./city/windows";

/** Warm yellow of a lit window. */
export const WINDOW_LIT_RGB: readonly [number, number, number] = [1, 0.81, 0.36];
/** Metres per bay along the wall. */
export const BAY_WIDTH = CITY_BAY_WIDTH;

export const CITY_WALL_VERTEX_SHADER = /* glsl */ `
attribute vec3 aWin;
attribute vec3 color;
uniform float uRise;
varying vec2 vUv;
flat varying vec3 vWin;
varying vec3 vNormal;
varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vWin = aWin;
  vColor = color;
  vNormal = normalize(normalMatrix * normal);
  vec3 p = position;
  p.y *= uRise;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const CITY_WALL_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uWallLight;
uniform vec3 uWindowLit;
uniform vec3 uWindowDark;
uniform float uBloomOnly;
#ifdef USE_WINDOW_TABLE
uniform sampler2D uLitTable;
#endif
varying vec2 vUv;
flat varying vec3 vWin;
varying vec3 vNormal;
varying vec3 vColor;
#include <fog_pars_fragment>
void main() {
  float bayF = vUv.x / ${CITY_BAY_WIDTH.toFixed(1)};
  float floorF = vUv.y / ${CITY_FLOOR_HEIGHT.toFixed(1)};
  vec2 cell = vec2(fract(bayF), fract(floorF));
  bool inWindow = cell.x > 0.2 && cell.x < 0.8 && cell.y > 0.25 && cell.y < 0.75;
  bool lit = false;
  #ifdef USE_WINDOW_TABLE
  int bay = int(floor(bayF));
  int fl = int(floor(floorF));
  int bays = int(vWin.y + 0.5);
  int floors = int(vWin.z + 0.5);
  if (bays > 0 && bay >= 0 && bay < bays && fl >= 0 && fl < floors) {
    int i = int(vWin.x + 0.5) + fl * bays + bay;
    ivec2 size = textureSize(uLitTable, 0);
    lit = texelFetch(uLitTable, ivec2(i % size.x, i / size.x), 0).r > 0.5;
  }
  #endif
  float shade = 0.75 + 0.25 * max(dot(vNormal, normalize(vec3(0.3, 0.6, 0.5))), 0.0);
  vec3 colour = vColor * uWallLight * shade;
  if (inWindow) colour = lit ? uWindowLit : uWindowDark;
  if (uBloomOnly > 0.5) colour = (inWindow && lit) ? uWindowLit * ${WINDOW_BLOOM_GAIN.toFixed(2)} : vec3(0.0);
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;
