import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readPresetText } from "../../../maze/preset-io";
import { parsePreset } from "../../../maze/preset";
import type { Preset } from "../../../maze/types";

/** Absolute path of the cached real preset. */
export const GASLAMP_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../../maze/presets/gaslamp.json");

function load(): Preset {
  const text = readPresetText(GASLAMP_PATH);
  if (!text.ok) throw new Error(`Cannot read Gaslamp preset: ${text.error.cause} ${text.error.detail}`);
  const parsed = parsePreset(text.value);
  if (!parsed.ok) throw new Error(`Cannot parse Gaslamp preset: ${parsed.error.cause} ${parsed.error.detail}`);
  return parsed.value;
}

/** The real Gaslamp preset, read and parsed once when this module is first imported. No network. */
export const GASLAMP_PRESET: Preset = load();
