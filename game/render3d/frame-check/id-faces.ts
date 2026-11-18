// ID frame material of the `actorFaces` quads (characters-feel-world task 10.2, design F3 "face class pass").
// Development-only: imported by the frame-check id-render only.
// Before this, `actorFaces` was hidden in the ID frame, so every painted face pixel was classed as whatever lay behind
// it (asphalt, wall). In the colour frame those pixels are bright (unlit, up to 0.97), so FC5 counted them as ring and
// left them out of the actor mean. Now the quad writes the class of its Actor (instance k = ACTOR_CLASSES[k]) wherever
// the real shader draws a pixel: the painted texels and, when `uEdge` is on, the edge-glow band.
import { NoBlending, ShaderMaterial } from "three";
import { ATLAS_TEXELS, FACE_ALPHA_CUT, FACE_EDGE_OFFSET_TEXELS, FACE_VERTEX } from "../characters/faces/face-material";
import { ACTOR_CLASSES, CLASS_ID } from "./classes";

/** The real vertex shader plus the class id of the instance (`gl_InstanceID`, instance k is Actor k). */
export const ID_FACE_VERTEX = FACE_VERTEX
  .replace("varying vec2 vUv;", "varying vec2 vUv;\nvarying float vId;\nuniform float uIds[5];")
  .replace("vUv = aCell.xy", "vId = uIds[gl_InstanceID];\n  vUv = aCell.xy");

export const ID_FACE_FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uEdge;
varying vec2 vUv;
varying float vId;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < ${FACE_ALPHA_CUT.toFixed(2)}) {
    if (uEdge <= 0.0) discard;
    float d = ${(FACE_EDGE_OFFSET_TEXELS / ATLAS_TEXELS).toFixed(6)};
    float n = max(max(texture2D(uAtlas, vUv + vec2(d, 0.0)).a, texture2D(uAtlas, vUv - vec2(d, 0.0)).a),
                  max(texture2D(uAtlas, vUv + vec2(0.0, d)).a, texture2D(uAtlas, vUv - vec2(0.0, d)).a));
    if (n < ${FACE_ALPHA_CUT.toFixed(2)}) discard;
  }
  gl_FragColor = vec4(vId, 0.0, 0.0, 1.0);
}
`;

/**
 * The merged through-wall silhouette in the ID frame: same vertex placement as the real material (shared
 * `uModels` and `uBias` uniforms), flat class of the Actor by `aActor`, so hidden pixels count as that Actor.
 */
export function idSilhouetteMaterial(real: ShaderMaterial): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uModels: real.uniforms.uModels!,
      uBias: real.uniforms.uBias!,
      uIds: { value: ACTOR_CLASSES.map((c) => CLASS_ID[c] / 255) },
    },
    vertexShader: `
attribute float aActor;
uniform mat4 uModels[5];
uniform float uIds[5];
uniform float uBias;
varying float vId;
void main() {
  int k = int(aActor + 0.5);
  vec4 p = viewMatrix * uModels[k] * vec4(position, 1.0);
  vec3 v = normalize(-p.xyz);
  vId = uIds[k];
  p.xyz += v * uBias;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `
varying float vId;
void main() { gl_FragColor = vec4(vId, 0.0, 0.0, 1.0); }`,
    depthFunc: real.depthFunc,
    depthTest: real.depthTest,
    depthWrite: real.depthWrite,
    blending: NoBlending,
    transparent: real.transparent,
  });
}

/** Shares the real material's atlas, push and edge uniforms, so the ID quad covers exactly the same pixels. */
export function idFaceMaterial(real: ShaderMaterial): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAtlas: real.uniforms.uAtlas!,
      uPush: real.uniforms.uPush!,
      uEdge: real.uniforms.uEdge!,
      uIds: { value: ACTOR_CLASSES.map((c) => CLASS_ID[c] / 255) },
    },
    vertexShader: ID_FACE_VERTEX,
    fragmentShader: ID_FACE_FRAGMENT,
    depthFunc: real.depthFunc,
    depthTest: real.depthTest,
    depthWrite: real.depthWrite,
    blending: NoBlending,
    transparent: real.transparent,
  });
}
