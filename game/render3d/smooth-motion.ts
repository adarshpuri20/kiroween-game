// Smooth render-side motion for the actors: eased facing now, position following in task 3.3.
// Pure maths, no Three.js. The sim is never touched; only the rendered yaw (and later position) lags the sim.

export type Vec2 = { x: number; y: number };

export const YAW_TAU_S = 0.03; // exponential time constant for the angle
export const MAX_YAW_RATE = 14.6; // rad/s (836 deg/s): 14.0 deg per frame at 1/60 s, 14.97 deg at the top of the dt range (1/60 + 0.0012 s), under the 15 deg bound (Req 23.3)
export const POS_TAU_S = 0.05; // follower time constant for the render position (used from task 3.3)
export const MAX_LAG_M = 2; // render position never trails the sim position by more (task 3.3)
export const SNAP_DT_S = 0.25; // a longer gap is a pause or tab switch: snap
export const SNAP_JUMP_M = 20; // same as MAX_STEP_M in anim-rig.ts: a jump is a teleport: snap

const TAU = Math.PI * 2;

export type ActorMotion = {
  /** Rendered yaw in radians, [0, 2pi). */
  yaw: number;
  /** Rendered position (Scene_Space x, z): the smoothed follower of the sim position. */
  x: number;
  z: number;
  /** Render time in seconds, (state.tick + alpha) / tickRate. */
  lastT: number;
  /** Last sim (interpolated) position. */
  lastPx: number;
  lastPz: number;
  /** Last resetEpoch. */
  epoch: number;
  ready: boolean;
};

export function createMotion(): ActorMotion {
  return { yaw: 0, x: 0, z: 0, lastT: 0, lastPx: 0, lastPz: 0, epoch: 0, ready: false };
}

/** Angle in [0, 2pi). */
export function normaliseAngle(a: number): number {
  const r = a % TAU;
  const n = r < 0 ? r + TAU : r;
  return n >= TAU ? 0 : n;
}

/**
 * Moves `prev` towards `target` along the shortest way (exactly 180 degrees goes counter-clockwise).
 * The step is exponential, capped at MAX_YAW_RATE * dt. A bad `dtSec` returns `prev` unchanged;
 * Reduce_Motion returns the target.
 */
export function smoothFacing(
  prev: number, target: number, dtSec: number, reduceMotion: boolean, maxRate: number = MAX_YAW_RATE,
): number {
  if (reduceMotion) return normaliseAngle(target);
  if (!Number.isFinite(dtSec) || dtSec <= 0) return prev;
  let d = (target - prev) % TAU;
  if (d < 0) d += TAU; // [0, 2pi)
  if (d > Math.PI) d -= TAU; // (-pi, pi]; +pi stays +pi (the counter-clockwise tie-break)
  // A caller may only lower the cap (Woody's sharp-corner rate, turn-rate.ts); the 15 degree bound always holds.
  const limit = Math.min(MAX_YAW_RATE, maxRate) * dtSec;
  const step = d * (1 - Math.exp(-dtSec / YAW_TAU_S));
  return normaliseAngle(prev + Math.max(-limit, Math.min(limit, step)));
}

/**
 * First-order follower: moves `q` towards `p` by `1 - exp(-dt / POS_TAU_S)` of the gap, then keeps the offset
 * `p - q` within MAX_LAG_M. Reduce_Motion returns `p`; a non-finite or negative `dtSec` returns `q`.
 */
export function smoothPosition(q: Vec2, p: Vec2, dtSec: number, reduceMotion: boolean): Vec2 {
  if (reduceMotion) return { x: p.x, y: p.y };
  if (!Number.isFinite(dtSec) || dtSec < 0) return { x: q.x, y: q.y };
  const k = 1 - Math.exp(-dtSec / POS_TAU_S);
  let ox = (p.x - q.x) * (1 - k);
  let oy = (p.y - q.y) * (1 - k);
  const len = Math.hypot(ox, oy);
  if (len > MAX_LAG_M) { ox *= MAX_LAG_M / len; oy *= MAX_LAG_M / len; }
  return { x: p.x - ox, y: p.y - oy };
}

/**
 * One frame of motion for one actor. `p` is the sim (interpolated) position in Scene_Space (x, z as x, y),
 * `targetYaw` the heading yaw, `tSec` the render time, `epoch` the sim resetEpoch.
 * Snaps on the first frame, a new epoch, a jump over SNAP_JUMP_M, a frame gap over SNAP_DT_S, a bad gap,
 * and every frame under Reduce_Motion. A zero gap (idle redraw) returns `m` unchanged.
 */
export function stepMotion(
  m: ActorMotion, p: Vec2, targetYaw: number, tSec: number, epoch: number, reduceMotion: boolean,
  maxYawRate: number = MAX_YAW_RATE,
): ActorMotion {
  const dt = tSec - m.lastT;
  const snapped = (): ActorMotion => ({
    yaw: normaliseAngle(targetYaw), x: p.x, z: p.y, lastT: tSec, lastPx: p.x, lastPz: p.y, epoch, ready: true,
  });
  if (!m.ready || epoch !== m.epoch || reduceMotion || !Number.isFinite(dt)) return snapped();
  if (dt <= 0) return m;
  if (dt > SNAP_DT_S || Math.hypot(p.x - m.lastPx, p.y - m.lastPz) > SNAP_JUMP_M) return snapped();
  const q = smoothPosition({ x: m.x, y: m.z }, p, dt, false);
  return {
    yaw: smoothFacing(m.yaw, targetYaw, dt, false, maxYawRate),
    x: q.x, z: q.y,
    lastT: tSec, lastPx: p.x, lastPz: p.y, epoch, ready: true,
  };
}
