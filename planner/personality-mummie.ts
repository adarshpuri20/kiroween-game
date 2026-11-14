// Mummie, the Ambusher: heads for the Junction next to Woody's next Junction that is farthest from the other monsters.
import { distancesFrom } from "./distances";
import type { MazeIndex } from "./maze-index";
import type { MonsterView, PersonalityTarget, WorldSnapshot } from "./monster-types";
import type { PlannerError, Result } from "./types";
import { nextJunctionAhead } from "./woody-ahead";

/** The Junction Woody travels away from, or null when he stands on a Junction. */
function cameFrom(index: MazeIndex, woody: WorldSnapshot["woody"]): number | null {
  if (woody.pos.kind === "junction") return null;
  const ic = index.corridors.get(woody.pos.corridorId);
  if (!ic) return null;
  return woody.dir === 1 ? ic.corridor.from : ic.corridor.to;
}

/**
 * Target for Mummie in normal mode. Candidates are the Junctions adjacent to Woody's next
 * Junction N, except the one Woody comes from (and N itself). Score is the Path_Length to the
 * nearest other released monster; greatest wins, smaller Junction_ID on ties. No candidate: N.
 */
export function planMummieTarget(
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
): Result<PersonalityTarget, PlannerError> {
  const ahead = nextJunctionAhead(index, world.woody);
  if (!ahead) {
    return { ok: false, error: { kind: "invalid-snapshot", reason: "unknown Woody position" } };
  }
  const n = ahead.junctionId;
  const blocking = (junctionId: number): Result<PersonalityTarget, PlannerError> => ({
    ok: true,
    value: { target: { kind: "junction", junctionId }, intentKind: "blocking", charging: false },
  });

  const from = cameFrom(index, world.woody);
  const candidates = new Set<number>();
  for (const inc of index.incident.get(n) ?? []) {
    if (inc.other !== n && inc.other !== from) candidates.add(inc.other);
  }
  if (candidates.size === 0) return blocking(n);

  const others = world.monsters.filter((m) => m.name !== self.name && m.released);
  const runs: ReadonlyMap<number, number>[] = [];
  for (const m of others) {
    const d = distancesFrom(index, m.pos);
    if (!d.ok) return d;
    runs.push(d.value);
  }

  let best = -1;
  let bestScore = -Infinity;
  for (const c of [...candidates].sort((a, b) => a - b)) {
    let score = Infinity;
    for (const r of runs) score = Math.min(score, r.get(c) ?? Infinity);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return blocking(best);
}
