// Pure round preparation for app.ts: picks the selected Stage, resolves and builds its maze, and makes everything a
// round needs except the renderer. Split out to keep app.ts under the size limit.
import type { LabelLookup } from "../planner";
import { buildMazeIndex, PORTALS_IN_GAME_PLANS } from "../planner/maze-index";
import { safeNamesText } from "./app-helpers";
import { DEFAULT_CONFIG, type GameConfig } from "./config";
import type { RendererOptions } from "./render/renderer";
import type { SimContext } from "./sim/state";
import { buildStageLabels } from "./stage-labels";
import { gridYawDeg } from "./sim/grid-yaw";
import { buildStageMaze, resolveStage, type StageEntry } from "./stages";
import { stageOptions } from "./ui/shell-model";

export type PreparedRound = {
  ctx: SimContext;
  stageId: string;
  shortName: string;
  seed: number;
  options: RendererOptions;
  labels: LabelLookup;
};

/** The round for the selected Stage, or the message to show on the start screen. */
export function prepareRound(
  registry: readonly StageEntry[], selectedStageId: string, reduceMotion: () => boolean,
  steering: GameConfig["steering"] = DEFAULT_CONFIG.steering,
): { ok: true; value: PreparedRound } | { ok: false; message: string } {
  const list = stageOptions(registry, selectedStageId);
  const entry = registry[Math.max(0, list.findIndex((o) => o.selected))];
  if (!entry) return { ok: false, message: "No neighbourhood is available" };
  const resolved = resolveStage(entry);
  if (!resolved.ok) return { ok: false, message: resolved.error.message };
  const built = buildStageMaze(resolved.value.preset);
  if (!built.ok) return { ok: false, message: built.error.message };
  const maze = built.value;
  const labels = buildStageLabels(maze, safeNamesText(entry));
  const index = buildMazeIndex(maze, { portals: PORTALS_IN_GAME_PLANS }); // 8.11 flips the flag
  const config: GameConfig = { ...DEFAULT_CONFIG, steering, gridYawDeg: gridYawDeg(maze) }; // fixed for the whole round (1.4)
  const ctx: SimContext = { maze, index, config };
  const options: RendererOptions = { maze, index, config, stageName: entry.displayName, reduceMotion };
  return {
    ok: true,
    value: { ctx, stageId: resolved.value.stageId, shortName: resolved.value.preset.shortName, seed: maze.seed, options, labels },
  };
}
