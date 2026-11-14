// Drac, the Interceptor: heads for where Woody is going.
import type { MazeIndex } from "./maze-index";
import type { MonsterView, PersonalityTarget, WorldSnapshot } from "./monster-types";
import type { PlannerError, Result } from "./types";
import { lookAheadTarget } from "./woody-ahead";

/**
 * Zero Heading: Woody's Position. Otherwise Woody's next Junction when it is at most
 * `params.lookAhead` away, else the Position `lookAhead` metres ahead of him.
 * An `invalid-snapshot` error when Woody's Position does not resolve in `index`.
 */
export function dracTarget(
  index: MazeIndex,
  _self: MonsterView,
  world: WorldSnapshot,
): Result<PersonalityTarget, PlannerError> {
  const { woody, params } = world;
  const zeroHeading = woody.heading.x === 0 && woody.heading.y === 0;
  const ahead = lookAheadTarget(index, woody, params.lookAhead);
  if (ahead === null) {
    return { ok: false, error: { kind: "invalid-snapshot", reason: "unknown Woody position" } };
  }
  const target = zeroHeading ? woody.pos : ahead.target;
  return {
    ok: true,
    value: { target, intentKind: "cutting", charging: false, labelJunction: ahead.anchor },
  };
}
