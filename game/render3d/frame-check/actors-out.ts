// Development-only: `__frameCheck.run({ actorsOut: true })` (task 15.1).
// Draws the scene once from a copy of the last drawn Game_State in which Woody and the four monsters stand on
// separated junctions, all monsters out of the den and in their active form. The copy is never given to the
// simulation: only `updateScene` (a pure reader) sees it. `restoreActors` draws the real state again.
import type { GameState } from "../../sim/state";
import { updateScene } from "../scene";
import { pickActorJunctions } from "./actor-spots";
import type { FrameCheckTarget } from "./target";

/** The real state with every Actor moved to its probe junction. Returns the new object; `state` is untouched. */
export function actorsOutState(state: GameState, junctions: readonly number[]): GameState {
  const at = (i: number) => ({ kind: "junction" as const, junctionId: junctions[i]! });
  return {
    ...state,
    woody: { ...state.woody, pos: at(0), heading: { x: 0, y: 0 }, trail: [] },
    monsters: state.monsters.map((m, i) => ({ ...m, pos: at(i + 1), plan: [], last: null, mode: "normal", denWait: 0, released: true })),
    timers: { ...state.timers, frightened: 0 },
  };
}

/** Places the Actors for the probe and returns the junction ids used (Woody, Wolfy, Drac, Mummie, Franky). */
export function placeActorsOut(t: FrameCheckTarget): number[] {
  const last = t.lastDraw();
  if (!last) throw new Error("frame-check: actorsOut needs at least one drawn frame");
  const junctions = pickActorJunctions(t.handle.index.maze, 1 + last.state.monsters.length);
  if (junctions.length < 1 + last.state.monsters.length) throw new Error("frame-check: not enough junctions for actorsOut");
  const s = actorsOutState(last.state, junctions);
  updateScene(t.handle, s, s, 0, last.reduceMotion, last.state.tick);
  return junctions;
}

/** Draws the real last state again, so every Actor, disc and spotlight is back where the game put it. */
export function restoreActors(t: FrameCheckTarget): void {
  const last = t.lastDraw();
  if (last) updateScene(t.handle, last.prev, last.state, last.alpha, last.reduceMotion, last.state.tick);
}
