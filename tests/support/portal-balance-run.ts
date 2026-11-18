// Scripted balance run (task 8.19): the real sim, a fixed Woody route and monsters released, with and without wrap links.
// Measurement only. Nothing here changes a rule or a constant.
import { DEFAULT_CONFIG } from "../../game/config";
import { DIR_VECTORS, type Dir, type InputEvent } from "../../game/sim/events";
import { nearestActiveDistM } from "../../game/sim/proximity-distance";
import { createRound, type GameState, type SimContext } from "../../game/sim/state";
import { step } from "../../game/sim/step";
import { chooseOutgoing } from "../../game/sim/turn";
import type { Maze } from "../../maze/types";
import { distancesFrom } from "../../planner/distances";
import { buildMazeIndex, positionToXY } from "../../planner/maze-index";
import type { Incidence, MazeIndex } from "../../planner/maze-index";

export type RouteStep = { corridorId: string; from: number; to: number };
type Arrival = { corridorId: string; end: "start" | "end" } | null;

const DIRS: readonly Dir[] = ["up", "right", "down", "left"];
const WRAP_JUMP_M = 20;

/** Shortest legs between waypoints that never turn straight back on the street just used (Woody cannot do that mid-street). */
export function buildRoute(index: MazeIndex, waypoints: readonly number[], cycles: number): RouteStep[] {
  const steps: RouteStep[] = [];
  let at = waypoints[0] as number;
  let arrived: Arrival = null;
  for (let c = 0; c < cycles; c++) {
    for (let w = 1; w < waypoints.length; w++) {
      const leg = shortestLeg(index, at, waypoints[w] as number, arrived);
      if (leg === null) throw new Error(`no leg ${at} to ${waypoints[w]}`);
      steps.push(...leg.steps);
      at = waypoints[w] as number;
      arrived = leg.arrived;
    }
  }
  return steps;
}

function shortestLeg(
  index: MazeIndex,
  from: number,
  to: number,
  arrived: Arrival,
): { steps: RouteStep[]; arrived: Arrival } | null {
  type Node = { junction: number; arrived: Arrival; cost: number; prev: Node | null; via: Incidence | null };
  const key = (j: number, a: Arrival): string => `${j}|${a === null ? "-" : `${a.corridorId}|${a.end}`}`;
  const best = new Map<string, number>();
  const open: Node[] = [{ junction: from, arrived, cost: 0, prev: null, via: null }];
  best.set(key(from, arrived), 0);
  while (open.length > 0) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if ((open[i] as Node).cost < (open[k] as Node).cost) k = i;
    const node = open.splice(k, 1)[0] as Node;
    if (node.cost > (best.get(key(node.junction, node.arrived)) ?? Infinity)) continue;
    if (node.junction === to && node.prev !== null) {
      const out: RouteStep[] = [];
      for (let n: Node | null = node; n !== null && n.via !== null; n = n.prev) {
        out.push({ corridorId: n.via.corridorId, from: (n.prev as Node).junction, to: n.junction });
      }
      return { steps: out.reverse(), arrived: node.arrived };
    }
    for (const inc of index.incident.get(node.junction) ?? []) {
      const deadEnd = (index.incident.get(node.junction) ?? []).length === 1; // Woody stops there and may turn round
      if (!deadEnd && node.arrived !== null && inc.corridorId === node.arrived.corridorId && inc.end === node.arrived.end) continue;
      const next: Arrival = { corridorId: inc.corridorId, end: inc.end === "start" ? "end" : "start" };
      const cost = node.cost + inc.lengthMm;
      const k2 = key(inc.other, next);
      if (cost < (best.get(k2) ?? Infinity)) {
        best.set(k2, cost);
        open.push({ junction: inc.other, arrived: next, cost, prev: node, via: inc });
      }
    }
  }
  return null;
}

export type BalanceRun = {
  ticksRun: number;
  playingTicks: number;
  measuredTicks: number;
  meanPathM: number;
  p10PathM: number;
  minPathM: number;
  catches: number;
  /** Playing ticks from the start of the round up to and including the first catch; null when there was none. */
  ticksToFirstCatch: number | null;
  frightenedCatches: number;
  wraps: number;
  routeMisses: number;
  finalScreen: GameState["screen"];
  treatsLeft: number;
};

export type RunOptions = { withPortals: boolean; waypoints: readonly number[]; totalTicks: number };

/** The upcoming junction (the one Woody reaches next), or null when he is on an unknown street. */
function upcomingJunction(index: MazeIndex, state: GameState): number | null {
  const pos = state.woody.pos;
  if (pos.kind === "junction") return pos.junctionId;
  const ic = index.corridors.get(pos.corridorId);
  if (ic === undefined) return null;
  return state.woody.dir > 0 ? ic.corridor.to : ic.corridor.from;
}

/** Moves the cursor past a step once Woody is on its street and heading for its far junction. */
function advanceCursor(index: MazeIndex, state: GameState, steps: readonly RouteStep[], cursor: number): number {
  const pos = state.woody.pos;
  if (pos.kind !== "corridor") return cursor;
  const ahead = upcomingJunction(index, state);
  for (let k = cursor; k < Math.min(steps.length, cursor + 3); k++) {
    const s = steps[k] as RouteStep;
    if (!s.corridorId.startsWith("portal:") && s.corridorId === pos.corridorId && s.to === ahead) return k + 1;
  }
  return cursor;
}

/** The press that makes Woody take `want` at the upcoming junction, or null (counted as a miss). */
function pressFor(ctx: SimContext, state: GameState, want: RouteStep, u: number): Dir | null {
  const incs = ctx.index.incident.get(u) ?? [];
  const toleranceCos = Math.cos((ctx.config.turnToleranceDeg * Math.PI) / 180);
  for (const d of DIRS) {
    const v = DIR_VECTORS[d];
    const h = state.woody.heading;
    // Never press a reversal on a street: the sim would turn Woody round at once.
    if (state.woody.pos.kind === "corridor" && v.x * h.x + v.y * h.y <= -toleranceCos + 1e-9) continue;
    const choice = chooseOutgoing(incs, v, h, state.woody.arrivedBy, toleranceCos);
    if (choice !== null && choice.usedPressed && choice.incidence.corridorId === want.corridorId && choice.incidence.other === want.to) {
      return d;
    }
  }
  return null;
}

export function runBalance(maze: Maze, options: RunOptions): BalanceRun {
  const { portals: _drop, ...plain } = maze;
  const usedMaze: Maze = options.withPortals ? maze : plain;
  const index = buildMazeIndex(usedMaze, { portals: options.withPortals });
  const ctx: SimContext = { maze: usedMaze, index, config: DEFAULT_CONFIG };
  const route = buildRoute(index, options.waypoints, 8);

  let state = createRound(ctx, 0);
  let cursor = 0;
  let epoch = state.resetEpoch;
  const samples: number[] = [];
  let playingTicks = 0;
  let catches = 0;
  let firstCatch: number | null = null;
  let frightenedCatches = 0;
  let wraps = 0;
  let misses = 0;
  let t = 0;

  for (; t < options.totalTicks && state.screen !== "gameOver"; t++) {
    if (state.resetEpoch !== epoch) {
      epoch = state.resetEpoch;
      cursor = 0; // Woody is back at the Puppy_Start
    }
    const events: InputEvent[] = [];
    if (state.screen === "playing") {
      cursor = advanceCursor(index, state, route, cursor);
      const want = route[cursor];
      const u = upcomingJunction(index, state);
      // On the way to a dead end Woody just runs into it and stops; the turn-round press comes once he is stopped there.
      const approachingDeadEnd = state.woody.pos.kind === "corridor" && u !== null && (index.incident.get(u) ?? []).length === 1;
      if (want !== undefined && u !== null && !approachingDeadEnd) {
        const d = want.from === u ? pressFor(ctx, state, want, u) : null;
        if (d === null) misses += 1;
        else events.push({ type: "dir", dir: d });
      }
    }
    const before = state;
    const wasPlaying = before.screen === "playing";
    const result = step(before, ctx, events);
    state = result.state;
    if (wasPlaying) {
      playingTicks += 1;
      if (state.lives < before.lives) {
        catches += 1;
        if (firstCatch === null) firstCatch = playingTicks;
      }
      frightenedCatches += result.effects.filter((e) => e.kind === "catch").length;
      if (state.resetEpoch === before.resetEpoch) {
        const a = positionToXY(index, before.woody.pos);
        const b = positionToXY(index, state.woody.pos);
        if (Math.hypot(a.x - b.x, a.y - b.y) > WRAP_JUMP_M) wraps += 1;
      }
      if (state.screen === "playing") {
        const d = nearestActiveDistM(index, state);
        if (d !== null) samples.push(d);
      }
    }
  }

  const sorted = samples.slice().sort((x, y) => x - y);
  const mean = sorted.length === 0 ? 0 : sorted.reduce((s, x) => s + x, 0) / sorted.length;
  return {
    ticksRun: t,
    playingTicks,
    measuredTicks: sorted.length,
    meanPathM: mean,
    p10PathM: sorted.length === 0 ? 0 : (sorted[Math.floor(0.1 * (sorted.length - 1))] as number),
    minPathM: sorted[0] ?? 0,
    catches,
    ticksToFirstCatch: firstCatch,
    frightenedCatches,
    wraps,
    routeMisses: misses,
    finalScreen: state.screen,
    treatsLeft: state.treatsLeft,
  };
}

/** Path distance in metres from the Den to the nearest of the portal junctions, on the given index (null: none reachable). */
export function denToPortalM(index: MazeIndex, den: number, junctions: readonly number[]): number | null {
  const d = distancesFrom(index, { kind: "junction", junctionId: den });
  if (!d.ok) return null;
  const found = junctions.map((j) => d.value.get(j)).filter((x): x is number => x !== undefined);
  return found.length === 0 ? null : Math.min(...found) / 1000;
}
