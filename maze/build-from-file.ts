// I/O edge: Preset_File path + Seed -> Maze. No network; never throws.

import type { GenerateError, PresetError, Result } from "./errors";
import { generateMaze } from "./generate";
import { parsePreset } from "./preset";
import { readPresetText } from "./preset-io";
import type { GeneratorOptions, Maze } from "./types";

/** Reads a Preset_File, parses it and generates a Maze. Errors are values. */
export function buildMazeFromFile(
  path: string,
  seed: unknown,
  options?: Partial<GeneratorOptions>,
): Result<Maze, PresetError | GenerateError> {
  const text = readPresetText(path);
  if (!text.ok) return text;
  const preset = parsePreset(text.value);
  if (!preset.ok) return preset;
  return generateMaze(preset.value, seed, options);
}
