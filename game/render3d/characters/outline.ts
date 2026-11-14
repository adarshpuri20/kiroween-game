// Screen-space inverted-hull outline. Width is constant in CSS pixels at any buffer ratio.
import { BackSide, Color, ShaderMaterial, Vector2 } from "three";
import { RIGGED_GLSL } from "./toon";
import type { RigUniforms } from "./toon";

/** Outline width in CSS pixels. Requirement 7.4: 2 to 3. */
export const OUTLINE_PX = 2.5;
export const OUTLINE_COLOUR = "#0b0616";

export type ViewportCss = { readonly width: number; readonly height: number };

/**
 * Clip-space offset (before the `* clip.w` of the shader) for `px` CSS pixels.
 * Clip space spans 2 units over the canvas CSS size, so the offset is 2 * px / size per axis.
 * The device buffer ratio cancels out: the CSS size is the only input.
 */
export function outlineClipOffset(px: number, viewportCss: ViewportCss): [number, number] {
  return [(2 * px) / viewportCss.width, (2 * px) / viewportCss.height];
}

const VERTEX = /* glsl */ `
${RIGGED_GLSL}
uniform vec2 uViewportCss;
uniform float uPx;
void main() {
  vec3 p = rigged(position);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vec2 d = (projectionMatrix * vec4(n, 0.0)).xy;
  vec2 dir = length(d) > 1e-5 ? normalize(d) : vec2(0.0);
  clip.xy += dir * (2.0 * uPx / uViewportCss) * clip.w;
  gl_Position = clip;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColour;
void main() {
  gl_FragColor = vec4(uColour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Hull material. Shares the actor's RigUniforms so the outline follows the animated limbs. */
export function createOutlineMaterial(uniforms: RigUniforms, viewportCss: Vector2): ShaderMaterial {
  const colour = new Color(OUTLINE_COLOUR);
  return new ShaderMaterial({
    side: BackSide,
    fog: false,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uSwing: uniforms.uSwing,
      uTail: uniforms.uTail,
      uEar: uniforms.uEar,
      uViewportCss: { value: viewportCss },
      uPx: { value: OUTLINE_PX },
      uColour: { value: colour },
    },
  });
}
