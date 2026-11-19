// Dev-only Gait_Viewer (task 15.8.1, Requirement 38.32): the scripted loop the actor walks on the plain ground.
// Pure: no Three.js, no clock, no randomness. The loop is a path in the Local_Plane (x east, y north, metres) that the
// viewer feeds to the real follower exactly as the sim feeds it in play: a position that moves in straight legs at a
// constant speed, a heading that changes at once at a corner, and a stand-still with a zero speed.
//
//   straight run  ->  90 degree corner  ->  U-turn  ->  90 degree corner, stop, start  ->  (wrap: a U-turn) ...
//
// The legs close: the last one ends where the first began, so the actor never drifts away from the origin.

export type Vec2 = { x: number; y: number };

export type Leg = {
  /** Text for the on-screen status line. */
  label: string;
  /** Unit heading of the leg. */
  dir: Vec2;
  /** Length in metres. */
  lengthM: number;
  /** Seconds the actor stands still at the end of the leg (0 for none). */
  stopS: number;
};

/** Seconds of the stand-still between the "stop" and the "start" leg. */
export const STOP_S = 1.5;

export const LEGS: readonly Leg[] = [
  { label: "straight run", dir: { x: 1, y: 0 }, lengthM: 150, stopS: 0 },
  { label: "90 degree corner", dir: { x: 0, y: -1 }, lengthM: 100, stopS: 0 },
  { label: "U-turn", dir: { x: 0, y: 1 }, lengthM: 100, stopS: 0 },
  { label: "90 degree corner, then stop", dir: { x: -1, y: 0 }, lengthM: 75, stopS: STOP_S },
  { label: "start", dir: { x: -1, y: 0 }, lengthM: 75, stopS: 0 },
];

/** Where each leg begins (the sum of the legs before it). */
export const LEG_STARTS: readonly Vec2[] = (() => {
  const out: Vec2[] = [];
  let x = 0;
  let y = 0;
  for (const leg of LEGS) {
    out.push({ x, y });
    x += leg.dir.x * leg.lengthM;
    y += leg.dir.y * leg.lengthM;
  }
  return out;
})();

/** Metres in one lap. */
export const LOOP_LENGTH_M = LEGS.reduce((s, l) => s + l.lengthM, 0);

export type LoopState = {
  /** Index into LEGS. */
  leg: number;
  /** Metres covered on the leg. */
  along: number;
  /** Seconds of stand-still left; the position stays at the leg start while it runs. */
  stopLeft: number;
  /** Completed laps. */
  laps: number;
};

export function createLoop(): LoopState {
  return { leg: 0, along: 0, stopLeft: 0, laps: 0 };
}

export type LoopSample = {
  /** Local_Plane position. */
  x: number;
  y: number;
  /** Heading vector the sim would report (never zero). */
  heading: Vec2;
  /** False while the actor stands still. */
  moving: boolean;
  label: string;
};

/**
 * Moves the loop on by `dtSec` seconds at `speedMps`. Deterministic, and independent of how the time is chopped:
 * one call of 1 s and sixty calls of 1/60 s end in the same state.
 */
export function advanceLoop(s: LoopState, dtSec: number, speedMps: number): void {
  if (!(dtSec > 0) || !(speedMps > 0)) return;
  let left = dtSec;
  for (let guard = 0; left > 0 && guard < 1000; guard++) {
    if (s.stopLeft > 0) {
      const used = Math.min(left, s.stopLeft);
      s.stopLeft -= used;
      left -= used;
      continue;
    }
    const leg = LEGS[s.leg]!;
    const room = leg.lengthM - s.along;
    const reach = speedMps * left;
    if (reach < room) {
      s.along += reach;
      return;
    }
    left -= room / speedMps;
    s.along = 0;
    s.leg += 1;
    if (s.leg >= LEGS.length) {
      s.leg = 0;
      s.laps += 1;
    }
    s.stopLeft = leg.stopS;
  }
}

/** Pure read of the state. During a stand-still the heading stays that of the leg just finished. */
export function sampleLoop(s: LoopState): LoopSample {
  const leg = LEGS[s.leg]!;
  const base = LEG_STARTS[s.leg]!;
  const standing = s.stopLeft > 0;
  const before = LEGS[(s.leg + LEGS.length - 1) % LEGS.length]!;
  return {
    x: base.x + leg.dir.x * s.along,
    y: base.y + leg.dir.y * s.along,
    heading: standing ? before.dir : leg.dir,
    moving: !standing,
    label: standing ? "stop" : leg.label,
  };
}

/** Angle in degrees between the headings of two legs (0 to 180). */
export function turnDegrees(a: Vec2, b: Vec2): number {
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y));
  return (Math.acos(dot) * 180) / Math.PI;
}
