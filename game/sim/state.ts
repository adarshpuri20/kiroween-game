// Game_State types and round construction. Plain JSON-serialisable data only.
import type { Maze } from "../../maze/types";
import type { MazeIndex } from "../../planner/maze-index";
import type { Position, Traversal, Vec } from "../../planner/types";
import { type GameConfig, ticks } from "../config";
import type { Dir } from "./events";

export type Screen = "countdown" | "playing" | "paused" | "stageCleared" | "gameOver";

export type WoodyState = {
  pos: Position; // junction kind means Woody is stopped there
  dir: 1 | -1; // travel direction along the Corridor
  heading: Vec; // unit Heading, kept while stopped
  arrivedBy: { corridorId: string; end: "start" | "end" } | null;
};

export type WolfyState = {
  pos: Position;
  plan: readonly Traversal[]; // remaining steps; steps[0] is in progress
  last: Traversal | null; // last completed step, used by planFlee
};

export type Timers = {
  countdown: number;
  grace: number;
  frightened: number;
  denWait: number;
  replan: number;
  stageClear: number;
};

export type GameState = {
  screen: Screen;
  tick: number;
  resetEpoch: number; // +1 on every reset, so the Renderer does not interpolate across a jump
  score: number;
  highScore: number;
  highScoreAtStart: number;
  lives: number;
  woody: WoodyState;
  wolfy: WolfyState;
  treatsEaten: readonly boolean[];
  powerUpsTaken: readonly boolean[];
  treatsLeft: number;
  input: Dir | null; // Input_Buffer
  timers: Timers;
};

export type Effect = { kind: "highScore"; neighbourhoodId: string; value: number };

export type SimContext = { maze: Maze; index: MazeIndex; config: GameConfig };

function junctionPos(junctionId: number): Position {
  return { kind: "junction", junctionId };
}

function startingWoody(ctx: SimContext): WoodyState {
  return {
    pos: junctionPos(ctx.maze.puppyStart),
    dir: 1,
    heading: { x: 0, y: 0 },
    arrivedBy: null,
  };
}

function startingWolfy(ctx: SimContext): WolfyState {
  return { pos: junctionPos(ctx.maze.den), plan: [], last: null };
}

function countdownTicks(config: GameConfig): number {
  return ticks(config, config.seconds.countdownStep * config.seconds.countdownSteps);
}

/** A new round: countdown screen, full lives, score 0, all Treats and Power_Ups present. */
export function createRound(ctx: SimContext, highScore: number): GameState {
  const { maze, config } = ctx;
  return {
    screen: "countdown",
    tick: 0,
    resetEpoch: 0,
    score: 0,
    highScore,
    highScoreAtStart: highScore,
    lives: config.lives,
    woody: startingWoody(ctx),
    wolfy: startingWolfy(ctx),
    treatsEaten: maze.treats.map(() => false),
    powerUpsTaken: maze.powerUps.map(() => false),
    treatsLeft: maze.treats.length,
    input: null,
    timers: {
      countdown: countdownTicks(config),
      grace: 0,
      frightened: 0,
      denWait: 0,
      replan: 0,
      stageClear: 0,
    },
  };
}

/**
 * Puts Woody at the Puppy_Start and Wolfy at the Den, ends Frightened and Den_Wait,
 * clears the buffer, enters the countdown and increments `resetEpoch`.
 * Score, lives, Treats and Power_Ups are kept.
 */
export function resetPositions(state: GameState, ctx: SimContext): GameState {
  return {
    ...state,
    screen: "countdown",
    resetEpoch: state.resetEpoch + 1,
    woody: startingWoody(ctx),
    wolfy: startingWolfy(ctx),
    input: null,
    timers: {
      countdown: countdownTicks(ctx.config),
      grace: 0,
      frightened: 0,
      denWait: 0,
      replan: 0,
      stageClear: 0,
    },
  };
}

/** Starts the Stage again: all Treats and Power_Ups restored, score and lives kept. */
export function restartStage(state: GameState, ctx: SimContext): GameState {
  const { maze } = ctx;
  return {
    ...resetPositions(state, ctx),
    treatsEaten: maze.treats.map(() => false),
    powerUpsTaken: maze.powerUps.map(() => false),
    treatsLeft: maze.treats.length,
  };
}
