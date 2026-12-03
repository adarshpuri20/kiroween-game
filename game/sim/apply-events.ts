// Input handling for the Simulation: buffering, reversal, pause, blur, play again.
// Pure: no time passes and the inputs are never mutated.
import { headingAt } from "../../planner/geometry";
import type { Vec } from "../../planner/types";
import { nearestArrows, toScreen } from "./compass";
import { type Dir, type InputEvent, dirVector } from "./events";
import { type GameState, type SimContext, createRound } from "./state";

const COS_EPSILON = 1e-9;

function dot(a: Vec, b: Vec): number {
  return a.x * b.x + a.y * b.y;
}

/**
 * Reverses Woody on his Corridor when the press means "back". With the screen compass, only the arrow nearest to
 * straight back as seen on screen (two on an exact diagonal) reverses, so a sideways press on a diagonal street waits
 * for the next Junction. In Woody's view (steering "woody") only Down reverses. Without the compass, any press within the Turn_Tolerance of the reverse Heading reverses.
 */
function isBackPress(dir: Dir, heading: Vec, ctx: SimContext): boolean {
  // Woody's view: Up is forward, so only Down means back, whatever the street's heading on screen.
  if (ctx.config.steering === "woody") return dir === "down";
  const scale = ctx.config.compassNorthScale;
  if (scale !== null) return nearestArrows(toScreen({ x: -heading.x, y: -heading.y }, scale, ctx.config.gridYawDeg)).includes(dir);
  const limit = Math.cos((ctx.config.turnToleranceDeg * Math.PI) / 180);
  return dot(dirVector(dir), heading) <= -limit + COS_EPSILON;
}

function tryReverse(state: GameState, ctx: SimContext, dir: Dir): GameState | null {
  const { pos, heading } = state.woody;
  if (pos.kind !== "corridor") return null;
  if (!isBackPress(dir, heading, ctx)) return null;
  const indexed = ctx.index.corridors.get(pos.corridorId);
  if (indexed === undefined) return null;
  const newDir: 1 | -1 = state.woody.dir === 1 ? -1 : 1;
  return {
    ...state,
    woody: {
      ...state.woody,
      dir: newDir,
      heading: headingAt(indexed.corridor, pos.distance, newDir),
    },
  };
}

function applyDir(state: GameState, ctx: SimContext, dir: Dir): GameState {
  if (state.screen !== "playing" && state.screen !== "countdown") return state;
  // Positions are frozen during the countdown, so a press there is only buffered (15.2).
  if (state.screen === "playing") {
    const reversed = tryReverse(state, ctx, dir);
    if (reversed !== null) return reversed;
  }
  return { ...state, input: dir };
}

function applyPause(state: GameState): GameState {
  if (state.screen === "playing") return { ...state, screen: "paused" };
  if (state.screen === "paused") return { ...state, screen: "playing" };
  return state;
}

function applyBlur(state: GameState): GameState {
  return state.screen === "playing" ? { ...state, screen: "paused" } : state;
}

function applyOne(state: GameState, ctx: SimContext, event: InputEvent): GameState {
  // Every key is ignored on the stage cleared Screen (7.9, 7.10).
  if (state.screen === "stageCleared") return state;
  switch (event.type) {
    case "dir":
      return applyDir(state, ctx, event.dir);
    case "pause":
      return applyPause(state);
    case "blur":
      return applyBlur(state);
    case "playAgain":
      return state.screen === "gameOver" ? createRound(ctx, state.highScore) : state;
  }
}

/** Applies the events in order. No time passes. */
export function applyEvents(
  state: GameState,
  ctx: SimContext,
  events: readonly InputEvent[],
): GameState {
  let current = state;
  for (const event of events) current = applyOne(current, ctx, event);
  return current;
}
