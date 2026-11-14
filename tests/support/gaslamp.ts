// The real Gaslamp Maze for property tests (task 13.1). Test edge only: reads the cached
// preset from disk, never the network. Parsed and built once per test file (module cache).
//
//   gaslampMaze       Maze or null when the preset file is missing
//   gaslampAvailable  true when the preset exists
//   gaslampName(name) test title that carries the visible skip reason when the preset is missing
//   loadGaslampMaze(path?)  the loader itself, with an injectable path so tests can simulate a missing file
//
// A missing file gives null. A file that exists but does not parse or build throws, so a broken
// preset fails loudly instead of skipping.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STAGE_SEED } from "../../game/stages";
import { generateMaze, parsePreset } from "../../maze";
import type { Maze } from "../../maze/types";

export const GASLAMP_SKIP_REASON = "gaslamp preset not fetched";

export const GASLAMP_PRESET_PATH = fileURLToPath(new URL("../../maze/presets/gaslamp.json", import.meta.url));

/** Builds the Maze (seed 0) from the preset at `path`. Null when the file does not exist. */
export function loadGaslampMaze(path: string = GASLAMP_PRESET_PATH): Maze | null {
  if (!existsSync(path)) return null;
  const parsed = parsePreset(readFileSync(path, "utf8"));
  if (!parsed.ok) throw new Error(`gaslamp preset at ${path} does not parse: ${JSON.stringify(parsed.error)}`);
  const built = generateMaze(parsed.value, STAGE_SEED);
  if (!built.ok) throw new Error(`gaslamp preset at ${path} does not build: ${JSON.stringify(built.error)}`);
  return built.value;
}

/** Test title for an `it.skipIf(!available)` run: appends the skip reason when the preset is missing. */
export function skipTitle(title: string, available: boolean): string {
  return available ? title : `${title} [skipped: ${GASLAMP_SKIP_REASON}]`;
}

export const gaslampMaze: Maze | null = loadGaslampMaze();
export const gaslampAvailable: boolean = gaslampMaze !== null;

export function gaslampName(title: string): string {
  return skipTitle(title, gaslampAvailable);
}
