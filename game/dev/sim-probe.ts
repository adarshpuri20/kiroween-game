// Dev-only sim probe (task 6.4, criterion 2.19): pure helpers behind `window.__simProbe()`.
// Read-only: nothing here writes to the state, the maze or the index, and nothing feeds back into the sim.
// Reached only through game/dev/dev-aids.ts, which main.ts loads by a dynamic import() behind `import.meta.env.DEV`.
import type { Dir } from "../sim/events";
import type { GameState, SimContext } from "../sim/state";
import type { Portal, EndCap } from "../../maze/types";
import type { Position } from "../../planner/types";

/** Marker string for the production-exclusion test. */
export const SIM_PROBE_MARKER = "__simProbe";

export type WrapEvent = { from: number; to: number; tick: number };

export type SimProbe = {
  tick: number;
  screen: GameState["screen"];
  woody: {
    at: { kind: "junction"; junctionId: number } | { kind: "corridor"; corridorId: string; distance: number };
    heading: { x: number; y: number };
    input: Dir | null;
  };
  score: number;
  treats: { eaten: number; total: number };
  /** Uneaten treats on Woody's corridor, or on the real corridors at his junction. `ids` are indexes into maze.treats. */
  treatsHere: { source: "corridor" | "junction"; corridorIds: string[]; ids: number[] };
  portals: Portal[];
  endCaps: EndCap[];
  lastWrap: WrapEvent | null;
};

const touches = (ctx: SimContext, pos: Position, junctionId: number): boolean => {
  if (pos.kind === "junction") return pos.junctionId === junctionId;
  const c = ctx.index.corridors.get(pos.corridorId)?.corridor;
  return c !== undefined && (c.from === junctionId || c.to === junctionId);
};

/** The portal crossing between two consecutive ticks, or null. Derived from Woody's positions only. */
export function detectWrap(ctx: SimContext, prev: GameState, next: GameState): WrapEvent | null {
  if (prev.resetEpoch !== next.resetEpoch || next.tick <= prev.tick) return null;
  const a = prev.woody.pos;
  const b = next.woody.pos;
  for (const p of ctx.maze.portals ?? []) {
    for (const [from, to] of [[p.from, p.to], [p.to, p.from]] as const) {
      if (touches(ctx, a, from) && !touches(ctx, a, to) && touches(ctx, b, to) && !touches(ctx, b, from)) {
        return { from, to, tick: next.tick };
      }
    }
  }
  return null;
}

function treatsHere(ctx: SimContext, state: GameState): SimProbe["treatsHere"] {
  const pos = state.woody.pos;
  const source = pos.kind === "corridor" ? "corridor" : "junction";
  const corridorIds =
    pos.kind === "corridor"
      ? [pos.corridorId]
      : [...new Set((ctx.index.incident.get(pos.junctionId) ?? []).map((i) => i.corridorId))]
          .filter((id) => ctx.index.corridors.has(id))
          .sort();
  const ids: number[] = [];
  for (const id of corridorIds) {
    for (const t of ctx.index.treatsByCorridor.get(id) ?? []) if (state.treatsEaten[t] !== true) ids.push(t);
  }
  return { source, corridorIds, ids };
}

/** Builds the JSON-safe probe result. Copies what it returns, so callers cannot reach the live state. */
export function buildProbe(ctx: SimContext, state: GameState, lastWrap: WrapEvent | null): SimProbe {
  const pos = state.woody.pos;
  const total = state.treatsEaten.length;
  return {
    tick: state.tick,
    screen: state.screen,
    woody: {
      at: pos.kind === "junction" ? { kind: "junction", junctionId: pos.junctionId } : { kind: "corridor", corridorId: pos.corridorId, distance: pos.distance },
      heading: { x: state.woody.heading.x, y: state.woody.heading.y },
      input: state.input,
    },
    score: state.score,
    treats: { eaten: total - state.treatsLeft, total },
    treatsHere: treatsHere(ctx, state),
    portals: (ctx.maze.portals ?? []).map((p) => ({ ...p })),
    endCaps: (ctx.maze.endCaps ?? []).map((e) => ({ ...e })),
    lastWrap: lastWrap === null ? null : { ...lastWrap },
  };
}
