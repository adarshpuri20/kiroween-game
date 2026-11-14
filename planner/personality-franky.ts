// Franky, the Wanderer_Charger: wanders to a seeded Junction, charges when Woody is close.
import type { MazeIndex } from "./maze-index";
import type { MonsterView, PersonalityTarget, WorldSnapshot } from "./monster-types";
import { pathLength } from "./path-length";
import { hashSeed, mulberry32, nameCode } from "./prng";
import type { PlannerError, Position, Result } from "./types";

const MAX_WANDER_DRAWS = 8;

/**
 * The wander Junction for the epoch `floor(beatIndex / wanderEpochBeats)`. It depends only on
 * the Maze, the seed, the epoch and Franky's own Position (draws that equal his current
 * Junction or are unreachable are skipped), never on Woody.
 */
export function wanderTarget(index: MazeIndex, self: MonsterView, world: WorldSnapshot): Position | null {
  const ids = [...index.junctions.keys()].sort((a, b) => a - b);
  if (ids.length === 0) return null;
  const epochLength = Math.max(1, Math.floor(world.params.wanderEpochBeats));
  const epoch = Math.floor(world.beatIndex / epochLength);
  const next = mulberry32(hashSeed(world.seed, epoch, nameCode("franky")));
  const here = self.pos.kind === "junction" ? self.pos.junctionId : null;
  let last: Position = { kind: "junction", junctionId: ids[0] as number };
  for (let i = 0; i < MAX_WANDER_DRAWS; i++) {
    const id = ids[Math.floor(next() * ids.length)] as number;
    const candidate: Position = { kind: "junction", junctionId: id };
    last = candidate;
    if (id === here) continue;
    if (!pathLength(index, self.pos, candidate).ok) continue;
    return candidate;
  }
  return last;
}

/**
 * Charges (target Woody) when D <= chargeRange, or when already charging and
 * D <= chargeStopRange. Otherwise wanders.
 */
export function frankyTarget(
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
): Result<PersonalityTarget, PlannerError> {
  const d = pathLength(index, self.pos, world.woody.pos);
  if (!d.ok) return d;
  const { chargeRange, chargeStopRange } = world.params;
  const charge = d.value <= chargeRange || (self.charging && d.value <= chargeStopRange);
  if (charge) {
    return { ok: true, value: { target: world.woody.pos, intentKind: "charging", charging: true } };
  }
  const target = wanderTarget(index, self, world) ?? world.woody.pos;
  return { ok: true, value: { target, intentKind: "wandering", charging: false } };
}
