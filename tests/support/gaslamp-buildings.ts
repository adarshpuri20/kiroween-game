// The real Gaslamp Buildings_File for real-data tests (task 1.2). Test edge only: reads the cached
// file from disk, never the network. Read once per test file (module cache).
//
//   gaslampBuildings          parsed file or null when maze/presets/gaslamp.buildings.json is missing
//   gaslampBuildingsAvailable true when the file exists
//   gaslampBuildingsName(t)   test title that carries the visible skip reason when the file is missing
//   loadGaslampBuildings(p?)  the loader itself, with an injectable path so tests can simulate a missing file
//
// A missing file gives null. A file that exists but does not parse throws, so a broken file fails
// loudly instead of skipping.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseBuildingsFile } from "../../maze/buildings-file";
import type { BuildingsFile } from "../../maze/buildings-file";

export const GASLAMP_BUILDINGS_SKIP_REASON = "gaslamp buildings not fetched";

export const GASLAMP_BUILDINGS_PATH = fileURLToPath(
  new URL("../../maze/presets/gaslamp.buildings.json", import.meta.url),
);

export type GaslampBuildingsFile = BuildingsFile;

/** Reads the file at `path`. Null when it does not exist. Throws when it exists but is malformed. */
export function loadGaslampBuildings(path: string = GASLAMP_BUILDINGS_PATH): GaslampBuildingsFile | null {
  if (!existsSync(path)) return null;
  const parsed = parseBuildingsFile(readFileSync(path, "utf8"));
  if (!parsed.ok) throw new Error(`gaslamp buildings at ${path} do not parse: ${JSON.stringify(parsed.error)}`);
  return parsed.value;
}

/** Test title for an `it.skipIf(!available)` run: appends the skip reason when the file is missing. */
export function skipBuildingsTitle(title: string, available: boolean): string {
  return available ? title : `${title} [skipped: ${GASLAMP_BUILDINGS_SKIP_REASON}]`;
}

export const gaslampBuildings: GaslampBuildingsFile | null = loadGaslampBuildings();
export const gaslampBuildingsAvailable: boolean = gaslampBuildings !== null;

export function gaslampBuildingsName(title: string): string {
  return skipBuildingsTitle(title, gaslampBuildingsAvailable);
}
