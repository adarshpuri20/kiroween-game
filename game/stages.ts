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

const GASLAMP_PATH = "../maze/presets/gaslamp.json";

/**
 * Loads the preset text with an eager `?raw` glob. A missing file gives an empty
 * record instead of a failed import, so the page still loads and shows a StageError.
 * Vite only transforms the literal `import.meta.glob("<literal>", {...})` call.
 */
function loadGaslampText(): string {
  const found: Record<string, unknown> = import.meta.glob("../maze/presets/gaslamp.json", {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const text = found[GASLAMP_PATH];
  return typeof text === "string" ? text : "";
}

const GASLAMP_NAMES_PATH = "../maze/presets/gaslamp.names.json";

/** Same eager `?raw` glob as the preset; a missing names file gives "" (labels fall back). */
export function loadGaslampNames(): string {
  const found: Record<string, unknown> = import.meta.glob("../maze/presets/gaslamp.names.json", {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const text = found[GASLAMP_NAMES_PATH];
  return typeof text === "string" ? text : "";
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

export const STAGE_REGISTRY: readonly StageEntry[] = [
  { displayName: "Gaslamp Quarter, San Diego", loadPresetText: loadGaslampText, loadNamesText: loadGaslampNames },
];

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

/** Parses the entry's preset text and computes the stable Stage id. Never throws. */
export function resolveStage(entry: StageEntry): StageResult<ResolvedStage> {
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
