// Cached preset loading for the MCP server. Node-only: reads files through maze/node.ts.
// Nothing here reads a clock, the network or Math.random.
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Maze } from "../maze/types";
import { buildMazeFromFile, readPresetText } from "../maze/node";
import { buildMazeIndex } from "../planner/maze-index";
import type { MazeIndex } from "../planner/maze-index";
import { buildJunctionLabels } from "../planner/labels-build";
import type { NamedWay } from "../planner/labels-build";
import type { LabelLookup } from "../planner/monster-types";

/** The seed of every Stage Maze, the same value as `STAGE_SEED` in game/stages.ts. */
export const PRESET_SEED = 0;

const SHORT_NAME_PATTERN = /^[a-z0-9-]{1,32}$/;

export type LoadedPreset = {
  readonly id: string;
  readonly maze: Maze;
  readonly index: MazeIndex;
  readonly labels: LabelLookup;
  readonly streetNames: readonly string[]; // distinct, sorted
};

/** Looks up a built preset by Neighbourhood_ID. Returns null for an unknown ID; never throws. */
export type PresetSource = { get(neighbourhoodId: string): LoadedPreset | null };

/** Builds a LoadedPreset from a Maze and its named ways. Pure. */
export function makeLoadedPreset(maze: Maze, ways: readonly NamedWay[]): LoadedPreset {
  const names = new Set<string>();
  for (const w of ways) {
    const n = w.name.trim();
    if (n !== "") names.add(n);
  }
  return {
    id: maze.neighbourhoodId,
    maze,
    index: buildMazeIndex(maze),
    labels: buildJunctionLabels(maze, ways),
    streetNames: [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  };
}

/** A source over fixed Mazes (tests and synthetic data). */
export function staticPresetSource(items: readonly { maze: Maze; ways?: readonly NamedWay[] }[]): PresetSource {
  const byId = new Map<string, LoadedPreset>();
  for (const it of items) byId.set(it.maze.neighbourhoodId, makeLoadedPreset(it.maze, it.ways ?? []));
  return { get: (id) => byId.get(id) ?? null };
}

function isPoint(p: unknown): p is [number, number] {
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/** Reads `<id>.names.json`; a missing or malformed file gives no named ways. */
function readNamedWays(path: string): NamedWay[] {
  const text = readPresetText(path);
  if (!text.ok) return [];
  try {
    const json = JSON.parse(text.value) as { ways?: unknown };
    if (!Array.isArray(json.ways)) return [];
    const out: NamedWay[] = [];
    for (const w of json.ways as unknown[]) {
      const rec = w as { name?: unknown; points?: unknown } | null;
      if (rec === null || typeof rec !== "object" || typeof rec.name !== "string") continue;
      if (!Array.isArray(rec.points)) continue;
      out.push({ name: rec.name, points: rec.points.filter(isPoint) });
    }
    return out;
  } catch {
    return [];
  }
}

export const DEFAULT_PRESET_DIR = fileURLToPath(new URL("../maze/presets/", import.meta.url));

/**
 * Loads cached presets from `dir` on first use and caches the built index and labels.
 * The Neighbourhood_ID is `<shortName>:<bbox>`; only a safe short name reaches the file system.
 */
export function createPresetSource(dir: string = DEFAULT_PRESET_DIR): PresetSource {
  const cache = new Map<string, LoadedPreset>();
  return {
    get(neighbourhoodId: string): LoadedPreset | null {
      const cached = cache.get(neighbourhoodId);
      if (cached) return cached;
      const shortName = neighbourhoodId.split(":")[0] ?? "";
      if (!SHORT_NAME_PATTERN.test(shortName)) return null;
      const built = buildMazeFromFile(join(dir, `${shortName}.json`), PRESET_SEED);
      if (!built.ok || built.value.neighbourhoodId !== neighbourhoodId) return null;
      const loaded = makeLoadedPreset(built.value, readNamedWays(join(dir, `${shortName}.names.json`)));
      cache.set(neighbourhoodId, loaded);
      return loaded;
    },
  };
}
