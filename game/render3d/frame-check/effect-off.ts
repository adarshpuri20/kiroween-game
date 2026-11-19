// Renders a frame with one post effect off, for the ring report (characters-feel-world task 14.1, design.md F6.3).
// `renderFrame` pushes `handle.tension.tint` and `handle.fx` into the shaders on every call, so zeroing those fields for
// one render switches the effect off without a new pass. The fields are restored in `finally`. Development-only.
import { VIGNETTE_MAX_ALPHA } from "../vignette";
import type { SceneHandle } from "../scene";
import type { RingEffect } from "./ring-sources";

/** True when the effect is already off, so a second render would be identical and can be skipped. */
export function effectIsOff(handle: Pick<SceneHandle, "tension" | "fx">, effect: RingEffect): boolean {
  return effect === "tension" ? handle.tension.tint === 0 : handle.fx.grey === 0 && handle.fx.vignetteAlpha === VIGNETTE_MAX_ALPHA;
}

/** Runs `render` with `effect` off and returns its result. */
export function withEffectOff<T>(handle: Pick<SceneHandle, "tension" | "fx">, effect: RingEffect, render: () => T): T {
  const { tension, fx } = handle;
  const saved = { tint: tension.tint, grey: fx.grey, vignetteAlpha: fx.vignetteAlpha };
  try {
    if (effect === "tension") tension.tint = 0;
    else {
      fx.grey = 0;
      fx.vignetteAlpha = VIGNETTE_MAX_ALPHA;
    }
    return render();
  } finally {
    tension.tint = saved.tint;
    fx.grey = saved.grey;
    fx.vignetteAlpha = saved.vignetteAlpha;
  }
}
