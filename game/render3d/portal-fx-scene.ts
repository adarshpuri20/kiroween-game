// Wires the wrap effect (portal-fx.ts, task 8.16) into the 3D scene: records wraps from the sim positions, sets the
// glow alpha of the two portal-end discs (instances `discs.lamps + i` of the merged groundDiscs mesh, not in the
// Bloom_Set) and scales the entering actor. Renderer only: reads the states, writes only scene objects and `h.portalFx`.
import { positionToXY, type MazeIndex } from "../../planner/maze-index";
import type { GameState } from "../sim/state";
import { isHeldScreen } from "./death-beat";
import {
  createPortalFx, detectWraps, endGlowLevel, glowAlpha, recordWraps, slotScale, type PortalFx, type XY,
} from "../render/wrap-model";
import type { SceneHandle } from "./scene"; // type only: no import cycle at run time

/** Portal ends in the Local_Plane, in the order of `data.portalEnds` (maze.portals, from then to). */
export function createSceneFx(index: MazeIndex): PortalFx {
  const ends = (index.maze.portals ?? []).flatMap((p) => [p.from, p.to])
    .map((id) => positionToXY(index, { kind: "junction", junctionId: id }));
  return createPortalFx(ends);
}

function slotXY(index: MazeIndex, s: GameState): XY[] {
  return [positionToXY(index, s.woody.pos), ...s.monsters.map((m) => positionToXY(index, m.pos))];
}

/** Per-frame: detect wraps between `prev` and `state`, then write the end glows and the entry scale-in. */
export function updatePortalFx(
  h: Pick<SceneHandle, "index" | "portalFx" | "discs" | "woody" | "monsters" | "config">,
  prev: GameState, state: GameState, tSec: number, reduceMotion: boolean,
): void {
  const fx = h.portalFx;
  const held = isHeldScreen(state.screen);
  if (!held && fx.ends.length > 0) {
    const a = slotXY(h.index, prev);
    const b = slotXY(h.index, state);
    // A monster missing in `prev` counts as not moved.
    for (let i = a.length; i < b.length; i++) a.push(b[i]!);
    const wrapped = detectWraps(a, b, prev.resetEpoch === state.resetEpoch);
    recordWraps(fx, wrapped, a, b, state.tick, h.config.tickRate, reduceMotion);
  }
  let dirty = false;
  for (let i = 0; i < fx.ends.length; i++) {
    const alpha = glowAlpha(endGlowLevel(fx, i, tSec, reduceMotion));
    const at = h.discs.lamps + i;
    if (h.discs.pool.getY(at) !== alpha) { h.discs.pool.setXY(at, -2, alpha); dirty = true; }
  }
  if (dirty) h.discs.pool.needsUpdate = true;
  if (held) return; // the death beat squash and the game-over pose stay as drawn
  const rigs = [h.woody, ...h.monsters];
  for (let slot = 0; slot < rigs.length; slot++) {
    const s = slotScale(fx, slot, tSec, reduceMotion);
    if (s !== 1) rigs[slot]!.inner.scale.multiplyScalar(s);
  }
}
