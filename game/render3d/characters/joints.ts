/**
 * Joint model constants of the actor rig (characters-feel-world task 15.2, design G.2, G.4, G.7). Pure, no Three.js.
 * One list of numbers feeds the GLSL chunk (`rig-glsl.ts`), the uniform defaults (`toon.ts`), the vertex attributes
 * (`build-geometry.ts`), the face anchor (`faces/face-quads.ts`) and the CPU mirror in `tests/support/rigged-cpu.ts`.
 *
 * Conventions (the same in the shader and the mirror):
 * - A limb is one of 4 slots. Woody uses the slot order [front-left, front-right, back-left, back-right]; the bipeds
 *   use slots 0 (left) and 1 (right). A limb has up to 3 segments: thigh (0), shin (1), foot or boot (2).
 * - Angles are deltas from the rest pose (all 0 = the authored straight leg), in `uLimb[slot] = (hip, knee, ankle, abduction)`.
 *   A positive hip, knee or ankle angle swings the segment below its joint FORWARD. A positive abduction moves the
 *   segment below the hip towards +lateral. Forward is +x for Woody and Wolfy and +z for the others (`fwdZ`).
 * - Pivots are given as (forward, up) coordinates of the part frame. The hip lateral coordinate is `aRig.w`.
 * - The shoulder twist turns every non-leg vertex (see TWIST_LIMB_SLOT) about the vertical axis through the actor origin by
 *   `uTwist x smoothstep(hipY, shoulderY, y)`, positive = counter-clockwise seen from above (three.js `rotation.y`).
 */
import type { ActorKind } from "./pose";

export const LIMB_SLOTS = 4;
/** Angles per limb: hip, knee, ankle, abduction. Same layout as `WalkPose.limb`. */
export const LIMB_ANGLES = 4;
/** `aRig.x` of a limb vertex is `LIMB_KIND_BASE + slot x LIMB_SEGMENTS + segment`. Kinds 0, 1, -1, 2 and 3 are unchanged. */
export const LIMB_KIND_BASE = 10;
export const LIMB_SEGMENTS = 3;
export const SEG_THIGH = 0;
export const SEG_SHIN = 1;
export const SEG_FOOT = 2;
/**
 * Limb slots from this one up are twisted with the shoulders on the actors authored facing +z (task 15.5): Drac's
 * coat panels and Mummie's wraps hang from the torso and are not contacts. Woody's slots 2 and 3 are legs (+x frame).
 */
export const TWIST_LIMB_SLOT = 2;
/** Hip abduction clamp (rad, G.3 proposal). The shader and the mirror both clamp to it. */
export const ABDUCTION_MAX_RAD = 0.5;

export type LimbSlot = 0 | 1 | 2 | 3;
export type LimbSegment = 0 | 1 | 2;

export function limbKind(slot: number, segment: number): number {
  return LIMB_KIND_BASE + slot * LIMB_SEGMENTS + segment;
}

/** The slot and segment of a limb kind, or null for the other kinds. */
export function decodeLimbKind(kind: number): { slot: number; segment: number } | null {
  const f = kind - LIMB_KIND_BASE;
  if (!(f >= 0) || f >= LIMB_SLOTS * LIMB_SEGMENTS || !Number.isInteger(f)) return null;
  const slot = Math.floor(f / LIMB_SEGMENTS);
  return { slot, segment: f - slot * LIMB_SEGMENTS };
}

/** Per actor: the forward axis of the authored part list and the twist weight edges (model units, proposals). */
export type JointConfig = {
  /** 0 when the part list faces +x (Woody, Wolfy), 1 when it faces +z (Drac, Mummie, Franky). */
  readonly fwdZ: 0 | 1;
  /** Below this height the twist weight is 0: pelvis and legs stay put. */
  readonly hipY: number;
  /** From this height up the twist weight is 1: chest, head and arms turn. */
  readonly shoulderY: number;
};

export const JOINTS: Readonly<Record<ActorKind, JointConfig>> = {
  woody: { fwdZ: 0, hipY: 6.8, shoulderY: 12 },
  wolfy: { fwdZ: 0, hipY: 6.5, shoulderY: 12.3 },
  drac: { fwdZ: 1, hipY: 4, shoulderY: 21 },
  mummie: { fwdZ: 1, hipY: 8.5, shoulderY: 17.4 },
  franky: { fwdZ: 1, hipY: 7.2, shoulderY: 13 },
};

/** The joint config of a rig by actor name; an unknown name gets Woody's (the +x frame). */
export function jointConfig(name: string): JointConfig {
  return (JOINTS as Record<string, JointConfig | undefined>)[name] ?? JOINTS.woody;
}

/** GLSL `smoothstep(e0, e1, y)`, the twist weight. */
export function twistWeight(y: number, hipY: number, shoulderY: number): number {
  if (!(shoulderY > hipY)) return y >= shoulderY ? 1 : 0;
  const t = Math.min(1, Math.max(0, (y - hipY) / (shoulderY - hipY)));
  return t * t * (3 - 2 * t);
}

/** Turns `p` about the vertical axis by `twist x w(p.y)`, in place. The pure twin of `twisted()` in the shader. */
export function twistInPlace(p: { x: number; y: number; z: number }, twist: number, hipY: number, shoulderY: number): void {
  if (twist === 0) return;
  const a = twist * twistWeight(p.y, hipY, shoulderY);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = p.x;
  p.x = c * x + s * p.z;
  p.z = -s * x + c * p.z;
}
