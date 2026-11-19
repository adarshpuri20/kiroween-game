// Pure Turn_Sample generator for characters-feel-world M5 (task 3.20, Requirements 23.1 to 23.6).
// It drives the same functions scene.ts calls per frame: nextFacing (actors.ts), smoothedActor (scene-motion.ts, which calls
// stepMotion) and advanceTravel (anim-rig.ts). Nothing is re-implemented here.
import { DEFAULT_CONFIG, wolfySpeed } from "../../game/config";
import { nextFacing } from "../../game/render3d/actors";
import { advanceTravel, createTravel, STRIDE_M } from "../../game/render3d/characters/anim-rig";
import { smoothedActor } from "../../game/render3d/scene-motion";
import { createMotion, normaliseAngle, POS_TAU_S, type ActorMotion } from "../../game/render3d/smooth-motion";
import { toScene } from "../../game/render3d/world";
import { WOODY_SHARP_YAW_RATE, yawRateCap } from "../../game/render3d/turn-rate";
import { gaitProfile } from "../../game/render3d/characters/gait/gait-profile";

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
export function sampleTurn(
  junction: Junction, speed: number, reduceMotion = false, woody = false, strideM = STRIDE_M,
): TurnRun {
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
    // Woody's sharp-corner cap, as scene.ts passes it (task 15.5, turn-rate.ts); the monsters keep the default.
    const cap = woody ? yawRateCap(0, h.motion[0]!.yaw, facing) : undefined;
    const p = smoothedActor(h, 0, toScene(sim.x, sim.y, 0), facing, t, 0, reduceMotion, false, cap);
    const phase = advanceTravel(travel, 0, p.x, p.z, 1, reduceMotion, strideM);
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

/**
 * Settle bound (s) of Requirement 23.5: 150 ms, and 260 ms for a U-turn (gate M exception). Woody: orchestrator
 * decision 2026-11-19 (task 15.5, Forest to see at the G gate): his drawn heading turns at most 7 degrees per frame at a
 * sharp corner so his feet can step round it. The bound is derived from that rate: (ceil((turn - 5 deg) / 7 deg) + 2)
 * frames, the 2 being the tick boundary and the alpha offset of the sample: 15 frames (250 ms) for 90 degrees and
 * 27 frames (450 ms) for a U-turn (measured at normal speed: 206 ms; at half speed up to 223 ms). These Woody bounds
 * go past Requirement 23.5 and 6.1 (150 ms) on purpose and are listed for Forest.
 */
export function settleBound(actor: ActorName, junction: Junction): number {
  if (actor === "Woody") return junction === "uturn" ? WOODY_UTURN_SETTLE_S : WOODY_SETTLE_S;
  return junction === "uturn" ? 0.26 : 0.15;
}
const woodyFrames = (turnDeg: number): number =>
  Math.ceil((turnDeg - 5) / ((WOODY_SHARP_YAW_RATE * FRAME_S * 180) / Math.PI) - 1e-9) + 2;
export const WOODY_SETTLE_S = woodyFrames(90) * FRAME_S;
export const WOODY_UTURN_SETTLE_S = woodyFrames(180) * FRAME_S;

/** Largest per-frame phase increase the stride allows for a render step of `maxStepM` (factor 1). */
export function phaseBound(maxStepM: number, strideM = STRIDE_M): number {
  return maxStepM / strideM;
}

/** Each actor's Gait_Profile stride (model units, factor 1), as the walk uses it (task 15.5). */
export const ACTOR_STRIDES: Readonly<Record<ActorName, number>> = {
  Woody: gaitProfile("woody", "active").strideM,
  Wolfy: gaitProfile("wolfy", "active").strideM,
  Drac: gaitProfile("drac", "active").strideM,
  Mummie: gaitProfile("mummie", "active").strideM,
  Franky: gaitProfile("franky", "active").strideM,
};
