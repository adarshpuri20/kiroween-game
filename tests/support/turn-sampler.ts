// Pure Turn_Sample generator for characters-feel-world M5 (task 3.20, Requirements 23.1 to 23.6).
// It drives the same functions scene.ts calls per frame: nextFacing (actors.ts), smoothedActor (scene-motion.ts, which calls
// stepMotion) and advanceTravel (anim-rig.ts). Nothing is re-implemented here.
import { DEFAULT_CONFIG, wolfySpeed } from "../../game/config";
import { nextFacing } from "../../game/render3d/actors";
import { advanceTravel, createTravel, STRIDE_M } from "../../game/render3d/characters/anim-rig";
import { smoothedActor } from "../../game/render3d/scene-motion";
import { createMotion, normaliseAngle, POS_TAU_S, type ActorMotion } from "../../game/render3d/smooth-motion";
import { toScene } from "../../game/render3d/world";

export type Junction = "left" | "right" | "uturn" | "T";
export const JUNCTIONS: readonly Junction[] = ["left", "right", "uturn", "T"];

export type ActorName = "Woody" | "Wolfy" | "Drac" | "Mummie" | "Franky";
/** Normal speeds from the game config (m/s). Franky is sampled at his charging speed, the fastest he moves. */
export const ACTOR_SPEEDS: Readonly<Record<ActorName, number>> = {
  Woody: DEFAULT_CONFIG.woodySpeed,
  Wolfy: wolfySpeed(DEFAULT_CONFIG),
  Drac: wolfySpeed(DEFAULT_CONFIG),
  Mummie: wolfySpeed(DEFAULT_CONFIG) * DEFAULT_CONFIG.mummieSpeedRatio,
  Franky: wolfySpeed(DEFAULT_CONFIG) * DEFAULT_CONFIG.chargeBoost,
};

/** Frame interval (s) of the sampled run (60 fps). */
const FRAME_S = 1 / 60;

export type TurnSample = { t: number; yaw: number; x: number; z: number; phase: number };

export type TurnRun = {
  samples: TurnSample[];
  /** Time (s) of the first tick whose step is past the junction. */
  turnTime: number;
  /** Yaw (rad, [0, 2pi)) of the exit leg. */
  exitYaw: number;
  /** Sim position in Scene_Space for each frame, for the Reduce_Motion check. */
  simAt: { x: number; z: number }[];
  /** Sim speed (m/s) the run was sampled at. */
  speed: number;
};

/**
 * Path direction is only compared between frames whose render speed is at least this fraction of the sim speed.
 * In a straight reversal the follower's velocity passes through zero, and the direction of a near-zero velocity
 * flips sign without any visible kink: that is a smooth stop-and-turn, covered by the velocity-change check instead.
 */
export const PATH_DIR_MIN_SPEED_FRACTION = 0.2;
/** Relative tolerance on the velocity-change bound. */
export const VELOCITY_TOLERANCE = 0.05;

/**
 * Largest per-frame change of the render velocity vector (m/s) the follower allows. The sim velocity changes by at
 * most 2 x speed (a reversal); the first-order follower passes on the fraction 1 - exp(-dt / POS_TAU_S) of a change per frame.
 */
export function velocityChangeBound(speed: number): number {
  return 2 * speed * (1 - Math.exp(-FRAME_S / POS_TAU_S)) * (1 + VELOCITY_TOLERANCE);
}

type V = { x: number; y: number };
const STEM_M = 40;
const EXIT_M = 40;
const TICK_OFFSET = 0.37; // frames start part-way through a tick so alpha is not constant

function legs(j: Junction): { a: V; e: V } {
  if (j === "left") return { a: { x: 1, y: 0 }, e: { x: 0, y: 1 } };
  if (j === "right") return { a: { x: 1, y: 0 }, e: { x: 0, y: -1 } };
  if (j === "uturn") return { a: { x: 1, y: 0 }, e: { x: -1, y: 0 } };
  return { a: { x: 0, y: 1 }, e: { x: 1, y: 0 } }; // T: out of a stem, 90 degrees
}

/** Samples one actor through one junction at `speed` m/s, 60 fps, with the same alpha interpolation as the renderer. */
export function sampleTurn(junction: Junction, speed: number, reduceMotion = false): TurnRun {
  const rate = DEFAULT_CONFIG.tickRate;
  const { a, e } = legs(junction);
  const simPos = (n: number): V => {
    const s = (speed * n) / rate;
    return s <= STEM_M
      ? { x: a.x * s, y: a.y * s }
      : { x: a.x * STEM_M + e.x * (s - STEM_M), y: a.y * STEM_M + e.y * (s - STEM_M) };
  };
  const totalTicks = Math.ceil(((STEM_M + EXIT_M) * rate) / speed);
  let turnTick = 1;
  while ((speed * turnTick) / rate <= STEM_M) turnTick++;

  const h = { motion: [createMotion()] as ActorMotion[] };
  const travel = createTravel(1);
  let facing = 0;
  const samples: TurnSample[] = [];
  const simAt: { x: number; z: number }[] = [];
  for (let k = 0; ; k++) {
    const t = (1 + TICK_OFFSET) * FRAME_S + k * FRAME_S;
    const tick = Math.floor(t * rate);
    if (tick >= totalTicks) break;
    const alpha = t * rate - tick;
    const before = simPos(tick - 1);
    const after = simPos(tick);
    const sim = { x: before.x + (after.x - before.x) * alpha, y: before.y + (after.y - before.y) * alpha };
    facing = nextFacing(facing, { x: after.x - before.x, y: after.y - before.y });
    const p = smoothedActor(h, 0, toScene(sim.x, sim.y, 0), facing, t, 0, reduceMotion);
    const phase = advanceTravel(travel, 0, p.x, p.z, 1, reduceMotion);
    samples.push({ t, yaw: h.motion[0]!.yaw, x: p.x, z: p.z, phase });
    simAt.push({ x: sim.x, z: -sim.y });
  }
  return { samples, turnTime: turnTick / rate, exitYaw: normaliseAngle(nextFacing(0, e)), simAt, speed };
}

const TAU = Math.PI * 2;
/** Smallest absolute angle between two angles, in radians. */
export function angleGap(a: number, b: number): number {
  const d = Math.abs(normaliseAngle(a) - normaliseAngle(b));
  return d > Math.PI ? TAU - d : d;
}

export type TurnMetrics = {
  maxYawStepDeg: number;
  maxPathTurnDeg: number;
  /** Seconds from the turn tick until the yaw is within `settleDeg` of the exit yaw and stays there. */
  settleS: number;
  maxStepM: number;
  /** Largest per-frame change of the render velocity vector (m/s). */
  maxVelChange: number;
  phaseNonDecreasing: boolean;
  maxPhaseStep: number;
};

export function measureTurn(run: TurnRun, settleDeg = 5): TurnMetrics {
  const s = run.samples;
  const deg = 180 / Math.PI;
  let maxYaw = 0;
  let maxPath = 0;
  let maxStep = 0;
  let maxPhase = 0;
  let mono = true;
  let maxVel = 0;
  let prevDir: V | null = null;
  let prevVel: V | null = null;
  const minLen = PATH_DIR_MIN_SPEED_FRACTION * run.speed * FRAME_S;
  for (let i = 1; i < s.length; i++) {
    maxYaw = Math.max(maxYaw, angleGap(s[i]!.yaw, s[i - 1]!.yaw) * deg);
    const dx = s[i]!.x - s[i - 1]!.x;
    const dz = s[i]!.z - s[i - 1]!.z;
    const len = Math.hypot(dx, dz);
    maxStep = Math.max(maxStep, len);
    const dp = s[i]!.phase - s[i - 1]!.phase;
    if (dp < 0) mono = false;
    maxPhase = Math.max(maxPhase, dp);
    const vel = { x: dx / FRAME_S, y: dz / FRAME_S };
    if (prevVel) maxVel = Math.max(maxVel, Math.hypot(vel.x - prevVel.x, vel.y - prevVel.y));
    prevVel = vel;
    if (len >= minLen) {
      const dir = { x: dx / len, y: dz / len };
      if (prevDir) maxPath = Math.max(maxPath, Math.acos(Math.max(-1, Math.min(1, prevDir.x * dir.x + prevDir.y * dir.y))) * deg);
      prevDir = dir;
    } else {
      prevDir = null; // a slow frame breaks the chain: only consecutive fast frames are compared
    }
  }
  let lastOut = -1;
  for (let i = 0; i < s.length; i++) {
    if (s[i]!.t >= run.turnTime && angleGap(s[i]!.yaw, run.exitYaw) > settleDeg / deg) lastOut = i;
  }
  const settled = lastOut + 1 < s.length ? s[lastOut + 1]!.t : Infinity;
  return {
    maxYawStepDeg: maxYaw, maxPathTurnDeg: maxPath, settleS: Math.max(0, settled - run.turnTime),
    maxStepM: maxStep, maxVelChange: maxVel, phaseNonDecreasing: mono, maxPhaseStep: maxPhase,
  };
}

/** Largest per-frame phase increase the stride allows for a render step of `maxStepM` (factor 1). */
export function phaseBound(maxStepM: number): number {
  return maxStepM / STRIDE_M;
}
