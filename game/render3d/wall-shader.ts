// City wall shader (visual-city-shape task 8.3, split out of window-texture.ts in visual-gothic-tracking
// task 2.2): GLSL strings only, no Three.js import.
// Lit windows come from an R8 table read with `texelFetch`; `aWin` = (offset, bays, floors) per vertex.
// With USE_WINDOW_TABLE undefined (Low tier, or no table) every window is dark and no texture exists.
// In the bloom-only render the lit colour is scaled by WINDOW_BLOOM_GAIN and everything else is black,
// so only windows reach the Bloom_Set.
//
// Shadow receive (Requirements 2.4, 2.8): with WALL_SHADOW_RECEIVE defined (the real wall material sets it
// and `lights: true`), three's own shadow chunks give `getShadowMask()`. The mask scales only the key-light
// share of the wall shade, `0.75 + 0.25 * key * mask`, so a shadowed wall loses at most 25% of its shade.
// Without USE_SHADOWMAP (shadows off, or the mesh does not receive) the mask is exactly 1. The frame-check
// ID material removes the define and so compiles none of this.
import { BAY_WIDTH as CITY_BAY_WIDTH, FLOOR_HEIGHT as CITY_FLOOR_HEIGHT, WINDOW_BLOOM_GAIN } from "./city/windows";
import {
  FADE_FRAGMENT_DECL, FADE_VERTEX_DECL, FADE_VERTEX_READ, fadeDiscardCode, fadeEdgeBrightCode,
} from "./fade-material";
import { FACADE_FRAGMENT_FUNCTIONS, FACADE_KIND_VERTEX_DECL, FACADE_KIND_VERTEX_READ } from "./wall-facade-glsl";

/** Wall pixels within this distance (m) of the wall top are the faded building's outline. */
export const WALL_EDGE_BAND_M = 0.35;

export const CITY_WALL_VERTEX_SHADER = /* glsl */ `
attribute vec3 aWin;
attribute vec3 color;
attribute float aTopY;
uniform float uRise;
varying float vTopGap;
${FADE_VERTEX_DECL.replace("attribute float aBid;", "")}
${FACADE_KIND_VERTEX_DECL}
varying vec2 vUv;
flat varying vec3 vWin;
varying vec3 vNormal;
varying vec3 vColor;
#include <fog_pars_vertex>
#ifdef WALL_SHADOW_RECEIVE
#include <common>
#include <shadowmap_pars_vertex>
#endif
void main() {
  vUv = uv;
  vWin = aWin;
  vColor = color;
  vNormal = normalize(normalMatrix * normal);
  vec3 p = position;
  p.y *= uRise;
  vTopGap = (aTopY - position.y) * uRise;
  ${FADE_VERTEX_READ}
  ${FACADE_KIND_VERTEX_READ}
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #ifdef WALL_SHADOW_RECEIVE
  vec3 transformedNormal = vNormal;
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
  #include <shadowmap_vertex>
  #endif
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
varying float vTopGap;
${FADE_FRAGMENT_DECL}
${FACADE_FRAGMENT_FUNCTIONS}
#include <fog_pars_fragment>
#ifdef WALL_SHADOW_RECEIVE
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
#endif
void main() {
  float wallEdge = vTopGap < ${WALL_EDGE_BAND_M.toFixed(2)} ? 1.0 : 0.0;
  ${fadeDiscardCode("wallEdge")}
  float bayF = vUv.x / ${CITY_BAY_WIDTH.toFixed(1)};
  float floorF = vUv.y / ${CITY_FLOOR_HEIGHT.toFixed(1)};
  vec2 cell = vec2(fract(bayF), fract(floorF));
  // Arched window (task 5.4): rectangle in the lower 55% of the 0.25..0.75 cell band, half-ellipse in the upper 45%.
  float archSpringY = 0.25 + 0.55 * 0.5;
  vec2 archP = vec2((cell.x - 0.5) / 0.3, (cell.y - archSpringY) / (0.75 - archSpringY));
  bool inRect = cell.x > 0.2 && cell.x < 0.8 && cell.y > 0.25 && cell.y <= archSpringY;
  bool inArch = cell.y > archSpringY && dot(archP, archP) < 1.0;
  bool inWindow = inRect || inArch;
  bool lit = false;
  float winBright = 1.0;
  vec3 winTint = vec3(1.0);
  #ifdef USE_WINDOW_TABLE
  int bay = int(floor(bayF));
  int fl = int(floor(floorF));
  int bays = int(vWin.y + 0.5);
  int floors = int(vWin.z + 0.5);
  if (bays > 0 && bay >= 0 && bay < bays && fl >= 0 && fl < floors) {
    int i = int(vWin.x + 0.5) + fl * bays + bay;
    ivec2 size = textureSize(uLitTable, 0);
    float litV = texelFetch(uLitTable, ivec2(i % size.x, i / size.x), 0).r;
    lit = litV > 0.5;
    // Task 5.5 C2: the table byte (128..255) carries a per-window brightness of 0.7 to 1.0.
    winBright = 0.7 + 0.6 * (litV - 0.5);
    // Task 8.2: warm per-window tint from hash32(seed, window index); the table index is the window index.
    winTint = facadeWindowTint(i);
  }
  #endif
  float key = max(dot(vNormal, normalize(vec3(0.3, 0.6, 0.5))), 0.0);
  #ifdef WALL_SHADOW_RECEIVE
  key *= getShadowMask();
  #endif
  float shade = 0.75 + 0.25 * key;
  // Task 8.2: brick, stucco or ashlar variation (mean 1, so the wall stays in its value band).
  vec3 colour = vColor * uWallLight * shade * facadeMultiplier(vKind, vUv);
  ${fadeEdgeBrightCode("wallEdge", "colour")}
  if (inWindow) colour = lit ? uWindowLit * winBright * winTint : uWindowDark;
  if (uBloomOnly > 0.5) colour = (inWindow && lit) ? uWindowLit * ${WINDOW_BLOOM_GAIN.toFixed(2)} * winBright : vec3(0.0);
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;
