// Hand-over point between the renderer and the development-only frame-check hook.
// The only frame-check module render code imports. The renderer registers inside an
// `import.meta.env.DEV` branch, so a production build drops the call and this module.
import type { PerspectiveCamera, WebGLRenderer } from "three";
import type { MaterialSwap } from "../pipeline/material-swap";
import type { PipelineHandle } from "../pipeline/pipeline";
import type { SceneHandle } from "../scene";
import type { GameState } from "../../sim/state";

export type FrameCheckTarget = {
  gl: WebGLRenderer;
  camera: PerspectiveCamera;
  handle: SceneHandle;
  swap: MaterialSwap;
  /** One normal frame through the tier pipeline and the vignette. */
  render: () => void;
  /** Puts the camera at the fitted play pose (tilt 35 degrees, no intro). */
  place: () => void;
  /** The live pipeline handle (passes, tier), or null before the first frame. For ablation probes. */
  pipeline: () => PipelineHandle | null;
  /** The arguments of the last `draw` or `drawIdle` (read only), or null before the first one. For the actorsOut probe. */
  lastDraw: () => LastDraw | null;
};

export type LastDraw = { prev: GameState; state: GameState; alpha: number; reduceMotion: boolean };

let target: FrameCheckTarget | null = null;

export const registerFrameCheckTarget = (t: FrameCheckTarget | null): void => {
  target = t;
};
export const getFrameCheckTarget = (): FrameCheckTarget | null => target;
