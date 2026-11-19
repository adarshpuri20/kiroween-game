/**
 * Body motion of the Walk_Pose (G.4, G.6): vault height, bounce, side shift, counter-swing twist, turn roll,
 * chase pitch, hem and wrap lag, breathing, and the easing. Pure and allocation-free.
 *
 * Bob anchor: `bobY` is relative to the rest height and never above 0 (38.9). The vault height `h` is the hip height
 * a stance leg of length sigma x L allows; with `bobY = h - sigma x L` the hip sits at `L + bobY`, which is within
 * L of every stance foot, so a two-bone leg of length L can always reach (15.3 relies on this).
 */
import { CHASE_LEAN_MAX, CHASE_THRESHOLD, IDLE_PERIOD_TICKS, IDLE_SLOT_TICKS } from "../anim";
import { inContact, frac, limbU } from "./gait-phase";
import { BREATH_FRAC, BREATH_MAX_FRAC, EASE_S, REDUCE_MOTION_SCALE, SIGMA, type GaitProfile } from "./gait-profile";

const TAU = Math.PI * 2;
/** Soft-minimum width over the stance legs, as a fraction of L (G.3). */
const SOFT_MIN_FRAC = 0.02;
/** Turn rate (rad/s) at which the roll reaches its maximum (G.4). */
export const TURN_RATE_REF = 8;
/** Time constant (s) of the smoothed turn rate. */
export const TURN_TAU_S = 0.1;
/** The hem or wrap lags the step by this many cycles. */
export const SECONDARY_LAG = 0.125;

export function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Moves `value` towards `target` linearly, reaching it in `EASE_S`. Stays in [0, 1]. */
export function easeToward(value: number, target: number, dt: number): number {
  const step = dt / EASE_S;
  if (target > value) return value + step > target ? target : value + step;
  return value - step < target ? target : value - step;
}

/** Amplitude of the eased channels for a blend in [0, 1]: `smoothstep(blend)`, times 0.4 under Reduce_Motion. */
export function easedAmp(blend: number, reduceMotion: boolean): number {
  return smoothstep01(blend) * (reduceMotion ? REDUCE_MOTION_SCALE : 1);
}

// ---- Allocation-free core (task 15.7, Requirement 38.16) ----
// A double passed to or returned from a call V8 does not inline is boxed on the heap (and some module loaders, the
// Vitest one included, read an imported function through a getter, which stops the inlining). The hot path therefore
// passes every number through one preallocated Float64Array `K` (slots below) and the helpers return nothing. They use
// no imported function: `frac` and `limbU` are written out. The pure functions further down are thin wrappers over them.
/** Input slots of `K`. */
export const BK_PHASE = 0, BK_AMP = 1, BK_RM = 2, BK_REST = 3, BK_TICK = 4, BK_ACTOR = 5, BK_DEN = 6;
/** Output slots of `K`. */
export const BK_VAULT = 7, BK_VMIN = 8, BK_BOUNCE = 9, BK_BREATH = 10, BK_BOB = 11;
/** In and out slot of `wrapSlot` in walk-pose.ts (an angle in, the same angle wrapped to [-pi, pi] out). */
export const BK_WRAP = 12;
export const BODY_SLOTS = 13;
/** Scratch of the pure wrapper functions. The hot path uses its own `K` in the walk state. */
const WRAP_K = new Float64Array(BODY_SLOTS);

/** `K[BK_VMIN]` = lowest vault offset, `sqrt((sigma L)^2 - (beta S / 2)^2) - sigma L`, at most 0. */
export function vaultMinInto(p: GaitProfile, K: Float64Array): void {
  const sl = SIGMA * p.legLenM;
  const a = (p.beta * p.strideM) / 2;
  const r = sl * sl - a * a;
  K[BK_VMIN] = (r > 0 ? Math.sqrt(r) : 0) - sl;
}

/** `K[BK_VAULT]` = vault offset at `K[BK_PHASE]`, and `K[BK_VMIN]`. See `vaultOffset`. */
export function vaultInto(p: GaitProfile, K: Float64Array): void {
  vaultMinInto(p, K);
  const phase = K[BK_PHASE]!;
  const sl = SIGMA * p.legLenM;
  const eps = SOFT_MIN_FRAC * p.legLenM;
  let h = -1;
  for (let k = 0; k < 2; k++) {
    const x = phase + p.offsets[k]!;
    const u = x - Math.floor(x);
    if (!(u < p.beta)) continue;
    const a = p.strideM * (p.beta / 2 - u);
    const r = sl * sl - a * a;
    const hk = r > 0 ? Math.sqrt(r) : 0;
    if (h < 0) h = hk;
    else {
      const d = h - hk;
      h = (h + hk - Math.sqrt(d * d + eps * eps)) / 2;
    }
  }
  if (h < 0) { K[BK_VAULT] = 0; return; }
  const lo = K[BK_VMIN]!;
  const off = h - sl;
  K[BK_VAULT] = off < lo ? lo : off > 0 ? 0 : off;
}

/** `K[BK_BOUNCE]` = bounce weight at `K[BK_PHASE]`, in [0, 1]. See `bounceWeight`. */
export function bounceInto(p: GaitProfile, K: Float64Array): void {
  const y = 2 * K[BK_PHASE]!;
  const x = y - Math.floor(y);
  const xs = p.dropSkew > 0 && x > 0.5 ? 1 - 0.5 * Math.pow(2 * (1 - x), 1 - p.dropSkew) : x;
  K[BK_BOUNCE] = (1 - Math.cos(TAU * xs)) / 2;
}

/** `K[BK_BOB]` = `bobOffset` for `K[BK_PHASE]`, `K[BK_AMP]`, `K[BK_RM]` (1 = Reduce_Motion). */
export function bobInto(p: GaitProfile, K: Float64Array): void {
  vaultInto(p, K);
  let v = K[BK_VAULT]!;
  if (K[BK_RM]! > 0) {
    const vMin = K[BK_VMIN]!;
    v = vMin + REDUCE_MOTION_SCALE * (v - vMin);
  }
  bounceInto(p, K);
  K[BK_BOB] = v - p.bounce * p.legLenM * (1 - K[BK_BOUNCE]!) * K[BK_AMP]!;
}

/**
 * `K[BK_BREATH]` = `breathOffset` for `K[BK_DEN]` (1 = den), `K[BK_ACTOR]`, `K[BK_TICK]`, `K[BK_REST]`, `K[BK_RM]`.
 */
export function breathInto(p: GaitProfile, K: Float64Array): void {
  const h = K[BK_DEN]! > 0 ? p.denHeightM : p.heightM;
  const a = Math.min(BREATH_FRAC, BREATH_MAX_FRAC) * h * K[BK_REST]! * (K[BK_RM]! > 0 ? REDUCE_MOTION_SCALE : 1);
  K[BK_BREATH] = a * Math.sin((TAU * (K[BK_TICK]! + K[BK_ACTOR]! * IDLE_SLOT_TICKS)) / IDLE_PERIOD_TICKS);
}

/** Lowest vault offset: hip height at touchdown, `sqrt((sigma L)^2 - (beta S / 2)^2) - sigma L`. At most 0. */
export function vaultMinOffset(p: GaitProfile): number {
  vaultMinInto(p, WRAP_K);
  return WRAP_K[BK_VMIN]!;
}

/**
 * Vault offset `h(phase) - sigma L` (at most 0): the hip drops when a stance foot is far ahead or behind. The offset
 * is the soft minimum over the stance legs of limbs 0 and 1 (a diagonal pair shares one phase), never below
 * `vaultMinOffset`. A phase with no stance leg gives 0.
 */
export function vaultOffset(p: GaitProfile, phase: number): number {
  WRAP_K[BK_PHASE] = phase;
  vaultInto(p, WRAP_K);
  return WRAP_K[BK_VAULT]!;
}

/** Bounce weight in [0, 1], 1 at mid-stance (phase 0.25 and 0.75). `dropSkew` makes the fall towards touchdown faster. */
export function bounceWeight(p: GaitProfile, phase: number): number {
  WRAP_K[BK_PHASE] = phase;
  bounceInto(p, WRAP_K);
  return WRAP_K[BK_BOUNCE]!;
}

/**
 * Vertical offset of `inner.position.y` (model units, at most 0). `amp` is `easedAmp` for the bounce.
 * Under Reduce_Motion the vault part is `vMin + 0.4 (vault - vMin)`, so the whole bob is exactly 0.4 times the normal one.
 */
export function bobOffset(p: GaitProfile, phase: number, amp: number, reduceMotion: boolean): number {
  WRAP_K[BK_PHASE] = phase; WRAP_K[BK_AMP] = amp; WRAP_K[BK_RM] = reduceMotion ? 1 : 0;
  bobInto(p, WRAP_K);
  return WRAP_K[BK_BOB]!;
}

/** Side shift on `inner.position.z`, one lateral swing per step cycle. */
export function shiftOffset(p: GaitProfile, phase: number, amp: number): number {
  return p.shift * p.strideM * Math.sin(TAU * phase) * amp;
}

/** Shoulders against the hips (rad): `twist x sin(2 pi phase + pi/2)`. */
export function twistAngle(p: GaitProfile, phase: number, amp: number): number {
  return p.twistRad * Math.sin(TAU * phase + Math.PI / 2) * amp;
}

/** Lean into a turn (rad) from the smoothed turn rate (rad/s). */
export function rollAngle(p: GaitProfile, turnRate: number, amp: number): number {
  return clamp(turnRate / TURN_RATE_REF, -1, 1) * p.rollMax * amp;
}

/** Chase pitch (rad), the same curve as `chaseLean` in anim.ts: forward tilt that grows with speed. */
export function chasePitch(speedMps: number, amp: number): number {
  return -clamp(speedMps / CHASE_THRESHOLD, 0, 1) * CHASE_LEAN_MAX * amp;
}

/** Hem or wrap lag (rad), a delayed copy of the step. 0 for actors without a hem or wraps. */
export function secondaryAngle(p: GaitProfile, phase: number, amp: number): number {
  return p.secondaryPeak * Math.sin(TAU * (phase - SECONDARY_LAG)) * amp;
}

/** Breathing offset for `bobY` (model units), at most `BREATH_MAX_FRAC` of the Form height. `rest` is 1 - smoothstep(blend). */
export function breathOffset(
  p: GaitProfile, den: boolean, actorIndex: number, tick: number, rest: number, reduceMotion: boolean,
): number {
  WRAP_K[BK_DEN] = den ? 1 : 0; WRAP_K[BK_ACTOR] = actorIndex; WRAP_K[BK_TICK] = tick; WRAP_K[BK_REST] = rest;
  WRAP_K[BK_RM] = reduceMotion ? 1 : 0;
  breathInto(p, WRAP_K);
  return WRAP_K[BK_BREATH]!;
}
