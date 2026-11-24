// Rim_Light for Actors (visual-pipeline-characters, Requirement 17.5 to 17.8).
// A Fresnel term in the toon fragment shader. It adds no light and no mesh, and has no time input.
// Task 3.7 final numbers: RIM_STRENGTH 0.45 (unchanged), RIM_POWER 2.5, RIM_STEP [0.25, 0.6], with ACTOR_LIFT 1.5
// (toon.ts) and RAMP_FOOT 0.72 (value-gradient.ts). With this lift, Drac and Franky edges are at least 3:1 against
// the rendered asphalt at every view-normal cosine in [0, 0.35] even where the rim is weak (cosine 0.35 gives a
// rim weight of about 0.08); the rim adds margin at the grazing edge. Checked in contrast-actors.test.ts.
// Pure module: no Three.js import.

export const RIM_COLOUR = "#d9c8ff";
/** Higher is a thinner rim. */
export const RIM_POWER = 2.5;
export const RIM_STRENGTH = 0.45;
/** Smoothstep edges of the Fresnel term, keeps the painted (banded) look. */
export const RIM_STEP = [0.25, 0.6] as const;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** cosViewNormal = dot(N, V) in [-1, 1]. Returns the rim weight in [0, RIM_STRENGTH], non-increasing in the cosine. */
export function rimTerm(cosViewNormal: number): number {
  const c = Number.isFinite(cosViewNormal) ? Math.min(1, Math.max(0, cosViewNormal)) : 1;
  const f = Math.pow(1 - c, RIM_POWER);
  return RIM_STRENGTH * smoothstep(RIM_STEP[0], RIM_STEP[1], f);
}

/** Uniform declarations for the fragment shader. */
export const RIM_UNIFORMS_GLSL = /* glsl */ `
uniform vec3 uRimColour;
uniform float uRimPower;
uniform float uRimStrength;
uniform vec2 uRimStep;
uniform float uActorLift;
uniform float uRimMul;
`;

/** Injected before #include <opaque_fragment>. Uses the toon `normal`, `vViewPosition` and `diffuseColor`. */
export const RIM_GLSL = /* glsl */ `
outgoingLight += diffuseColor.rgb * uActorLift;
float fres = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), uRimPower);
outgoingLight += uRimColour * uRimStrength * uRimMul * smoothstep(uRimStep.x, uRimStep.y, fres);
`;
