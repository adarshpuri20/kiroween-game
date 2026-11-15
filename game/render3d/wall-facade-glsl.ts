// GLSL for procedural facade detail (visual-gothic-tracking task 8.2). A line-for-line port of the pure code in
// city/facade-detail.ts, using the same constants, so the TS mirror and the shader agree. No Three.js import.
// Kind per building comes from hash32(seed ^ 0x6facade, aBid); window tint from hash32(seed, windowIndex).
import {
  BRICK_H, BRICK_MORTAR, BRICK_PERCENT, BRICK_TONE, BRICK_W, FADE_END_PX, FADE_START_PX, MORTAR_VALUE, PATTERN_MAX,
  PATTERN_MIN, STONE_H, STONE_MORTAR, STONE_TONE, STONE_W, STUCCO_AMPLITUDE, STUCCO_PERCENT, TINT_B, TINT_RG,
} from "./city/facade-detail";

const f = (n: number): string => n.toFixed(4);

/** hash32 port (same mixing as prng.ts). */
export const FACADE_HASH_GLSL = /* glsl */ `
uint hash32(uint a, uint b) {
  uint h = (a * 0x9e3779b1u) ^ (b * 0x85ebca6bu);
  h ^= h >> 16;
  h *= 0x7feb352du;
  h ^= h >> 15;
  h *= 0x846ca68bu;
  h ^= h >> 16;
  return h;
}
`;

/** Vertex side: the facade kind (0 brick, 1 stucco, 2 stone) of the building, flat. */
export const FACADE_KIND_VERTEX_DECL = /* glsl */ `
attribute float aBid;
uniform int uFacadeSeed;
flat varying int vKind;
${FACADE_HASH_GLSL}
`;

export const FACADE_KIND_VERTEX_READ = /* glsl */ `
{
  uint kr = hash32(uint(uFacadeSeed ^ 0x6facade), uint(int(aBid + 0.5))) % 100u;
  vKind = kr < ${BRICK_PERCENT}u ? 0 : (kr < ${BRICK_PERCENT + STUCCO_PERCENT}u ? 1 : 2);
}
`;

/** Fragment side: facadeMultiplier(kind, u, v) in [PATTERN_MIN, PATTERN_MAX] and windowTint(index). */
export const FACADE_FRAGMENT_FUNCTIONS = /* glsl */ `
uniform int uFacadeSeed;
uniform vec3 uFacadeScale;
flat varying int vKind;
${FACADE_HASH_GLSL}
float facadeBond(float u, float v, float w, float h, float mortar, float tone) {
  float rowF = floor(v / h);
  int row = int(rowF);
  float shifted = u + ((row & 1) == 1 ? w * 0.5 : 0.0);
  float colF = floor(shifted / w);
  int col = int(colF);
  float fu = shifted / w - colF;
  float fv = v / h - rowF;
  float edge = mortar * 0.5;
  if (fu < edge || fu > 1.0 - edge || fv < edge || fv > 1.0 - edge) return ${f(MORTAR_VALUE)};
  float cell = float(hash32(uint((row & 1) + 1), uint((col & 1) + 7))) / 4294967296.0;
  return 1.0 + tone * (2.0 * cell - 1.0);
}
float facadeNoise(vec2 p, int cells, uint salt) {
  vec2 q = (p - 4.0 * floor(p / 4.0)) / 4.0 * float(cells);
  ivec2 i0 = ivec2(floor(q));
  vec2 fr = q - vec2(i0);
  vec2 s = fr * fr * (3.0 - 2.0 * fr);
  uint c = uint(cells);
  float a = float(hash32(salt + uint(i0.x) % c, uint(i0.y) % c)) / 4294967296.0;
  float b = float(hash32(salt + uint(i0.x + 1) % c, uint(i0.y) % c)) / 4294967296.0;
  float cc = float(hash32(salt + uint(i0.x) % c, uint(i0.y + 1) % c)) / 4294967296.0;
  float d = float(hash32(salt + uint(i0.x + 1) % c, uint(i0.y + 1) % c)) / 4294967296.0;
  return mix(mix(a, b, s.x), mix(cc, d, s.x), s.y);
}
// Pattern fades to 1 (flat) only when a course is thinner than 2 px (flat at 1 px): no moire far away, full detail at play zoom.
float facadeMultiplier(int kind, vec2 uv) {
  float raw;
  float course;
  if (kind == 0) { raw = facadeBond(uv.x, uv.y, ${f(BRICK_W)}, ${f(BRICK_H)}, ${f(BRICK_MORTAR)}, ${f(BRICK_TONE)}); course = ${f(BRICK_H)}; }
  else if (kind == 2) { raw = facadeBond(uv.x, uv.y, ${f(STONE_W)}, ${f(STONE_H)}, ${f(STONE_MORTAR)}, ${f(STONE_TONE)}); course = ${f(STONE_H)}; }
  else {
    float n = 0.65 * facadeNoise(uv, 4, 11u) + 0.35 * facadeNoise(uv, 8, 29u);
    raw = 1.0 + ${f(STUCCO_AMPLITUDE)} * (2.0 * n - 1.0);
    course = 1.0;
  }
  float m = clamp(raw * uFacadeScale[kind], ${f(PATTERN_MIN)}, ${f(PATTERN_MAX)});
  float detail = 1.0 - smoothstep(course / ${f(FADE_START_PX)}, course / ${f(FADE_END_PX)}, max(fwidth(uv.x), fwidth(uv.y)));
  return mix(1.0, m, detail);
}
vec3 facadeWindowTint(int windowIndex) {
  uint h = hash32(uint(uFacadeSeed), uint(windowIndex));
  float r = 1.0 + ${f(TINT_RG)} * (2.0 * float(h & 1023u) / 1023.0 - 1.0);
  float g = min(1.0 + ${f(TINT_RG)} * (2.0 * float((h >> 10) & 1023u) / 1023.0 - 1.0), r);
  float b = min(1.0 + ${f(TINT_B)} * (2.0 * float((h >> 20) & 1023u) / 1023.0 - 1.0), g);
  return vec3(r, g, b);
}
`;
