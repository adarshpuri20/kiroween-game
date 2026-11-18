// Face quad material and geometry (task 9.3, Requirements 32.4, 32.5). One billboard quad geometry and one
// ShaderMaterial shared by the five instances of the `actorFaces` InstancedMesh, so the faces cost one draw call.
// Unlit: the painted face is drawn as it is (times a per-cell gain), tone mapped and colour converted like the
// outline material, so it follows the grade pass of the frame (death beat grey) with no path of its own.
import { BufferAttribute, BufferGeometry, ShaderMaterial, type Texture } from "three";
import { FACE_INVERSE_ACES_GLSL } from "./face-tonemap";

/** Multiplier on the lime eye texels (linear), the same value as MONSTER_EYE_GAIN of the old 3D eyes. */
export const FACE_EYE_GAIN = 1.35;
/**
 * Depth-only bias, in quad-sizes, toward the camera (task 10.1). The quad keeps its screen position and size; only its
 * depth moves, so it wins the depth test against the 3D head sphere (radius is at most 0.5 quad-sizes by the size rule)
 * and against the body behind it. Buildings still hide it: they stand at least half a street (14 m) from an actor,
 * which is the largest bias (0.5 x the 28 m quad cap).
 */
export const FACE_DEPTH_BIAS = 0.5;
/** Texels below this alpha are discarded. */
export const FACE_ALPHA_CUT = 0.5;

export const FACE_VERTEX = /* glsl */ `
attribute vec4 aCell;
attribute float aGain;
attribute float aRoll;
attribute vec3 aTint;
attribute vec3 aEdge;
uniform float uPush;
varying vec2 vUv;
varying float vGain;
varying vec3 vTint;
varying vec3 vEdge;
void main() {
  vec3 centre = instanceMatrix[3].xyz;
  float size = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(aRoll);
  float s = sin(aRoll);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
  vec3 world = centre + (right * q.x + up * q.y) * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  gl_Position.z += projectionMatrix[2][2] * size * uPush; // depth only: same screen position, nearer depth
  vUv = aCell.xy + uv * aCell.zw;
  vGain = aGain;
  vTint = aTint;
  vEdge = aEdge;
}
`;

/** Edge glow sample offset in atlas texels (task 9.6). */
export const FACE_EDGE_OFFSET_TEXELS = 1.5;
/** Atlas side in texels (face-layout: 512). */
export const ATLAS_TEXELS = 512;

/** Largest display value a face texel is written as (after gain), below the ACES inverse's limit. */
export const FACE_PEAK = 0.97;

export const FACE_FRAGMENT = /* glsl */ `
${FACE_INVERSE_ACES_GLSL}
uniform sampler2D uAtlas;
uniform float uEyeGain;
uniform float uEdge;
varying vec2 vUv;
varying float vGain;
varying vec3 vTint;
varying vec3 vEdge;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < ${FACE_ALPHA_CUT.toFixed(2)}) {
    if (uEdge <= 0.0) discard;
    float d = ${(FACE_EDGE_OFFSET_TEXELS / ATLAS_TEXELS).toFixed(6)};
    float n = max(max(texture2D(uAtlas, vUv + vec2(d, 0.0)).a, texture2D(uAtlas, vUv - vec2(d, 0.0)).a),
                  max(texture2D(uAtlas, vUv + vec2(0.0, d)).a, texture2D(uAtlas, vUv - vec2(0.0, d)).a));
    if (n < ${FACE_ALPHA_CUT.toFixed(2)}) discard;
    gl_FragColor = vec4(faceInverseAces(min(vEdge * uEdge * vTint, vec3(${FACE_PEAK}))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 rgb = t.rgb;
  bool lime = rgb.g >= 0.58 && rgb.r >= 0.12 && rgb.r <= 0.68 && rgb.b <= 0.16 && rgb.g - rgb.r >= 0.05;
  rgb *= lime ? uEyeGain : vGain;
  gl_FragColor = vec4(faceInverseAces(min(rgb * vTint, vec3(${FACE_PEAK}))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Unit quad centred on the origin, corners (+-0.5), uv 0 to 1, two triangles. */
export function createFaceQuadGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export function createFaceMaterial(atlas: Texture): ShaderMaterial {
  return new ShaderMaterial({
    fog: false,
    vertexShader: FACE_VERTEX,
    fragmentShader: FACE_FRAGMENT,
    uniforms: { uAtlas: { value: atlas }, uPush: { value: FACE_DEPTH_BIAS }, uEyeGain: { value: FACE_EYE_GAIN }, uEdge: { value: 0 } },
  });
}
