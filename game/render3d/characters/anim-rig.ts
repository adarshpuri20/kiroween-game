/**
 * Feeds the pure animation functions (anim.ts) into the existing rig uniforms. It runs right after `actorPose`
 * (pose.ts) and uses the same targets: `uSwing`, `uEar`, `inner.rotation.z`. No second pose path.
 * The leg swing follows distance travelled: `Travel` accumulates metres per actor, and phase = metres / (stride * factor).
 * A per-actor `gait` blend in [0, 1] eases between standing and running, so nothing pops when an actor starts or stops.
 */
import type { WolfyForm } from "../actors";
import { chaseLean, idlePose, runPose } from "./anim";
import { actorPose, POSE_LIMITS, type ActorKind, type ActorPose } from "./pose";
import type { ActorRig } from "./rig";

/** Metres of ground covered by one full leg cycle at model scale 1. The real stride is this times the actor factor. */
export const STRIDE_M = 10;
/** A per-frame step longer than this is a teleport (reset, respawn) and adds no distance. */
export const MAX_STEP_M = 20;
/** Time constant (s) of the gait blend and of the smoothed speed that scales the swing. */
export const GAIT_TAU_S = 0.08;
/** A frame gap longer than this (s) is a pause or tab switch: no gait or speed update. */
export const MAX_GAIT_DT_S = 0.25;

export type Travel = {
  cycles: number[]; lastX: number[]; lastZ: number[]; seen: boolean[];
  /** Ground covered in the last `advanceTravel` call (m); -1 when that call skipped a teleport or the first sample. */
  step: number[];
  /** Gait blend per actor in [0, 1]. */
  gait: number[];
  /** Smoothed render speed per actor (m/s). */
  speed: number[];
  /** Render time of the last update (s). */
  lastT: number[];
};

export function createTravel(n: number): Travel {
  const zeros = () => Array.from({ length: n }, () => 0);
  return {
    cycles: zeros(), lastX: zeros(), lastZ: zeros(), seen: Array.from({ length: n }, () => false),
    step: zeros(), gait: zeros(), speed: zeros(), lastT: zeros(),
  };
}

/**
 * Adds the ground covered since the last call, divided by `STRIDE_M * factor`, and returns the leg phase in cycles.
 * Steps above `MAX_STEP_M` add nothing. The phase never resets (a turn is just another step). Under Reduce_Motion
 * no distance is added. Pure in the position stream.
 */
export function advanceTravel(t: Travel, slot: number, x: number, z: number, factor = 1, reduceMotion = false): number {
  t.step[slot] = -1;
  if (t.seen[slot]) {
    const d = Math.hypot(x - t.lastX[slot]!, z - t.lastZ[slot]!);
    if (d <= MAX_STEP_M) {
      t.step[slot] = d;
      if (!reduceMotion && factor > 0) t.cycles[slot] = t.cycles[slot]! + d / (STRIDE_M * factor);
    }
  }
  t.seen[slot] = true;
  t.lastX[slot] = x;
  t.lastZ[slot] = z;
  return t.cycles[slot]!;
}

/** One step of the gait blend: moves `gait` towards `target` by `1 - exp(-dt / GAIT_TAU_S)`. Stays in [0, 1]. */
export function stepGait(gait: number, target: number, dt: number): number {
  if (!(dt > 0)) return gait;
  const g = gait + (target - gait) * (1 - Math.exp(-dt / GAIT_TAU_S));
  return g < 0 ? 0 : g > 1 ? 1 : g;
}

export type PoseInput = {
  moving: boolean; reduceMotion: boolean; form: WolfyForm; x: number; z: number;
  /** Actor scale factor (the inner scale), which lengthens the stride. */
  factor: number;
  /** Render time in seconds, (tick + alpha) / tickRate. The frame time is its change since the last call. */
  tSec: number;
};

/** Writes the actor pose into the rig uniforms, `inner.position.y` and `inner.rotation.z`, then adds the animation. */
export function writePose(
  rig: ActorRig, scratch: ActorPose, travel: Travel, kind: ActorKind, slot: number, tick: number, i: PoseInput,
): void {
  const p = actorPose(scratch, kind, tick, i.moving, i.reduceMotion, i.form);
  const wasSeen = travel.seen[slot]!;
  const phase = advanceTravel(travel, slot, i.x, i.z, i.factor, i.reduceMotion);
  const dt = wasSeen ? i.tSec - travel.lastT[slot]! : 0;
  travel.lastT[slot] = i.tSec;
  if (i.reduceMotion) {
    travel.gait[slot] = 0;
    travel.speed[slot] = 0;
  } else if (dt > 0 && dt <= MAX_GAIT_DT_S && travel.step[slot]! >= 0) {
    const target = i.moving && i.form !== "den" ? 1 : 0;
    travel.gait[slot] = stepGait(travel.gait[slot]!, target, dt);
    travel.speed[slot] = travel.speed[slot]! + (travel.step[slot]! / dt - travel.speed[slot]!) * (1 - Math.exp(-dt / GAIT_TAU_S));
  }
  rig.rig.uSwing.value = p.swing;
  rig.rig.uTail.value = p.tail;
  rig.rig.uEar.value = p.ear;
  rig.inner.position.y = p.bob;
  rig.inner.rotation.z = p.lean;
  applyAnim(rig, p, kind, slot, tick, phase, travel.speed[slot]!, travel.gait[slot]!, i.reduceMotion);
}

/**
 * Adds the animation deltas on top of the `actorPose` result `p`, which `writePose` has already written.
 * Running: leg swing from `runPose` (amplitude scaled to the kind's own limit) and the chase lean, both times `gait`.
 * Standing: breathing on the body and, for kinds with ears, ear sway, both times `1 - gait`.
 * Under Reduce_Motion all deltas are empty.
 */
export function applyAnim(
  rig: ActorRig, p: ActorPose, kind: ActorKind, slot: number, tick: number, phase: number, speed: number,
  gait: number, reduceMotion: boolean,
): void {
  const limits = POSE_LIMITS[kind];
  const legs = runPose(phase, slot, speed, reduceMotion).boneDeltas.legs;
  rig.rig.uSwing.value = (legs?.rz ?? 0) * (limits.A / 0.5) * gait;
  const lean = chaseLean(speed, reduceMotion).boneDeltas.body;
  const idle = idlePose(tick, slot, reduceMotion).boneDeltas;
  rig.inner.rotation.z = p.lean + (lean?.rz ?? 0) * gait + (idle.body?.rz ?? 0) * (1 - gait);
  if (idle.ear && limits.ear > 0) rig.rig.uEar.value = p.ear + (idle.ear.rz ?? 0) * (1 - gait);
}
