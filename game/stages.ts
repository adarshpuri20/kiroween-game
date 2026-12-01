// Stage registry: the list of playable neighbourhoods and the preset-to-Maze step.
// Errors are values. Nothing here throws and nothing logs.

import { generateMaze, neighbourhoodId, parsePreset } from "../maze";
import type { Maze, Preset } from "../maze";

export type StageError = { kind: "stage"; message: string };
export type StageResult<T> = { ok: true; value: T } | { ok: false; error: StageError };

export type StageEntry = {
  displayName: string;
  loadPresetText: () => string;
  /** Raw street-names file text, or "" when the preset has none. */
  loadNamesText?: () => string;
};
export type ResolvedStage = { stageId: string; displayName: string; preset: Preset };

/** The seed used for every Stage Maze (Requirement 1.6). */
export const STAGE_SEED = 0;

/**
 * Every bundled street preset and street-names file, as raw text. Eager `?raw` globs, so a missing file
 * gives an empty record instead of a failed import and the page still loads. Vite only transforms literal
 * `import.meta.glob(...)` calls. Building files are excluded here; they are served as URLs (below).
 */
const PRESET_TEXTS: Record<string, unknown> = import.meta.glob(
  ["../maze/presets/*.json", "!../maze/presets/*.buildings.json", "!../maze/presets/*.names.json"],
  { query: "?raw", import: "default", eager: true },
);
const NAMES_TEXTS: Record<string, unknown> = import.meta.glob("../maze/presets/*.names.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

function textAt(record: Record<string, unknown>, path: string): string {
  const text = record[path];
  return typeof text === "string" ? text : "";
}

/** Raw preset text of a bundled Stage, or "" when the file is missing. */
export function loadPresetTextFor(shortName: string): string {
  return textAt(PRESET_TEXTS, `../maze/presets/${shortName}.json`);
}

/** Raw street-names text of a bundled Stage, or "" when it has none (labels fall back). */
export function loadNamesTextFor(shortName: string): string {
  return textAt(NAMES_TEXTS, `../maze/presets/${shortName}.names.json`);
}

/** Same as `loadNamesTextFor("gaslamp")`; kept for existing callers. */
export function loadGaslampNames(): string {
  return loadNamesTextFor("gaslamp");
}

/**
 * Building files are served as static assets (visual-city-shape 6.2, Requirements 2.1, 2.2): the `?url`
 * query makes Vite emit each file and return its URL, so the JSON never enters the JavaScript bundle.
 * The glob is eager only so the URL strings are available synchronously; the file content is not
 * loaded here. With no matching file the record is empty and no request is ever made.
 */
const BUILDINGS_GLOB: Record<string, unknown> = import.meta.glob("../maze/presets/*.buildings.json", {
  query: "?url",
  import: "default",
  eager: true,
});

/** Static asset URL of a Stage's Buildings_File, or undefined when the Stage has none. */
export function buildingsUrlFor(shortName: string): string | undefined {
  const url = BUILDINGS_GLOB[`../maze/presets/${shortName}.buildings.json`];
  return typeof url === "string" ? url : undefined;
}

/**
 * The bundled Stages in picker order. Gaslamp stays first: it is the default Stage. Each entry is a
 * cached OpenStreetMap preset in `maze/presets/` (fetched once with `npm run fetch:preset`), so the
 * game makes no map request at run time. Order and content are fixed, so Stage ids are deterministic.
 */
export const STAGE_LIST: readonly { shortName: string; displayName: string }[] = [
  { shortName: "gaslamp", displayName: "Gaslamp Quarter, San Diego" },
  { shortName: "manhattan", displayName: "Midtown Manhattan, New York" },
  { shortName: "marais", displayName: "Le Marais, Paris" },
  { shortName: "soho", displayName: "Soho, London" },
  { shortName: "shibuya", displayName: "Shibuya, Tokyo" },
  { shortName: "eixample", displayName: "Eixample, Barcelona" },
  { shortName: "venice", displayName: "San Marco, Venice" },
];

export const STAGE_REGISTRY: readonly StageEntry[] = STAGE_LIST.map(({ shortName, displayName }) => ({
  displayName,
  loadPresetText: () => loadPresetTextFor(shortName),
  loadNamesText: () => loadNamesTextFor(shortName),
}));

function stageError(message: string): { ok: false; error: StageError } {
  return { ok: false, error: { kind: "stage", message } };
}

const PRESET_CAUSES: Record<string, string> = {
  missing: "the map data is missing",
  unreadable: "the map data could not be read",
  unparseable: "the map data is not valid",
  "invalid-bbox": "the map area is invalid",
  "invalid-short-name": "the map name is invalid",
};

/** Maps a maze-core error value to a plain message that names the failure. */
function describe(error: { kind: string; cause?: unknown; junctionCount?: unknown; minJunctions?: unknown }): string {
  if (error.kind === "preset") {
    const why = typeof error.cause === "string" ? PRESET_CAUSES[error.cause] : undefined;
    return `Could not build the maze: ${why ?? "the map data is not usable"}`;
  }
  if (error.kind === "invalid-seed") return "Could not build the maze: the seed is not valid";
  if (error.kind === "maze-too-small") {
    return `Could not build the maze: the map area is too small (${String(error.junctionCount)} junctions, needs ${String(error.minJunctions)})`;
  }
  return "Could not build the maze";
}

/**
 * Resolved Stages, one per registry entry. Preset texts are fixed at build time, so the result for an entry never
 * changes; caching it stops the start screen (which lists every Stage on every frame) from re-parsing every preset.
 */
const RESOLVED = new WeakMap<StageEntry, StageResult<ResolvedStage>>();

/** Parses the entry's preset text and computes the stable Stage id, once per entry. Never throws. */
export function resolveStage(entry: StageEntry): StageResult<ResolvedStage> {
  const hit = RESOLVED.get(entry);
  if (hit) return hit;
  const result = resolveStageUncached(entry);
  RESOLVED.set(entry, result);
  return result;
}

function resolveStageUncached(entry: StageEntry): StageResult<ResolvedStage> {
  let text: string;
  try {
    text = entry.loadPresetText();
  } catch {
    return stageError(describe({ kind: "preset", cause: "unreadable" }));
  }
  if (text === "") return stageError(describe({ kind: "preset", cause: "missing" }));
  const parsed = parsePreset(text);
  if (!parsed.ok) return stageError(describe(parsed.error));
  const { preset } = { preset: parsed.value };
  return {
    ok: true,
    value: {
      stageId: neighbourhoodId(preset.shortName, preset.bbox),
      displayName: entry.displayName,
      preset,
    },
  };
}

/** Builds the Maze for a Preset. Never throws. */
export function buildStageMaze(preset: Preset, seed: number = STAGE_SEED): StageResult<Maze> {
  const built = generateMaze(preset, seed);
  if (!built.ok) return stageError(describe(built.error));
  return { ok: true, value: built.value };
}
