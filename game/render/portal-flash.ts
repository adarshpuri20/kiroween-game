// Renderer_2D wrap effect (characters-feel-world task 8.16): a short cyan ring on both portal ends and the same
// scale-in for the entering actor, driven by the pure model in render3d/portal-fx.ts. Nothing is drawn when idle
// or under Reduce_Motion (the 2D renderer has no static portal markers). Reads states only.
import { positionToXY, type MazeIndex } from "../../planner/maze-index";
import {
  createPortalFx, detectWraps, endGlowLevel, glowAlpha, PORTAL_IDLE_LEVEL, recordWraps, slotScale, type PortalFx, type XY,
} from "./wrap-model";
import type { GameState } from "../sim/state";

export function createPortalFlash(index: MazeIndex): PortalFx {
  const ends = (index.maze.portals ?? []).flatMap((p) => [p.from, p.to])
    .map((id) => positionToXY(index, { kind: "junction", junctionId: id }));
  return createPortalFx(ends);
}

function slotXY(index: MazeIndex, s: GameState): XY[] {
  return [positionToXY(index, s.woody.pos), ...s.monsters.map((m) => positionToXY(index, m.pos))];
}

/** Records wraps between `prev` and `state` (not on the catch beat or game over, where the actors stay as drawn). */
export function updatePortalFlash(
  fx: PortalFx, index: MazeIndex, prev: GameState, state: GameState, rate: number, reduceMotion: boolean,
): void {
  if (fx.ends.length === 0) return;
  if (state.screen === "deathBeat" || state.screen === "gameOver") return;
  const a = slotXY(index, prev);
  const b = slotXY(index, state);
  for (let i = a.length; i < b.length; i++) a.push(b[i]!);
  recordWraps(fx, detectWraps(a, b, prev.resetEpoch === state.resetEpoch), a, b, state.tick, rate, reduceMotion);
}

/** Draws a ring at each end that is flashing. `toScreen` maps a Local_Plane point to canvas pixels. */
export function drawPortalFlash(
  ctx: CanvasRenderingContext2D, fx: PortalFx, toScreen: (p: XY) => XY, tSec: number, reduceMotion: boolean, radius: number,
): void {
  for (let i = 0; i < fx.ends.length; i++) {
    const level = endGlowLevel(fx, i, tSec, reduceMotion);
    if (level <= PORTAL_IDLE_LEVEL) continue;
    const p = toScreen(fx.ends[i]!);
    ctx.save();
    ctx.globalAlpha = glowAlpha(level);
    ctx.strokeStyle = "#52d9ff";
    ctx.lineWidth = Math.max(2, radius * 0.4);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export { slotScale as flashScale };
