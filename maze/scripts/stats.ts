import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMazeFromFile } from "../build-from-file";
import type { GenerateError, PresetError } from "../errors";

/** The only place the Gaslamp preset path appears in the script. */
export const DEFAULT_PRESET_PATH = "maze/presets/gaslamp.json";

export type StatsArgs = { path: string };

export type StatsResult = { stdout: string; stderr: string; exitCode: number };

/** First positional argument is the preset path; otherwise the default. */
export function parseStatsArgs(argv: readonly string[]): StatsArgs {
  const first = argv.find((a) => !a.startsWith("--"));
  return { path: first ?? DEFAULT_PRESET_PATH };
}

function describeError(error: PresetError | GenerateError): string {
  switch (error.kind) {
    case "preset":
      return `Preset error (${error.cause}): ${error.detail}`;
    case "invalid-seed":
      return `Invalid seed: ${String(error.received)}`;
    case "maze-too-small":
      return `Maze too small: ${error.junctionCount} junctions, need at least ${error.minJunctions} (and ${error.powerUpCount + 2} for power-ups)`;
  }
}

/** Builds the Maze and returns the text to print and the exit code. No I/O besides the file read. */
export function runStats(argv: readonly string[]): StatsResult {
  const { path } = parseStatsArgs(argv);
  const built = buildMazeFromFile(path, 0);
  if (!built.ok) {
    const e = built.error;
    const unreadable = e.kind === "preset" && (e.cause === "missing" || e.cause === "unreadable");
    return {
      stdout: "",
      stderr: unreadable ? `Could not read preset file: ${path}\n` : `${describeError(e)}\n`,
      exitCode: 1,
    };
  }
  const maze = built.value;
  const total = maze.corridors.reduce((sum, c) => sum + c.length, 0);
  const stdout = [
    `Junctions: ${maze.junctions.length}`,
    `Corridors: ${maze.corridors.length}`,
    `Total corridor length (m): ${total.toFixed(1)}`,
    `Treats: ${maze.treats.length}`,
  ].join("\n");
  return { stdout: `${stdout}\n`, stderr: "", exitCode: 0 };
}

function isCliEntry(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url);
}

if (isCliEntry()) {
  const result = runStats(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
