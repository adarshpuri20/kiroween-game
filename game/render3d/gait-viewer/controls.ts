// Dev-only Gait_Viewer (task 15.8.1, Requirement 38.33): URL flags and key bindings. Pure: no DOM, no clock.
import { GAIT_ACTORS, type GaitActor } from "../characters/gait/gait-profile";

/** Marker text. A production build must contain none of it (tests/game/render3d/gait-viewer/prod-exclusion.test.ts). */
export const GAIT_VIEWER_MARKER = "gait-viewer-dev-only";
export const GAIT_VIEWER_TITLE = "Gait viewer (dev only)";

export const SPEED_STEPS = [0.5, 1, 1.1] as const;
export type SpeedMul = (typeof SPEED_STEPS)[number];
/** Slow-motion factors the L key cycles through. */
export const SLOW_STEPS = [1, 0.5, 0.25, 0.1] as const;

export type ViewerOptions = {
  actor: GaitActor;
  side: boolean;
  /** Multiple of the actor's reference speed. */
  speed: SpeedMul;
  frightened: boolean;
  reduceMotion: boolean;
  /** Time scale of the walk and the loop, in (0, 1]. */
  slow: number;
};

export const DEFAULT_OPTIONS: ViewerOptions = {
  actor: "woody", side: false, speed: 1, frightened: false, reduceMotion: false, slow: 1,
};

export const HELP_LINE =
  "Keys: 1 / 2 / 3 speed 0.5x / 1x / 1.1x   F frightened   R reduce motion   S side camera   L slow motion (1, 0.5, 0.25, 0.1)";

/** True when the query string asks for the viewer (`debug=gait`). */
export function wantsGaitViewer(search: string): boolean {
  return new URLSearchParams(search).get("debug") === "gait";
}

function flag(p: URLSearchParams, name: string): boolean {
  return p.get(name) === "1";
}

/** Reads the flags. Anything unknown or out of range falls back to the default. */
export function parseOptions(search: string): ViewerOptions {
  const p = new URLSearchParams(search);
  const actor = GAIT_ACTORS.find((a) => a === p.get("actor")) ?? DEFAULT_OPTIONS.actor;
  const speed = SPEED_STEPS.find((s) => s === Number(p.get("speed"))) ?? DEFAULT_OPTIONS.speed;
  const slowRaw = Number(p.get("slow"));
  const slow = p.has("slow") && slowRaw >= 0.05 && slowRaw <= 1 ? slowRaw : DEFAULT_OPTIONS.slow;
  return {
    actor, speed, slow,
    side: flag(p, "side"), frightened: flag(p, "frightened"), reduceMotion: flag(p, "reduceMotion"),
  };
}

/** Next slow-motion step after `slow` (the nearest step first, then the one after it, wrapping). */
export function nextSlow(slow: number): number {
  let nearest = 0;
  SLOW_STEPS.forEach((s, i) => {
    if (Math.abs(s - slow) < Math.abs(SLOW_STEPS[nearest]! - slow)) nearest = i;
  });
  return SLOW_STEPS[(nearest + 1) % SLOW_STEPS.length]!;
}

/** The options after a key press. Returns `o` itself when the key does nothing. */
export function applyKey(o: ViewerOptions, key: string): ViewerOptions {
  switch (key.toLowerCase()) {
    case "1": return { ...o, speed: 0.5 };
    case "2": return { ...o, speed: 1 };
    case "3": return { ...o, speed: 1.1 };
    case "f": return { ...o, frightened: !o.frightened };
    case "r": return { ...o, reduceMotion: !o.reduceMotion };
    case "s": return { ...o, side: !o.side };
    case "l": return { ...o, slow: nextSlow(o.slow) };
    default: return o;
  }
}

/** One status line for the top of the screen. */
export function statusLine(o: ViewerOptions, phase: string): string {
  const frightened = o.frightened && o.actor === "woody" ? "frightened (no effect on Woody)" : o.frightened ? "frightened" : "active";
  return `${GAIT_VIEWER_TITLE}: ${o.actor}, ${o.speed}x speed, ${frightened}, reduce motion ${o.reduceMotion ? "on" : "off"}, ` +
    `slow ${o.slow}x, ${o.side ? "side" : "front"} camera. Now: ${phase}`;
}
