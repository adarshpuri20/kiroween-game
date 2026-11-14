// Monster planner types. Pure type definitions plus two constant tables.
import type { Plan, Position, Traversal, Vec } from "./types";

export type MonsterName = "wolfy" | "drac" | "mummie" | "franky";
export const MONSTER_ORDER: readonly MonsterName[] = ["wolfy", "drac", "mummie", "franky"];
export type Personality = "scentTracker" | "interceptor" | "ambusher" | "wandererCharger";
export const PERSONALITY_OF: Record<MonsterName, Personality> = {
  wolfy: "scentTracker",
  drac: "interceptor",
  mummie: "ambusher",
  franky: "wandererCharger",
};

export type PlannerParams = {
  chargeRange: number; // metres, default 120
  chargeStopRange: number; // metres, default 180 = 1.5 x chargeRange (hysteresis)
  lookAhead: number; // metres, default 60 (Drac)
  trailReach: number; // metres, default 8: a trail point within this path length counts as reached (Wolfy)
  wanderEpochBeats: number; // default 6
};

export type MonsterView = {
  name: MonsterName;
  pos: Position; // for the monster being planned: its predicted start
  mode: "normal" | "frightened";
  charging: boolean; // Franky only; false for the others
  last: Traversal | null;
  released: boolean;
};

export type WorldSnapshot = {
  neighbourhoodId: string;
  seed: number;
  beatIndex: number;
  woody: { pos: Position; dir: 1 | -1; heading: Vec };
  trail: readonly Position[]; // oldest first
  monsters: readonly MonsterView[]; // all four, in MONSTER_ORDER
  params: PlannerParams;
};

export type IntentKind = "following" | "cutting" | "blocking" | "wandering" | "charging" | "fleeing";

export type MonsterPlan = {
  plan: Plan;
  destination: Position;
  mode: "normal" | "frightened"; // the mode the plan was made for
  charging: boolean;
  intentKind: IntentKind;
  intent: string; // at most 40 characters
};

/** What a Personality module returns: where to go, and what to say about it. */
export type PersonalityTarget = {
  target: Position;
  intentKind: IntentKind;
  charging: boolean;
  labelJunction?: number | null; // Junction whose label names the target; default: the target Junction
};

export type LabelLookup = ReadonlyMap<number, string>; // Junction_ID -> label
