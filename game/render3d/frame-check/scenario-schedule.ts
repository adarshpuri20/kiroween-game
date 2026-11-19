// Pure sample schedule of the in-play scan scenarios (characters-feel-world task 14.3, design.md F6.4, Requirements 37.4, 37.10).
// No clock, no random: the same recorded screens always give the same sample list. Development-only.
import type { Screen } from "../../sim/state";

export const SCENARIO_NAMES = ["play", "corners"] as const;
export type ScenarioName = (typeof SCENARIO_NAMES)[number];

/** `playing`: one sample every 12 ticks (six per 72-tick heartbeat). */
export const PLAY_EVERY_TICKS = 12;
/** `deathBeat` (60 ticks): beat ticks sampled. */
export const DEATH_BEAT_OFFSETS: readonly number[] = [0, 6, 12, 24, 36, 59];
/** `gameOver`: its first tick and 60 ticks later. The sim stops counting there, so the recording keeps GAME_OVER_TAIL entries. */
export const GAME_OVER_OFFSETS: readonly number[] = [0, 60];
export const GAME_OVER_TAIL = 61;
/** Safety cap of the recording (two minutes of ticks at 60 per second). */
export const MAX_RECORDED_TICKS = 7200;
/** Replay window before a sample: from this many ticks before its screen began, but at most REPLAY_MAX ticks before the sample. */
export const REPLAY_BEFORE_SCREEN = 6;
export const REPLAY_MAX = 120;
/** `corners`: heartbeat tick sweep (72-tick heartbeat, every 6). */
export const HEARTBEAT_SWEEP: readonly number[] = Array.from({ length: 12 }, (_, i) => i * 6);

/** Offsets inside a screen segment that are sampled; `n` is the segment length in recorded ticks. */
function offsetsFor(screen: Screen, n: number): number[] {
  switch (screen) {
    case "playing": return Array.from({ length: Math.ceil(n / PLAY_EVERY_TICKS) }, (_, i) => i * PLAY_EVERY_TICKS);
    case "deathBeat": return DEATH_BEAT_OFFSETS.filter((o) => o < n);
    case "countdown": return n > 1 ? [0, Math.floor(n / 2)] : [0];
    case "gameOver": return GAME_OVER_OFFSETS.filter((o) => o < n);
    default: return [0]; // stageCleared and paused do not occur with an idle Woody; if they do, the first tick is listed
  }
}

export type ScheduledSample = {
  /** Index into the recorded states. */
  index: number;
  screen: Screen;
  /** Ticks since its screen segment began. */
  offset: number;
  /** Index where the segment began. */
  segmentStart: number;
};

/** The samples of a recording, in recording order: one rule per screen segment (a run of the same screen). */
export function sampleSchedule(screens: readonly Screen[]): ScheduledSample[] {
  const out: ScheduledSample[] = [];
  let start = 0;
  while (start < screens.length) {
    const screen = screens[start]!;
    let end = start;
    while (end < screens.length && screens[end] === screen) end++;
    for (const offset of offsetsFor(screen, end - start)) out.push({ index: start + offset, screen, offset, segmentStart: start });
    start = end;
  }
  return out;
}

/** First recorded index to replay through `updateScene` before sampling `s`, so smoothing, grey fade and heartbeat reach real values. */
export const replayStart = (s: Pick<ScheduledSample, "index" | "segmentStart">): number =>
  Math.max(0, s.segmentStart - REPLAY_BEFORE_SCREEN, s.index - REPLAY_MAX);

export const CORNERS = ["topLeft", "topRight", "bottomLeft", "bottomRight"] as const;
export type Corner = (typeof CORNERS)[number];

export type Pt = { id: number; x: number; y: number };

/** The point nearest to a screen corner in normalised device coordinates (x right, y up, -1 to 1); ties go to the lower id. */
export function nearestToCorner(points: readonly Pt[], corner: Corner): number | null {
  const cx = corner.endsWith("Left") ? -1 : 1;
  const cy = corner.startsWith("top") ? 1 : -1;
  let best: Pt | null = null;
  let bestD = Infinity;
  for (const p of points) {
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d < bestD || (d === bestD && best !== null && p.id < best.id)) { best = p; bestD = d; }
  }
  return best === null ? null : best.id;
}

/** The `count` points nearest to point `id` (not itself), nearest first; ties go to the lower id. */
export function nearestNeighbours(points: readonly Pt[], id: number, count: number): number[] {
  const from = points.find((p) => p.id === id);
  if (!from) return [];
  return points
    .filter((p) => p.id !== id)
    .map((p) => ({ id: p.id, d: Math.hypot(p.x - from.x, p.y - from.y) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, count)
    .map((p) => p.id);
}

export type CornerSample = { corner: Corner; heartbeatTick: number };

/** The `corners` samples: four corners times the heartbeat sweep, in a fixed order. */
export function cornerSchedule(): CornerSample[] {
  return CORNERS.flatMap((corner) => HEARTBEAT_SWEEP.map((heartbeatTick) => ({ corner, heartbeatTick })));
}
