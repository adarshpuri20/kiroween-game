// planMonster: validates the snapshot, handles the frightened rule, dispatches by Personality.
import { seedsOf } from "./distances";
import { renderIntent } from "./intent";
import { labelFor } from "./labels";
import type { MazeIndex } from "./maze-index";
import { MONSTER_ORDER } from "./monster-types";
import type {
  LabelLookup,
  MonsterPlan,
  MonsterView,
  Personality,
  PersonalityTarget,
  WorldSnapshot,
} from "./monster-types";
import { dracTarget } from "./personality-drac";
import { frankyTarget } from "./personality-franky";
import { planMummieTarget } from "./personality-mummie";
import { wolfyTarget } from "./personality-wolfy";
import { planFlee } from "./plan-flee";
import { planRoute } from "./plan-route";
import type { Plan, PlannerError, Position, Result } from "./types";

function invalid(reason: string): Result<never, PlannerError> {
  return { ok: false, error: { kind: "invalid-snapshot", reason } };
}

const finite = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n);

function validatePosition(index: MazeIndex, pos: Position): Result<true, PlannerError> {
  const r = seedsOf(index, pos);
  return r.ok ? { ok: true, value: true } : r;
}

/** Checks structure and every reference. Returns the first fault found. */
function validate(index: MazeIndex, self: MonsterView, world: WorldSnapshot): Result<true, PlannerError> {
  const { woody, params } = world;
  if (!finite(world.beatIndex) || !finite(world.seed)) return invalid("beatIndex and seed must be finite numbers");
  if (woody.dir !== 1 && woody.dir !== -1) return invalid("woody.dir must be 1 or -1");
  if (!finite(woody.heading.x) || !finite(woody.heading.y)) return invalid("woody.heading must be finite");
  for (const k of ["chargeRange", "chargeStopRange", "lookAhead", "trailReach", "wanderEpochBeats"] as const) {
    if (!finite(params[k])) return invalid(`params.${k} must be a finite number`);
  }
  if (world.monsters.length !== MONSTER_ORDER.length) return invalid("monsters must list all four monsters");
  for (const name of MONSTER_ORDER) {
    if (world.monsters.filter((m) => m.name === name).length !== 1) return invalid(`monsters must include ${name} once`);
  }
  if (!MONSTER_ORDER.includes(self.name)) return invalid(`unknown monster ${String(self.name)}`);
  const checks: Position[] = [self.pos, woody.pos, ...world.trail, ...world.monsters.map((m) => m.pos)];
  for (const pos of checks) {
    const r = validatePosition(index, pos);
    if (!r.ok) return r;
  }
  return { ok: true, value: true };
}

/** Position at the end of a Plan that started at `start`. */
function endOf(plan: Plan, start: Position): Position {
  const last = plan.steps[plan.steps.length - 1];
  if (!last) return start;
  if (last.toJunction !== null) return { kind: "junction", junctionId: last.toJunction };
  return { kind: "corridor", corridorId: last.corridorId, distance: last.toDistance };
}

function personalityTarget(
  personality: Personality,
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
): Result<PersonalityTarget, PlannerError> {
  switch (personality) {
    case "scentTracker":
      return wolfyTarget(index, self, world);
    case "interceptor":
      return dracTarget(index, self, world);
    case "ambusher":
      return planMummieTarget(index, self, world);
    case "wandererCharger":
      return frankyTarget(index, self, world);
    default:
      return invalid(`unknown personality ${String(personality)}`);
  }
}

/**
 * Plans one monster's route. Pure and deterministic; never throws and never changes its inputs.
 * A frightened monster flees from Woody whatever its Personality.
 */
export function planMonster(
  personality: Personality,
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
  labels?: LabelLookup,
): Result<MonsterPlan, PlannerError> {
  const valid = validate(index, self, world);
  if (!valid.ok) return valid;

  if (self.mode === "frightened") {
    const flee = planFlee(index, self.pos, world.woody.pos, self.last);
    if (!flee.ok) return flee;
    return {
      ok: true,
      value: {
        plan: flee.value,
        destination: endOf(flee.value, self.pos),
        mode: "frightened",
        charging: false,
        intentKind: "fleeing",
        intent: renderIntent("fleeing"),
      },
    };
  }

  const t = personalityTarget(personality, index, self, world);
  if (!t.ok) return t;
  const route = planRoute(index, self.pos, t.value.target);
  if (!route.ok) return route;
  const anchor =
    t.value.labelJunction !== undefined
      ? t.value.labelJunction
      : t.value.target.kind === "junction"
        ? t.value.target.junctionId
        : null;
  return {
    ok: true,
    value: {
      plan: route.value,
      destination: t.value.target,
      mode: "normal",
      charging: t.value.charging,
      intentKind: t.value.intentKind,
      intent: renderIntent(t.value.intentKind, labelFor(labels, anchor)),
    },
  };
}
