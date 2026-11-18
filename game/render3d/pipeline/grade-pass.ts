// GradeOutputPass (design.md, "9. Colour grade" and Decision 5; Requirements 9.1, 9.6).
// Same tone mapping and sRGB conversion as three's OutputPass, with the split-tone grade between them and the
// vignette after the sRGB conversion. One full-screen draw replaces OutputPass plus the vignette quad.
// The GLSL is built from the constants in grade.ts and vignette.ts. No render target is added.

import type { WebGLRenderer, WebGLRenderTarget } from "three";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { OutputShader } from "three/examples/jsm/shaders/OutputShader.js";
import {
  GRADE_LIGHT_GAINS,
  GRADE_SHADOW_GAINS,
  GRADE_W_HIGH,
  GRADE_W_LOW,
} from "./grade";
import { VIGNETTE_COLOUR, VIGNETTE_MAX_ALPHA, VIGNETTE_START } from "../vignette";
import { TENSION_ALPHA_MAX, TENSION_COLOUR } from "../proximity-tension";

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const vec3 = (v: readonly [number, number, number]): string => `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`;

/** The grade and vignette GLSL, spliced into the OutputShader fragment shader. */
export const GRADE_GLSL = `
uniform float uGradeStrength;
uniform float uGrey;
uniform float uVigMax;
uniform float uTension;
vec3 deathLook(vec3 c) {
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, vec3(y * 0.8), uGrey);
}
const vec3 GRADE_SHADOW = ${vec3(GRADE_SHADOW_GAINS)};
const vec3 GRADE_LIGHT = ${vec3(GRADE_LIGHT_GAINS)};
vec3 gradeColour(vec3 c) {
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float w = smoothstep(${f(GRADE_W_LOW)}, ${f(GRADE_W_HIGH)}, y);
  vec3 g = mix(GRADE_SHADOW, GRADE_LIGHT, w);
  vec3 t = c * g;
  float yt = dot(t, vec3(0.2126, 0.7152, 0.0722));
  float k = yt > 0.0 ? y / yt : 1.0;
  return mix(c, clamp(t * k, 0.0, 1.0), uGradeStrength);
}
vec4 vignetteColour(vec4 c, vec2 uv) {
  float d = length(uv - 0.5) / 0.7071;
  float a = smoothstep(${f(VIGNETTE_START)}, 1.0, d) * mix(uVigMax, ${f(TENSION_ALPHA_MAX)}, uTension);
  vec3 edge = mix(${vec3(VIGNETTE_COLOUR)}, ${vec3(TENSION_COLOUR)}, uTension);
  return vec4(mix(c.rgb, edge, a), c.a);
}
`;

/** Builds the grade fragment shader from three's OutputShader (so the tone mapping stays identical). */
export function gradeFragmentShader(base: string = OutputShader.fragmentShader): string {
  const withPars = base.replace("varying vec2 vUv;", `varying vec2 vUv;\n${GRADE_GLSL}`);
  const withGrade = withPars.replace(
    "// color space",
    "gl_FragColor.rgb = gradeColour(gl_FragColor.rgb);\n\t\t\tgl_FragColor.rgb = deathLook(gl_FragColor.rgb);\n\n\t\t\t// color space",
  );
  // The vignette comes last, after the sRGB conversion, like the old alpha-blended quad did.
  const at = withGrade.lastIndexOf("}");
  return `${withGrade.slice(0, at)}\n\t\t\tgl_FragColor = vignetteColour(gl_FragColor, vUv);\n\n\t\t}${withGrade.slice(at + 1)}`;
}

export class GradeOutputPass extends OutputPass {
  /** True while the grade shader is in use. False after a compile failure (OutputPass behaviour, no vignette). */
  active = true;
  private checked = false;

  constructor(
    strength = 1,
    private readonly warn?: (message: string, error: unknown) => void,
  ) {
    super();
    this.uniforms["uGradeStrength"] = { value: strength };
    this.uniforms["uGrey"] = { value: 0 }; // death beat: 0 normal, 1 grey (death-beat.ts)
    this.uniforms["uVigMax"] = { value: VIGNETTE_MAX_ALPHA };
    this.uniforms["uTension"] = { value: 0 }; // proximity tension tint (proximity-wiring.ts)
    this.material.fragmentShader = gradeFragmentShader();
    this.material.needsUpdate = true;
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    if (this.checked) return;
    this.checked = true;
    if (this.compiled(renderer)) return;
    this.active = false;
    this.warn?.("Colour grade shader failed to compile, using the plain output pass:", null);
    this.material.fragmentShader = OutputShader.fragmentShader;
    this.material.needsUpdate = true;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }

  private compiled(renderer: WebGLRenderer): boolean {
    try {
      const props = renderer.properties.get(this.material) as {
        currentProgram?: { diagnostics?: { runnable?: boolean } };
      };
      return props.currentProgram?.diagnostics?.runnable !== false;
    } catch {
      return true;
    }
  }
}
