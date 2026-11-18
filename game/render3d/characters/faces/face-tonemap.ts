// Face colour pre-compensation for the ACES output (task 10.1, "washed-out" fix, Requirements 32.5).
//
// Cause of the washed-out faces: the scene is drawn in linear light into a half-float target and the output pass
// (GradeOutputPass, or the in-material include at Low) applies ACES filmic tone mapping, which first multiplies by
// 1 / 0.6 and then compresses the highlights and desaturates. Lit surfaces are dim (albedo / PI x light), so ACES maps
// them into a good range. The unlit face texel is a display colour, about PI times brighter than a lit surface of the
// same albedo, so ACES pushed it toward white and grey. The fix is to write the inverse of the tone curve, so the
// output pass returns the painted colour. This module is the single source of the matrices, the fit and the inverse;
// the GLSL below is built from the same numbers as the CPU mirror `inverseAces`, which the tests check against the
// forward curve in pipeline/shading-model.ts.
type V3 = readonly [number, number, number];
type M3 = readonly [V3, V3, V3];

const IN: M3 = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const OUT: M3 = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];

function invert(m: M3): M3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ];
}

const IN_INV = invert(IN);
const OUT_INV = invert(OUT);
/** Highest display value the inverse is asked for; above it the radiance grows without bound. */
export const FACE_DISPLAY_MAX = 0.97;
const PRE_EXPOSURE = 0.6;

const mul = (m: M3, v: V3): [number, number, number] => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

/** Inverse of the scalar RRT and ODT fit: the v whose fit(v) is y. */
function inverseFit(y: number): number {
  const a = 0.983729 * y - 1;
  const b = 0.432951 * y - 0.0245786;
  const c = 0.238081 * y + 0.000090537;
  const disc = Math.max(0, b * b - 4 * a * c);
  return Math.max(0, (-b - Math.sqrt(disc)) / (2 * a));
}

/** Linear scene radiance that ACES (exposure 1) maps back to the display colour `t` (linear, 0 to 1). */
export function inverseAces(t: V3): [number, number, number] {
  const f = mul(OUT_INV, [t[0], t[1], t[2]]).map((x) => Math.min(FACE_DISPLAY_MAX, Math.max(0, x)));
  const v = mul(IN_INV, [inverseFit(f[0]!), inverseFit(f[1]!), inverseFit(f[2]!)]);
  return [Math.max(0, v[0] * PRE_EXPOSURE), Math.max(0, v[1] * PRE_EXPOSURE), Math.max(0, v[2] * PRE_EXPOSURE)];
}

const g = (n: number): string => n.toFixed(8);
const row = (v: V3): string => `vec3(${g(v[0])}, ${g(v[1])}, ${g(v[2])})`;

/** GLSL function `vec3 faceInverseAces(vec3 t)`, the same maths as `inverseAces`. */
export const FACE_INVERSE_ACES_GLSL = /* glsl */ `
float faceInverseFit(float y) {
  float a = 0.983729 * y - 1.0;
  float b = 0.432951 * y - 0.0245786;
  float c = 0.238081 * y + 0.000090537;
  return max(0.0, (-b - sqrt(max(0.0, b * b - 4.0 * a * c))) / (2.0 * a));
}
vec3 faceInverseAces(vec3 t) {
  vec3 f = clamp(vec3(dot(${row(OUT_INV[0])}, t), dot(${row(OUT_INV[1])}, t), dot(${row(OUT_INV[2])}, t)), 0.0, ${g(FACE_DISPLAY_MAX)});
  vec3 v = vec3(faceInverseFit(f.x), faceInverseFit(f.y), faceInverseFit(f.z));
  return max(vec3(dot(${row(IN_INV[0])}, v), dot(${row(IN_INV[1])}, v), dot(${row(IN_INV[2])}, v)) * ${g(PRE_EXPOSURE)}, 0.0);
}
`;
