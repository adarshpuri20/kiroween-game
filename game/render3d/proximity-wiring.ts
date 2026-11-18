// Proximity tension wiring (task 4.2): the path distance from Woody to the nearest ACTIVE monster, cached per sim tick,
// and the push of the resulting tint into the vignette shaders. Read-only on the sim state. Renderer only.
// The death look wins: on deathBeat and gameOver the tension is 0 and this module never writes uGrey, uVigMax, uWash or uMax.
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { MazeIndex } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { GameState } from "../sim/state";
import { isHeldScreen } from "./death-beat";
import { GradeOutputPass } from "./pipeline/grade-pass";
import { nearestActiveDistM } from "../sim/proximity-distance";
import { proximityTension, tintLevel } from "./proximity-tension";

export type TensionState = {
  /** Cache key: the sim tick, the reset epoch and the identity of Woody's position and the monster list. */
  tick: number;
  epoch: number;
  woodyPos: Position | null;
  monsters: GameState["monsters"] | null;
  /** Nearest active monster's path distance in metres, or null when there is none. */
  distM: number | null;
  tension: number;
  /** The `uTension` value for this frame. */
  tint: number;
  /** Number of path-distance computations so far (a test reads it to check the per-tick cache). */
  runs: number;
};

export function createTension(): TensionState {
  return { tick: -1, epoch: -1, woodyPos: null, monsters: null, distM: null, tension: 0, tint: 0, runs: 0 };
}

export { nearestActiveDistM };

/** Per-frame update. The distance runs once per sim tick; the tint (heartbeat) is recomputed every frame. */
export function updateTension(
  t: TensionState, index: MazeIndex, state: GameState, tick: number, reduceMotion: boolean,
): void {
  if (isHeldScreen(state.screen)) {
    t.tension = 0;
    t.tint = 0;
    t.tick = -1; // the next playing frame recomputes
    return;
  }
  const same = t.tick === state.tick && t.epoch === state.resetEpoch
    && t.woodyPos === state.woody.pos && t.monsters === state.monsters;
  if (!same) {
    t.tick = state.tick;
    t.epoch = state.resetEpoch;
    t.woodyPos = state.woody.pos;
    t.monsters = state.monsters;
    t.distM = nearestActiveDistM(index, state);
    t.tension = t.distM === null ? 0 : proximityTension(t.distM);
    t.runs++;
  }
  t.tint = tintLevel(t.tension, tick, reduceMotion);
}

type Uniforms = Record<string, { value: number } | undefined>;

/** Writes `uTension` to every grade pass and to the vignette quad. Touches no death-look uniform. Call before the frame renders. */
export function pushTension(passes: readonly Pass[], vignetteUniforms: Uniforms, t: TensionState): void {
  for (const p of passes) {
    const u = p instanceof GradeOutputPass ? (p.uniforms as Uniforms)["uTension"] : undefined;
    if (u) u.value = t.tint;
  }
  const v = vignetteUniforms["uTension"];
  if (v) v.value = t.tint;
}
