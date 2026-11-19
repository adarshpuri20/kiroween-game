/**
 * The edge of the Walk_Pose (G.2, task 15.5): one `ActorWalk` per actor, built at scene build, and `applyWalk`, which
 * scene.ts calls once per actor per frame after the follower (`smoothedActor`). It replaces `anim-rig.ts` `writePose`
 * and `applyAnim`: it steps the pure walk (walk-pose.ts) on the rendered motion and writes the pose into the rig:
 * `uLimb` (hip, knee, ankle, abduction per slot), `uTwist`, `uTail` and `uEar` (pose.ts), and the body bob, side shift,
 * chase pitch and turn roll on `inner`. The face anchor reads `inner.matrixWorld` and `uTwist`, so it follows.
 *
 * Units: the walk works in model units, and `inner` sits in the root frame in metres, so `inner.position` is the bob and
 * shift times the actor factor (the same transform the Foot_Skate harness inverts). Rotation order XYZ gives
 * `Rx(roll) Rz(pitch)`, as in the harness.
 *
 * Nothing here changes the root yaw or position: the follower owns both (Requirement 38.7, 38.19). Render only.
 */
import type { WolfyForm } from "../../actors";
import { advanceTravel, MAX_GAIT_DT_S, type Travel } from "../anim-rig";
import { JOINTS } from "../joints";
import type { CharSet, FormKey } from "../parts";
import { actorPose, type ActorKind, type ActorPose } from "../pose";
import type { ActorRig } from "../rig";
import { gaitProfile } from "./gait-profile";
import { buildLegRig, type LegRig } from "./leg-rig";
import { createWalkPose, createWalkState, stepWalkPose, type WalkInput, type WalkPose, type WalkState } from "./walk-pose";

export type ActorWalk = {
  readonly actor: ActorKind;
  state: WalkState;
  readonly pose: WalkPose;
  /** Leg rig of each Form, read from its own part list (the frightened stubs differ). */
  readonly legs: Readonly<Record<FormKey, LegRig>>;
  /** Form group of the last frame; a change re-plants the feet (another leg rig). */
  form: FormKey | null;
  /** Preallocated walk input, rewritten every frame. */
  readonly input: WalkInput;
  readonly tailEar: ActorPose;
};

/** Per-frame input of `applyWalk`, from the follower and the sim (read only). */
export type WalkFrame = {
  /** Rendered root position (scene metres) and yaw, from `smoothedActor` and `h.motion`. */
  x: number; z: number; yaw: number;
  /** Sim facing the follower turns towards; the turning steps read it. Never written back. */
  turnYaw: number;
  factor: number;
  form: WolfyForm;
  /** Death beat or game over: the follower holds the position, the walk eases to its stop pose. */
  held: boolean;
  moving: boolean;
  reduceMotion: boolean;
  tick: number;
  /** Render time (s), (tick + alpha) / tickRate. */
  tSec: number;
};

export function createActorWalk(actor: ActorKind, set: CharSet): ActorWalk {
  const fz = JOINTS[actor].fwdZ === 1;
  return {
    actor, state: createWalkState(), pose: createWalkPose(),
    legs: { active: buildLegRig(set.active, fz), frightened: buildLegRig(set.frightened, fz), den: buildLegRig(set.den, fz) },
    form: null,
    input: {
      stepM: -1, dtSec: 0, speedMps: 0, factor: 1, yaw: 0, form: "active", held: false, reduceMotion: false, tick: 0,
      x: 0, z: 0, turnYaw: 0,
    },
    tailEar: { tail: 0, ear: 0 },
  };
}

/** Starts the walk again (a scene reset): the next frame re-plants every foot. */
export function resetActorWalk(w: ActorWalk): void {
  w.state = createWalkState();
  w.form = null;
}

function formKey(form: WolfyForm): FormKey {
  return form === "frightenedFlash" ? "frightened" : form;
}

/** Steps the walk of actor `slot` for one frame and writes it into `rig`. */
export function applyWalk(w: ActorWalk, rig: ActorRig, travel: Travel, slot: number, f: WalkFrame): void {
  const p = gaitProfile(w.actor, f.form);
  const seen = travel.seen[slot]!;
  advanceTravel(travel, slot, f.x, f.z, f.factor, f.reduceMotion, p.strideM);
  const dt = seen ? f.tSec - travel.lastT[slot]! : 0;
  travel.lastT[slot] = f.tSec;
  const key = formKey(f.form);
  // A Form change swaps the leg rig (the frightened stubs are shorter): treat it like a teleport, so the feet re-plant.
  const step = w.form === key ? travel.step[slot]! : -1;
  if (w.form !== key) w.pose.limb.fill(0); // slots the new Form has no leg in stay at rest
  w.form = key;
  const i = w.input;
  i.stepM = step;
  i.dtSec = dt;
  i.speedMps = step > 0 && dt > 0 && dt <= MAX_GAIT_DT_S ? step / dt : 0;
  i.factor = f.factor;
  i.yaw = f.yaw;
  i.form = f.form;
  i.held = f.held;
  i.reduceMotion = f.reduceMotion;
  i.tick = f.tick;
  i.x = f.x;
  i.z = f.z;
  i.turnYaw = f.turnYaw;
  const pose = w.pose;
  stepWalkPose(w.state, p, i, pose, w.legs[key]);
  const L = rig.rig.uLimb.value;
  for (let k = 0; k < 4; k++) L[k]!.set(pose.limb[4 * k]!, pose.limb[4 * k + 1]!, pose.limb[4 * k + 2]!, pose.limb[4 * k + 3]!);
  rig.rig.uTwist.value = pose.twist;
  rig.inner.position.set(0, pose.bobY * f.factor, pose.shiftZ * f.factor);
  rig.inner.rotation.set(pose.roll, 0, pose.pitch);
  const te = actorPose(w.tailEar, w.actor, f.tick, f.moving && !f.held, f.reduceMotion, f.form);
  rig.rig.uTail.value = te.tail;
  rig.rig.uEar.value = te.ear;
}
