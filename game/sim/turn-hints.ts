// Turn_Hints (play-feel Requirement 4): which arrow takes which street at the junction ahead. Render-only data, made
// with the same junction choice the Simulation uses (`chooseAtJunction`, also called by advanceWoody), so a hint can
// never disagree with what the key does. Pure: no time, no randomness, no DOM; never mutates its inputs.
import { interpolate } from "../../planner/geometry";
import type { Incidence } from "../../planner/maze-index";
import type { Vec } from "../../planner/types";
import type { Arrow } from "./compass";
import { dirVector, type Dir } from "./events";
import type { GameState, SimContext } from "./state";
import { chooseOutgoing, type Arrival, type TurnChoice } from "./turn";
import { chooseInWoodyFrame } from "./woody-frame";

/** Metres down each street from the junction where its hint is drawn (at most half the street). */
export const HINT_OFFSET_M = 4;

export type TurnHint = { incidence: Incidence; arrows: Arrow[]; at: Vec };
export type HintModel = { junctionId: number; hints: TurnHint[]; buffered: Arrow | null };

const ARROW_ORDER: readonly Arrow[] = ["up", "down", "left", "right"];

/** The street Woody leaves `junctionId` by, exactly as advanceWoody chooses it. */
export function chooseAtJunction(
  ctx: SimContext, junctionId: number, pressed: Vec | null, heading: Vec, arrivedBy: Arrival | null,
): TurnChoice | null {
  const { config, index } = ctx;
  const toleranceCos = Math.cos((config.turnToleranceDeg * Math.PI) / 180);
  const choose = config.steering === "woody" ? chooseInWoodyFrame : chooseOutgoing;
  return choose(
    index.incident.get(junctionId) ?? [],
    pressed,
    heading,
    arrivedBy,
    toleranceCos,
    config.compassNorthScale as number, // chooseInWoodyFrame needs a number; null only in the old angle-rule mode
    config.gridYawDeg,
  );
}

/** Hints for the junction ahead, or null when Woody is not on a street within `config.turnHintDistance` of one. */
export function turnHints(state: GameState, ctx: SimContext): HintModel | null {
  const { woody } = state;
  if (woody.pos.kind !== "corridor") return null;
  const ic = ctx.index.corridors.get(woody.pos.corridorId);
  if (ic === undefined) return null;
  const corridor = ic.corridor;
  const ahead = woody.dir > 0 ? corridor.length - woody.pos.distance : woody.pos.distance;
  if (!(ahead <= ctx.config.turnHintDistance)) return null;

  const junctionId = woody.dir > 0 ? corridor.to : corridor.from;
  const arrivedBy: Arrival = { corridorId: corridor.id, end: woody.dir > 0 ? "end" : "start" };
  const incidences = ctx.index.incident.get(junctionId) ?? [];
  const arrival = incidences.find((i) => i.corridorId === arrivedBy.corridorId && i.end === arrivedBy.end);
  // The heading Woody will have on arrival: straight into the junction along the street he is on.
  const heading = arrival ? { x: -arrival.heading.x, y: -arrival.heading.y } : woody.heading;

  const straight = chooseAtJunction(ctx, junctionId, null, heading, arrivedBy)?.incidence ?? null;
  const byStreet = new Map<Incidence, Arrow[]>();
  for (const arrow of ARROW_ORDER) {
    const choice = chooseAtJunction(ctx, junctionId, dirVector(arrow as Dir), heading, arrivedBy);
    if (choice === null || !choice.usedPressed) continue;
    const inc = choice.incidence;
    if (inc === straight || inc === arrival) continue; // only turns are hinted
    byStreet.set(inc, [...(byStreet.get(inc) ?? []), arrow]);
  }

  const hints: TurnHint[] = [];
  for (const inc of incidences) {
    const arrows = byStreet.get(inc);
    if (arrows === undefined) continue;
    hints.push({ incidence: inc, arrows, at: hintPoint(ctx, junctionId, inc) });
  }
  const buffered = state.input !== null && hints.some((h) => h.arrows.includes(state.input as Arrow)) ? (state.input as Arrow) : null;
  return { junctionId, hints, buffered };
}

/**
 * A point HINT_OFFSET_M (at most half the street) down `inc` from its junction. A portal street has no corridor in the
 * index, so its hint goes HINT_OFFSET_M from the junction along the street's heading.
 */
export function hintPoint(ctx: SimContext, junctionId: number, inc: Incidence): Vec {
  const ic = ctx.index.corridors.get(inc.corridorId);
  if (ic === undefined) {
    const j = ctx.maze.junctions.find((x) => x.id === junctionId);
    const x = j?.x ?? 0;
    const y = j?.y ?? 0;
    return { x: x + HINT_OFFSET_M * inc.heading.x, y: y + HINT_OFFSET_M * inc.heading.y };
  }
  const total = ic.cum[ic.cum.length - 1] ?? 0;
  const d = Math.min(HINT_OFFSET_M, total / 2);
  return interpolate(ic.corridor.polyline, ic.cum, inc.end === "start" ? d : total - d);
}
