// MCP tool definitions: zod input schemas and pure handlers. No transport, no clock, no Math.random.
import { z } from "zod";
import { MONSTER_ORDER, PERSONALITY_OF } from "../planner/monster-types";
import type { MonsterName, MonsterView, WorldSnapshot } from "../planner/monster-types";
import { planMonster } from "../planner/plan-monster";
import type { PresetSource } from "./presets";

export type ToolResult = {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type ToolDeps = { presets: PresetSource };

const finite = z.number();
const vec = z.object({ x: finite, y: finite });
const position = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("junction"), junctionId: z.number().int() }),
  z.object({ kind: z.literal("corridor"), corridorId: z.string(), distance: finite }),
]);
const traversal = z.object({
  corridorId: z.string(),
  fromDistance: finite,
  toDistance: finite,
  fromJunction: z.number().int().nullable(),
  toJunction: z.number().int().nullable(),
});
const monsterNames = MONSTER_ORDER as [MonsterName, ...MonsterName[]];
const monsterView = z.object({
  name: z.enum(monsterNames),
  pos: position,
  mode: z.enum(["normal", "frightened"]),
  charging: z.boolean(),
  last: traversal.nullable(),
  released: z.boolean(),
});
const params = z.object({
  chargeRange: finite,
  chargeStopRange: finite,
  lookAhead: finite,
  trailReach: finite,
  wanderEpochBeats: finite,
});
const snapshot = z.object({
  neighbourhoodId: z.string(),
  seed: finite,
  beatIndex: finite,
  woody: z.object({ pos: position, dir: z.union([z.literal(1), z.literal(-1)]), heading: vec }),
  trail: z.array(position),
  monsters: z.array(monsterView),
  params,
});

export const listMonstersInput = z.object({});
export const planMoveInput = z.object({ monster: z.string(), snapshot, self: monsterView });
export const describeMazeInput = z.object({ neighbourhoodId: z.string() });

export const MONSTER_DESCRIPTIONS: Record<MonsterName, string> = {
  wolfy: "Werewolf that tracks the puppy's scent trail.",
  drac: "Vampire that heads for where the puppy is going.",
  mummie: "Slow mummy that cuts the puppy off at junctions.",
  franky: "Frankenstein's creature that wanders until close, then charges.",
};

function error(text: string): ToolResult {
  return { isError: true, content: [{ type: "text", text }] };
}

function ok(value: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
}

function schemaError(err: z.ZodError): ToolResult {
  const parts = err.issues.map((i) => `${i.path.length > 0 ? i.path.join(".") : "(input)"}: ${i.message}`);
  return error(`invalid input: ${parts.join("; ")}`);
}

/** Runs a handler body so that nothing it does can escape as an exception. */
function guarded(body: () => ToolResult): ToolResult {
  try {
    return body();
  } catch (e) {
    return error(`internal error: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function listMonsters(): ToolResult {
  return ok({
    monsters: MONSTER_ORDER.map((name) => ({
      name,
      personality: PERSONALITY_OF[name],
      description: MONSTER_DESCRIPTIONS[name],
    })),
  });
}

export function describeMaze(input: unknown, deps: ToolDeps): ToolResult {
  return guarded(() => {
    const parsed = describeMazeInput.safeParse(input);
    if (!parsed.success) return schemaError(parsed.error);
    const id = parsed.data.neighbourhoodId;
    const preset = deps.presets.get(id);
    if (preset === null) return error(`unknown neighbourhood: ${id}`);
    return ok({
      neighbourhoodId: preset.id,
      junctions: preset.maze.junctions.length,
      corridors: preset.maze.corridors.length,
      streetNames: [...preset.streetNames],
      portals: (preset.maze.portals ?? []).length,
      portalLinks: (preset.maze.portals ?? []).map((p) => ({ from: p.from, to: p.to })),
      generatorVersion: preset.maze.generatorVersion,
    });
  });
}

export function planMove(input: unknown, deps: ToolDeps): ToolResult {
  return guarded(() => {
    const parsed = planMoveInput.safeParse(input);
    if (!parsed.success) return schemaError(parsed.error);
    const { monster, self } = parsed.data;
    const world = parsed.data.snapshot as WorldSnapshot;
    if (!(MONSTER_ORDER as readonly string[]).includes(monster)) return error(`unknown monster: ${monster}`);
    const name = monster as MonsterName;
    const id = world.neighbourhoodId;
    const preset = deps.presets.get(id);
    if (preset === null) return error(`unknown neighbourhood: ${id}`);
    const result = planMonster(PERSONALITY_OF[name], preset.index, self as MonsterView, world, preset.labels);
    if (!result.ok) {
      return error(`planner error: ${result.error.kind} ${JSON.stringify(result.error)}`);
    }
    return ok({ ...result.value });
  });
}
