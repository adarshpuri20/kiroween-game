// Shared setup for the street-names parity tests: the Game's Gaslamp wiring and the MCP server's
// Gaslamp preset, plus helpers to plan the same snapshot on both sides.
import { readFileSync } from "node:fs";
import { DEFAULT_CONFIG } from "../../game/config";
import { buildStageLabels } from "../../game/stage-labels";
import { buildStageMaze, resolveStage, STAGE_REGISTRY } from "../../game/stages";
import type { StageEntry } from "../../game/stages";
import { createPresetSource } from "../../mcp-server/presets";
import type { LoadedPreset } from "../../mcp-server/presets";
import { planMove } from "../../mcp-server/tools";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, PORTALS_IN_GAME_PLANS } from "../../planner/maze-index";
import type { MazeIndex } from "../../planner/maze-index";
import { MONSTER_ORDER, PERSONALITY_OF } from "../../planner/monster-types";
import type { LabelLookup, MonsterName, MonsterPlan, WorldSnapshot } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";
import type { Position } from "../../planner/types";
import { heldMonsters, worldAt } from "./monsters";

export const FALLBACK = "the next junction";

export type Setup = {
  entry: StageEntry;
  stageId: string;
  maze: Maze;
  index: MazeIndex;
  gameLabels: LabelLookup;
  server: LoadedPreset;
  junctionIds: number[];
};

const presets = createPresetSource();
export const NAMES_PATH = new URL("../../maze/presets/gaslamp.names.json", import.meta.url);

function build(): Setup | null {
  const entry = STAGE_REGISTRY[0];
  if (!entry) return null;
  const resolved = resolveStage(entry);
  if (!resolved.ok) return null;
  const built = buildStageMaze(resolved.value.preset);
  if (!built.ok) return null;
  const maze = built.value;
  const server = presets.get(resolved.value.stageId);
  if (!server) return null;
  return {
    entry,
    stageId: resolved.value.stageId,
    maze,
    index: buildMazeIndex(maze, { portals: PORTALS_IN_GAME_PLANS }), // same setting as game/app.ts
    gameLabels: buildStageLabels(maze, entry.loadNamesText?.() ?? ""),
    server,
    junctionIds: maze.junctions.map((j) => j.id).sort((a, b) => a - b),
  };
}

export const setup: Setup | null = build();
export const setupAvailable = setup !== null;

export function namesFromDisk(): string {
  return readFileSync(NAMES_PATH, "utf8");
}

/** Distinct trimmed street names in the names file. */
export function streetNames(): string[] {
  const parsed = JSON.parse(namesFromDisk()) as { ways: { name: string }[] };
  return [...new Set(parsed.ways.map((w) => w.name.trim()).filter((n) => n !== ""))];
}

export type Case = { world: WorldSnapshot; name: MonsterName };

/** A World_Snapshot with Woody and all four released monsters placed at the given Positions. */
export function snapshotAtPositions(woody: Position, monster: Position): WorldSnapshot {
  const monsters = heldMonsters(monster).map((m) => ({ ...m, released: true }));
  const world = worldAt(woody, { seed: DEFAULT_CONFIG.seed, planner: DEFAULT_CONFIG.planner }, monsters);
  return { ...world, neighbourhoodId: setup?.maze.neighbourhoodId ?? "" };
}

export function snapshotAt(woodyId: number, monsterId: number): WorldSnapshot {
  return snapshotAtPositions({ kind: "junction", junctionId: woodyId }, { kind: "junction", junctionId: monsterId });
}

export function localPlan(c: Case, labels: LabelLookup | undefined): MonsterPlan {
  const self = c.world.monsters.find((m) => m.name === c.name)!;
  const r = planMonster(PERSONALITY_OF[c.name], setup!.index, self, c.world, labels);
  if (!r.ok) throw new Error(`local plan failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

export function serverPlan(c: Case): MonsterPlan {
  const self = c.world.monsters.find((m) => m.name === c.name)!;
  const input = JSON.parse(JSON.stringify({ monster: c.name, snapshot: c.world, self })) as Record<string, unknown>;
  const r = planMove(input, { presets });
  if (r.isError) throw new Error(`server plan failed: ${r.content[0]?.text ?? ""}`);
  return JSON.parse(r.content[0]?.text ?? "") as MonsterPlan;
}

export { presets };

/** First (Woody, monster) placement, in junction id order, whose server Intent names a street. */
export function findNamedCase(): Case | null {
  const start = setup!.junctionIds[0] ?? 0;
  for (const woodyId of setup!.junctionIds) {
    for (const name of MONSTER_ORDER) {
      const c: Case = { world: snapshotAt(woodyId, start), name };
      if (!serverPlan(c).intent.includes(FALLBACK)) return c;
    }
  }
  return null;
}
