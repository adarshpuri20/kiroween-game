// Per-monster catches and the Catch_Chain. Pure; never mutates its inputs; never throws.
// Rules: a frightened catch scores the next chain value (stays at the last value), sends only
// that monster to the Den with its own Den_Wait and costs no life, even when a normal monster
// is also in range. With no frightened catch, any number of normal monsters in range cost one
// life. A held monster is never caught.
import { ticks } from "../config";
import { isCatch } from "./catch";
import type { MonsterState } from "./monster-state";
import { loseLife } from "./screens";
import type { Effect, GameState, SimContext } from "./state";

export type CatchResult = { state: GameState; effects: Effect[] };

/** The Catch_Chain value for the next frightened catch, from `config.points.catchChain`. */
export function chainValue(chain: number, ctx: SimContext): number {
  const points = ctx.config.points.catchChain;
  return points[Math.min(chain, points.length - 1)] ?? 0;
}

/** Sends one caught monster to the Den in normal mode with its own Den_Wait. */
function sendToDen(m: MonsterState, ctx: SimContext): MonsterState {
  return {
    ...m,
    pos: { kind: "junction", junctionId: ctx.maze.den },
    plan: [],
    last: null,
    mode: "normal",
    charging: false,
    released: false,
    frightenOnRelease: false,
    denWait: ticks(ctx.config, ctx.config.seconds.denWait),
  };
}

/**
 * Catches the frightened monster at `index`: adds the next chain value, advances the chain and
 * sends that monster alone to the Den. The shared Frightened_Timer is not touched.
 */
export function catchFrightened(state: GameState, index: number, ctx: SimContext): CatchResult {
  const value = chainValue(state.chain, ctx);
  const caught = state.monsters[index];
  if (caught === undefined) return { state, effects: [] };
  return {
    state: {
      ...state,
      score: state.score + value,
      chain: state.chain + 1,
      monsters: state.monsters.map((m, i) => (i === index ? sendToDen(m, ctx) : m)),
    },
    effects: [{ kind: "catch", monster: caught.name, value }],
  };
}

/** The catch pass of one playing Tick, after every monster has moved. */
export function resolveCatches(state: GameState, ctx: SimContext): CatchResult {
  const inRange: number[] = [];
  state.monsters.forEach((m, i) => {
    if (m.released && isCatch(ctx.index, state.woody.pos, m.pos, ctx.config.catchRadius)) inRange.push(i);
  });
  const frightened = inRange.filter((i) => state.monsters[i]?.mode === "frightened");
  if (frightened.length > 0) {
    let current = state;
    const effects: Effect[] = [];
    for (const i of frightened) {
      const r = catchFrightened(current, i, ctx);
      current = r.state;
      effects.push(...r.effects);
    }
    return { state: current, effects };
  }
  if (inRange.length > 0) return { state: loseLife(state, ctx), effects: [] };
  return { state, effects: [] };
}
