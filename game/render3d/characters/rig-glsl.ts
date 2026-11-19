// GLSL of the actor rig (task 15.2, design G.7). Built from the numbers in joints.ts, so the shader and the CPU mirror
// (tests/support/rigged-cpu.ts) cannot drift apart. The body and the outline use RIGGED_GLSL, the glow uses TWIST_GLSL.
import { ABDUCTION_MAX_RAD, LIMB_KIND_BASE, LIMB_SEGMENTS, LIMB_SLOTS, TWIST_LIMB_SLOT } from "./joints";

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** Shoulder twist: every vertex it is applied to turns about the vertical axis by uTwist x smoothstep(hipY, shoulderY, y). */
export const TWIST_GLSL = /* glsl */ `
uniform float uTwist;
uniform vec2 uTwistY;
vec3 twisted(vec3 p) {
  if (uTwist == 0.0) return p;
  float a = uTwist * smoothstep(uTwistY.x, uTwistY.y, p.y);
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
`;

/**
 * Shared GLSL chunk for the body and the outline.
 * aRig = (kind, pivot forward, pivot up, hip lateral); aLimb = (knee forward, knee up, ankle forward, ankle up).
 * kind 0 none, 2 tail (about y), 3 ear (about z), any other non-limb kind (the legacy +-1 leg signs) none,
 * LIMB_KIND_BASE + slot x 3 + segment: a limb with hip, knee, ankle and abduction (uLimb[slot]).
 * Leg vertices are not twisted; every other vertex is, after its own rig. The non-contact limbs of the +z-authored
 * actors (slots from TWIST_LIMB_SLOT: Drac's coat panels, Mummie's wraps) hang from the torso, so they take the twist
 * too (task 15.5). Woody's slots 2 and 3 are back legs, and he faces +x (uFwdZ 0), so they stay untwisted.
 */
export const RIGGED_GLSL = /* glsl */ `
attribute vec4 aRig;
attribute vec4 aLimb;
uniform float uTail;
uniform float uEar;
uniform vec4 uLimb[${LIMB_SLOTS}];
uniform float uFwdZ;
${TWIST_GLSL}
vec2 rot2(vec2 p, vec2 c, float a) {
  float cs = cos(a);
  float sn = sin(a);
  vec2 d = p - c;
  return c + vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
}
vec3 riggedLimb(vec3 p, float k) {
  float f = k - ${f(LIMB_KIND_BASE)};
  float slotF = floor(f / ${f(LIMB_SEGMENTS)} + 0.001);
  float seg = f - slotF * ${f(LIMB_SEGMENTS)};
  int slot = int(slotF + 0.5);
  vec4 a = uLimb[slot];
  bool fz = uFwdZ > 0.5;
  vec2 q = fz ? p.zy : p.xy;
  float lat = fz ? p.x : p.z;
  if (seg > 1.5) q = rot2(q, aLimb.zw, a.z);
  if (seg > 0.5) q = rot2(q, aLimb.xy, a.y);
  q = rot2(q, aRig.yz, a.x);
  float b = clamp(a.w, -${f(ABDUCTION_MAX_RAD)}, ${f(ABDUCTION_MAX_RAD)});
  vec2 lu = rot2(vec2(lat, q.y), vec2(aRig.w, aRig.z), b);
  return fz ? vec3(lu.x, lu.y, q.x) : vec3(q.x, lu.y, lu.x);
}
vec3 rigged(vec3 p) {
  float k = aRig.x;
  if (k >= ${f(LIMB_KIND_BASE + TWIST_LIMB_SLOT * LIMB_SEGMENTS)} && uFwdZ > 0.5) return twisted(riggedLimb(p, k));
  if (k >= ${f(LIMB_KIND_BASE)}) return riggedLimb(p, k);
  if (k != 2.0 && k != 3.0) return twisted(p);
  if (k == 2.0) {
    float c = cos(uTail);
    float s = sin(uTail);
    vec2 d = vec2(p.x - aRig.y, p.z - aRig.z);
    p.x = aRig.y + c * d.x + s * d.y;
    p.z = aRig.z - s * d.x + c * d.y;
    return twisted(p);
  }
  float a = uEar;
  float c = cos(a);
  float s = sin(a);
  vec2 d = p.xy - aRig.yz;
  p.xy = aRig.yz + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  return twisted(p);
}
`;
