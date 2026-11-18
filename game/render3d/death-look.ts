// Pushes the death beat look (death-beat.ts DeathFx) into the shader uniforms. No new render target, no new draw call:
// the grade pass (High, Medium) reads `uGrey` and `uVigMax`; the vignette quad (Low, or a failed grade shader) reads
// `uMax` and `uWash`. Low has no greyscale pass, so its wash is a flat grey layer at 75% alpha inside the same quad.
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { DeathFx } from "./death-beat";
import { GradeOutputPass } from "./pipeline/grade-pass";

type Uniforms = Record<string, { value: number } | undefined>;

export function applyDeathGrade(uniforms: Uniforms, fx: DeathFx): void {
  const grey = uniforms["uGrey"];
  const vig = uniforms["uVigMax"];
  if (grey) grey.value = fx.grey;
  if (vig) vig.value = fx.vignetteAlpha;
}

export function applyLowWash(uniforms: Uniforms, fx: DeathFx): void {
  const wash = uniforms["uWash"];
  const max = uniforms["uMax"];
  if (wash) wash.value = fx.grey;
  if (max) max.value = fx.vignetteAlpha;
}

/** Writes the look to every grade pass of the pipeline and to the vignette quad. Call before the frame renders. */
export function pushDeathLook(passes: readonly Pass[], vignetteUniforms: Uniforms, fx: DeathFx): void {
  for (const p of passes) if (p instanceof GradeOutputPass) applyDeathGrade(p.uniforms as Uniforms, fx);
  applyLowWash(vignetteUniforms, fx);
}
