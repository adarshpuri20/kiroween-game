// Woody's movement for one Tick: carry-over across Junctions, Power_Up take,
// Treat sweep and Dead_End stop. Pure; never mutates its inputs.
import { headingAt } from "../../planner/geometry";
import { isPortalIncidence } from "../../planner/maze-index";
import type { Incidence } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { Dir } from "./events";
import { dirVector } from "./events";
import type { SimContext, WoodyState } from "./state";
import { chooseOutgoing } from "./turn";

export type WoodyInput = {
  woody: WoodyState;
  input: Dir | null; // Input_Buffer
  treatsEaten: readonly boolean[];
  powerUpsTaken: readonly boolean[];
};

export type WoodyAdvance = {
  woody: WoodyState;
  input: Dir | null; // null when the buffered press was used at a Junction
  treatsEaten: readonly boolean[]; // same array when nothing changed
  powerUpsTaken: readonly boolean[]; // same array when nothing changed
  treatsCollected: number;
  scoreGain: number;
  travelled: number; // path distance moved this Tick, in metres
  tookPowerUp: boolean;
};

/** Hard stop for the loop; each pass consumes a whole Corridor, so this is never reached on a real Maze. */
const MAX_PASSES = 10000;

/** Index in `treats` of the first entry with distance >= `lo`, by binary search. */
function lowerBound(treats: readonly number[], distanceOf: (i: number) => number, lo: number): number {
  let a = 0;
  let b = treats.length;
  while (a < b) {
    const mid = (a + b) >>> 1;
    if (distanceOf(treats[mid] ?? 0) < lo) a = mid + 1;
    else b = mid;
  }
  return a;
}

/** Treat indexes on `corridorId` whose distance lies in the closed interval [lo, hi]. */
export function treatsInInterval(ctx: SimContext, corridorId: string, lo: number, hi: number): number[] {
  const list = ctx.index.treatsByCorridor.get(corridorId);
  if (list === undefined) return [];
  const distanceOf = (i: number): number => ctx.maze.treats[i]?.distance ?? 0;
  const found: number[] = [];
  for (let k = lowerBound(list, distanceOf, lo); k < list.length; k++) {
    const idx = list[k] ?? 0;
    if (distanceOf(idx) > hi) break;
    found.push(idx);
  }
  return found;
}

export function advanceWoody(s: WoodyInput, ctx: SimContext, budget: number): WoodyAdvance {
  const { index, config } = ctx;
  const toleranceCos = Math.cos((config.turnToleranceDeg * Math.PI) / 180);

  let woody = s.woody;
  let input = s.input;
  let eaten = s.treatsEaten;
  let taken = s.powerUpsTaken;
  let eatenCopied = false;
  let takenCopied = false;
  let treatsCollected = 0;
  let powerUpsCollected = 0;
  let travelled = 0;
  let left = budget;
  let justWrapped = false; // local to this pass loop; a wrap always continues into the next pass

  const sweep = (corridorId: string, a: number, b: number): void => {
    for (const idx of treatsInInterval(ctx, corridorId, Math.min(a, b), Math.max(a, b))) {
      if (eaten[idx] === true) continue;
      if (!eatenCopied) {
        eaten = eaten.slice();
        eatenCopied = true;
      }
      (eaten as boolean[])[idx] = true;
      treatsCollected += 1;
    }
  };

  const takePowerUp = (junctionId: number): void => {
    const idx = index.powerUpAt.get(junctionId);
    if (idx === undefined || taken[idx] === true) return;
    if (!takenCopied) {
      taken = taken.slice();
      takenCopied = true;
    }
    (taken as boolean[])[idx] = true;
    powerUpsCollected += 1;
  };

  const corridorPos = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });

  for (let pass = 0; pass < MAX_PASSES && left > 0; pass++) {
    if (woody.pos.kind === "junction") {
      const junctionId = woody.pos.junctionId;
      takePowerUp(junctionId);
      // Right after a wrap, a press made before it must not take Woody back through the portal he came out of
      // (criterion 2.18): the arrival portal Incidence is not offered at this Junction.
      const all = index.incident.get(junctionId) ?? [];
      const offered = justWrapped
        ? all.filter((i) => woody.arrivedBy === null || i.corridorId !== woody.arrivedBy.corridorId || i.end !== woody.arrivedBy.end)
        : all;
      justWrapped = false;
      const choice = chooseOutgoing(
        offered,
        input === null ? null : dirVector(input),
        woody.heading,
        woody.arrivedBy,
        toleranceCos,
      );
      const stoppedAtStart = woody.heading.x === 0 && woody.heading.y === 0;
      if (choice === null || (stoppedAtStart && !choice.usedPressed)) break; // stopped; leftover discarded
      const inc: Incidence = choice.incidence;
      if (choice.usedPressed) input = null;
      if (isPortalIncidence(inc)) {
        // Wrap: land on the partner junction in the same pass, no budget spent, never on a virtual corridor.
        const partnerEnd = inc.end === "start" ? "end" : "start";
        const partner = (index.incident.get(inc.other) ?? []).find(
          (p) => p.corridorId === inc.corridorId && p.end === partnerEnd,
        );
        if (partner === undefined) break;
        woody = {
          pos: { kind: "junction", junctionId: inc.other },
          dir: woody.dir,
          heading: { x: -partner.heading.x, y: -partner.heading.y }, // inward from the partner's side
          arrivedBy: { corridorId: inc.corridorId, end: partnerEnd },
          trail: woody.trail,
        };
        justWrapped = true;
        continue;
      }
      const entersAtStart = inc.end === "start";
      woody = {
        pos: corridorPos(inc.corridorId, entersAtStart ? 0 : inc.length),
        dir: entersAtStart ? 1 : -1,
        heading: inc.heading,
        arrivedBy: null,
        trail: woody.trail,
      };
      continue;
    }

    const { corridorId, distance } = woody.pos;
    const ic = index.corridors.get(corridorId);
    if (ic === undefined) break;
    const corridor = ic.corridor;
    const dir = woody.dir;
    const remaining = dir > 0 ? corridor.length - distance : distance;

    if (left < remaining) {
      const next = distance + dir * left;
      sweep(corridorId, distance, next);
      travelled += left;
      left = 0;
      woody = { ...woody, pos: corridorPos(corridorId, next), heading: headingAt(corridor, next, dir) };
      break;
    }

    const endDistance = dir > 0 ? corridor.length : 0;
    sweep(corridorId, distance, endDistance);
    travelled += remaining;
    left -= remaining;
    const junctionId = dir > 0 ? corridor.to : corridor.from;
    takePowerUp(junctionId);
    woody = {
      pos: { kind: "junction", junctionId },
      dir,
      heading: headingAt(corridor, endDistance, dir),
      arrivedBy: { corridorId, end: dir > 0 ? "end" : "start" },
      trail: woody.trail,
    };
  }

  return {
    woody,
    input,
    treatsEaten: eaten,
    powerUpsTaken: taken,
    treatsCollected,
    scoreGain: treatsCollected * config.points.treat + powerUpsCollected * config.points.powerUp,
    travelled,
    tookPowerUp: powerUpsCollected > 0,
  };
}
