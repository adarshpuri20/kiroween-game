// Foot_Skate CPU harness (characters-feel-world task 15.3, design G.8). Drives the real follower (stepMotion), the real
// factor function (actorScaleFactor on a real fitCamera pose), advanceTravel and stepWalkPose, then poses the contact
// point of every contact limb through the CPU mirror of the shader (rigged-cpu.ts) and measures its world drift.
import { nextFacing } from "../../game/render3d/actors";
import { advanceTravel, createTravel } from "../../game/render3d/characters/anim-rig";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG, type CameraPose } from "../../game/render3d/camera";
import { buildLegRig, type LegRig } from "../../game/render3d/characters/gait/leg-rig";
import { gaitProfile, type GaitActor } from "../../game/render3d/characters/gait/gait-profile";
import {
  createWalkPose, createWalkState, stepWalkPose, type WalkForm, type WalkPose, type WalkState,
} from "../../game/render3d/characters/gait/walk-pose";
import { JOINTS, limbKind } from "../../game/render3d/characters/joints";
import { WOODY } from "../../game/render3d/characters/woody";
import { WOLFY } from "../../game/render3d/characters/wolfy";
import type { CharSet } from "../../game/render3d/characters/parts";
import { MONSTER_SETS } from "../../game/render3d/monster-rigs";
import { actorScaleFactor, ACTOR_REFERENCE_HEIGHT_M } from "../../game/render3d/readability";
import { createMotion, stepMotion, type ActorMotion } from "../../game/render3d/smooth-motion";
import { yawRateCap } from "../../game/render3d/turn-rate";
import { riggedPoint, type Vec3 } from "./rigged-cpu";

export const DT = 1 / 60;
export type PathKind = "straight" | "arc" | "junction" | "start" | "stop";
export const PATHS: readonly PathKind[] = ["straight", "arc", "junction", "start", "stop"];

export const SETS: Readonly<Record<GaitActor, CharSet>> = {
  woody: WOODY, wolfy: WOLFY, drac: MONSTER_SETS[1]!, mummie: MONSTER_SETS[2]!, franky: MONSTER_SETS[3]!,
};

/** Leg rig of an actor's Form, from the real part list. */
export function legRigOf(actor: GaitActor, form: "active" | "frightened"): LegRig {
  return buildLegRig(SETS[actor][form], JOINTS[actor].fwdZ === 1);
}

const CANVAS = { width: 1080, height: 1729 };
const CAMERA: CameraPose = fitCamera({ minX: -300, minY: -300, maxX: 300, maxY: 300 }, CANVAS, RENDER3D_MARGIN, TILT_DEG);
const FOOT_M = 8;

/** Real factor at a scene position, from the real camera fit and `actorScaleFactor`. */
export function factorAt(x: number, z: number): number {
  return actorScaleFactor(CAMERA, CANVAS, x, z, ACTOR_REFERENCE_HEIGHT_M, FOOT_M);
}

type V = { x: number; y: number };
const ARC_R = 30;
const LEAD_M = 20;
const STEM_M = 40;

/** Sim position (x, sim y) after `s` metres of the path (a stand-still lead or tail is handled by the caller). */
export function pathAt(path: PathKind, s: number): V {
  if (path === "junction") return s <= STEM_M ? { x: s, y: 0 } : { x: STEM_M, y: s - STEM_M };
  if (path === "arc") {
    if (s <= LEAD_M) return { x: s, y: 0 };
    const th = (s - LEAD_M) / ARC_R;
    if (th <= Math.PI / 2) return { x: LEAD_M + ARC_R * Math.sin(th), y: ARC_R * (1 - Math.cos(th)) };
    return { x: LEAD_M + ARC_R, y: ARC_R + (th - Math.PI / 2) * ARC_R };
  }
  return { x: s, y: 0 };
}

export type SkateOptions = {
  actor: GaitActor;
  form?: "active" | "frightened";
  path: PathKind;
  speedMps: number;
  reduceMotion?: boolean;
  /** Seconds of motion; default 4 (junction and arc paths run long enough to finish the turn). */
  seconds?: number;
  /** Do not pass the follower's target yaw: the walk predicts the turn from the yaw rate. */
  noTurnYaw?: boolean;
  /** Override Woody's sharp-corner yaw rate (rad/s) and the sharp gap (rad); measurement only. */
  woodyRate?: number;
  sharpGap?: number;
};

export type SkateResult = {
  /** Largest ratio of a contact's world drift to its tolerance `0.05 x S x factor`. */
  maxRatio: number;
  maxDriftM: number;
  worst: string;
  contacts: number;
  /** Fewest feet down in any frame (model flag). */
  minContacts: number;
  /** Most limbs whose IK clamped in one frame (frames after the first). */
  maxClamped: number;
  /** Largest height (model units) of a stance foot off its rest ground height. */
  maxStanceHeight: number;
  /** Largest absolute hip abduction (rad) over the run. */
  maxAbduction: number;
  frames: number;
  /** Frames on which a yaw snap re-planted the feet (Reduce_Motion only). */
  snaps: number;
  /** Turning steps started over the run. */
  turnSteps: number;
  /** Largest gap (degrees) between the rendered yaw and the sim facing. */
  maxYawLagDeg: number;
  /** Longest run of frames with the rendered yaw more than 5 degrees from the sim facing. */
  lagFrames: number;
};

/**
 * World position of the contact point of limb `k` (scene x, z in metres, and height in metres above the rest ground
 * height), through the CPU mirror of the shader and the same inner transform the walk undoes.
 */
export function footWorld(
  actor: GaitActor, legs: LegRig, k: number, pose: WalkPose, factor: number, rootX: number, rootZ: number, yaw: number,
  out: Vec3,
): void {
  const cfg = JOINTS[actor];
  const fz = cfg.fwdZ === 1;
  const seg = legs.footLen[k]! > 0 ? 2 : 1;
  const lat = legs.hipLat[k]!;
  const p: Vec3 = fz ? { x: lat, y: legs.contactU[k]!, z: legs.contactF[k]! } : { x: legs.contactF[k]!, y: legs.contactU[k]!, z: lat };
  riggedPoint(
    p, [limbKind(k, seg), legs.hipF[k]!, legs.hipU[k]!, lat], [legs.kneeF[k]!, legs.kneeU[k]!, legs.ankleF[k]!, legs.ankleU[k]!],
    { limb: pose.limb, cfg },
  );
  const gx = fz ? p.z : p.x; // Form group turned by +90 degrees for parts authored facing +z
  const gz = fz ? -p.x : p.z;
  const cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch), cr = Math.cos(pose.roll), sr = Math.sin(pose.roll);
  const x1 = gx * cp - p.y * sp;
  const y1 = gx * sp + p.y * cp;
  const y2 = y1 * cr - gz * sr;
  const z2 = y1 * sr + gz * cr;
  const hx = x1 * factor;
  const hy = (y2 + pose.bobY) * factor;
  const hz = (z2 + pose.shiftZ) * factor;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out.x = rootX + hx * c + hz * s;
  out.z = rootZ - hx * s + hz * c;
  out.y = hy - legs.contactU[k]! * factor;
}

type Contact = { x0: number; z0: number; drift: number; tol: number; live: boolean };

function yawGapDeg(a: number, b: number): number {
  const d = Math.abs((a - b) % (2 * Math.PI));
  return ((d > Math.PI ? 2 * Math.PI - d : d) * 180) / Math.PI;
}

export function runSkate(o: SkateOptions): SkateResult {
  const form = o.form ?? "active";
  const rm = o.reduceMotion ?? false;
  const p = gaitProfile(o.actor, form);
  const legs = legRigOf(o.actor, form);
  const ws: WalkState = createWalkState();
  const pose: WalkPose = createWalkPose();
  const travel = createTravel(1);
  const standFront = o.path === "start" ? 30 : 0;
  const seconds = o.seconds ?? 4;
  const total = Math.round(seconds / DT) + standFront;
  const holdAfter = o.path === "stop" ? Math.round(seconds / DT) - 90 : total;
  let motion: ActorMotion = createMotion();
  let facing = 0;
  let prev: V = { x: 0, y: 0 };
  let dist = 0;
  const res: SkateResult = {
    maxRatio: 0, maxDriftM: 0, worst: "", contacts: 0, minContacts: 99, maxClamped: 0, maxStanceHeight: 0, maxAbduction: 0, frames: 0,
    snaps: 0, turnSteps: 0, maxYawLagDeg: 0, lagFrames: 0,
  };
  let lagRun = 0;
  const cs: Contact[] = [0, 1, 2, 3].map(() => ({ x0: 0, z0: 0, drift: 0, tol: 0, live: false }));
  const w: Vec3 = { x: 0, y: 0, z: 0 };
  const close = (k: number): void => {
    const c = cs[k]!;
    if (!c.live) return;
    c.live = false;
    res.contacts++;
    const ratio = c.drift / c.tol;
    if (ratio > res.maxRatio) { res.maxRatio = ratio; res.worst = `limb ${k} drift ${c.drift.toFixed(3)} m, tol ${c.tol.toFixed(3)} m`; }
    res.maxDriftM = Math.max(res.maxDriftM, c.drift);
  };
  for (let f = 1; f <= total; f++) {
    const t = f * DT;
    const moved = f > standFront && f <= holdAfter ? 1 : 0;
    if (moved) dist += o.speedMps * DT;
    const sim = pathAt(o.path, dist);
    facing = nextFacing(facing, { x: sim.x - prev.x, y: sim.y - prev.y });
    prev = sim;
    // The same per-actor cap scene.ts passes (turn-rate.ts): Woody turns slower at a sharp corner.
    const cap = yawRateCap(o.actor === "woody" ? 0 : 1, motion.yaw, facing, o.woodyRate, o.sharpGap);
    motion = stepMotion(motion, { x: sim.x, y: -sim.y }, facing, t, 0, rm, cap);
    const lag = yawGapDeg(motion.yaw, facing);
    res.maxYawLagDeg = Math.max(res.maxYawLagDeg, lag);
    lagRun = lag > 5 ? lagRun + 1 : 0;
    res.lagFrames = Math.max(res.lagFrames, lagRun);
    const factor = factorAt(motion.x, motion.z);
    advanceTravel(travel, 0, motion.x, motion.z, factor, rm);
    const step = travel.step[0]!;
    const epoch0 = ws.epoch;
    stepWalkPose(ws, p, {
      stepM: step, dtSec: DT, speedMps: step < 0 ? 0 : step / DT, factor, yaw: motion.yaw, form, held: false,
      reduceMotion: rm, tick: Math.floor(t * 60), x: motion.x, z: motion.z, turnYaw: o.noTurnYaw ? undefined : facing,
    } satisfies Parameters<typeof stepWalkPose>[2], pose, legs);
    // A teleport or a yaw snap (Reduce_Motion) re-anchors every foot: the walk places the body, so a new contact starts.
    const replant = step < 0 || ws.epoch !== epoch0;
    if (ws.epoch !== epoch0 && step >= 0) res.snaps++;
    res.frames++;
    res.maxClamped = Math.max(res.maxClamped, ws.plant.clamped);
    let down = 0;
    for (let k = 0; k < p.contactLimbs; k++) {
      if (!legs.has[k]) continue;
      res.maxAbduction = Math.max(res.maxAbduction, Math.abs(pose.limb[4 * k + 3]!));
      footWorld(o.actor, legs, k, pose, factor, motion.x, motion.z, motion.yaw, w);
      const c = cs[k]!;
      if (pose.contact[k] !== 1) { close(k); continue; }
      down++;
      res.maxStanceHeight = Math.max(res.maxStanceHeight, Math.abs(w.y) / factor);
      if (replant) close(k); // a teleport or snap frame starts a new contact
      if (!c.live) { c.live = true; c.x0 = w.x; c.z0 = w.z; c.drift = 0; c.tol = 0.05 * p.strideM * factor; }
      c.drift = Math.max(c.drift, Math.hypot(w.x - c.x0, w.z - c.z0));
    }
    res.minContacts = Math.min(res.minContacts, down);
  }
  for (let k = 0; k < 4; k++) close(k);
  res.turnSteps = ws.plant.turnSteps;
  return res;
}
