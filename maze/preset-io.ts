import { readFileSync } from "node:fs";
import type { PresetError, Result } from "./errors";

/** Edge: reads a Preset_File as text. Maps missing and unreadable files to Preset_Error. No network. */
export function readPresetText(path: string): Result<string, PresetError> {
  try {
    return { ok: true, value: readFileSync(path, "utf8") };
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    const cause = code === "ENOENT" ? "missing" : "unreadable";
    return { ok: false, error: { kind: "preset", cause, detail: path } };
  }
}
