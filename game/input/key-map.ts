// Pure keyboard mapping: key code + current Screen to an InputEvent (or null).
// Enter and Space are left to the focused control, so they map to nothing.

import type { Dir, InputEvent } from "../sim/events";
import type { Screen } from "../sim/state";

const DIR_KEYS: Readonly<Record<string, Dir>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};

const PAUSE_KEYS: ReadonlySet<string> = new Set(["KeyP", "Escape"]);

export function mapKey(code: string, screen: Screen, repeat: boolean): InputEvent | null {
  if (repeat) return null;
  if (screen === "stageCleared") return null;
  const dir = DIR_KEYS[code];
  if (dir !== undefined && (screen === "countdown" || screen === "playing")) {
    return { type: "dir", dir };
  }
  if (PAUSE_KEYS.has(code) && (screen === "playing" || screen === "paused")) {
    return { type: "pause" };
  }
  return null;
}
