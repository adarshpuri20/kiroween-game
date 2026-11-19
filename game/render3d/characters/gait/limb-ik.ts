/**
 * Analytic two-bone IK in the sagittal plane (G.3, Requirement 38.1, 38.2). Pure and allocation-free.
 *
 * Angles are "from straight down, positive forward": a segment with angle `a` points along (sin a, -cos a) in
 * (forward, up). A point is given relative to the hip. The knee bends forward (`bend` = +1): the thigh is rotated
 * forward of the hip-to-target line and the shin comes back.
 *
 * Hot-path entry points (`twoBoneIO`, `hockTargetIO`) take and return numbers through one Float64Array: V8 boxes a
 * double passed to or returned from a call it does not inline, which would allocate every frame.
 */

/** A target farther than `(L1 + L2) x (1 + REACH_TOL)` counts as out of reach (the solve then uses the full length). */
export const REACH_TOL = 1e-3;

/** Angle from straight down, positive forward, of the vector (f, u). */
export function dirAngle(f: number, u: number): number {
  return Math.atan2(f, -u);
}

/** Area of a triangle with sides a, b, c by Kahan's numerically stable form of Heron's formula; 0 when degenerate. */
export function triangleArea(a: number, b: number, c: number): number {
  let x = a, y = b, z = c, t: number;
  if (x < y) { t = x; x = y; y = t; }
  if (y < z) { t = y; y = z; z = t; }
  if (x < y) { t = x; x = y; y = t; }
  const q = (x + (y + z)) * (z - (x - y)) * (z + (x - y)) * (x + (y - z));
  return q > 0 ? 0.25 * Math.sqrt(q) : 0;
}

/** I/O slots of `twoBoneIO`: inputs l1, l2, target forward, target up; outputs thigh and shin angles. */
export const IK_L1 = 0, IK_L2 = 1, IK_TF = 2, IK_TU = 3, IK_THIGH = 4, IK_SHIN = 5;

/**
 * Solves thigh and shin for the foot target relative to the hip, knee forward. Writes the absolute thigh and shin
 * angles into `io[IK_THIGH]`, `io[IK_SHIN]`. Returns 1 when the target is out of reach (beyond `REACH_TOL`, or closer
 * than the folded length), else 0. An out-of-reach target is pulled onto the reachable ring along the same
 * direction, so the angles are always finite.
 */
export function twoBoneIO(io: Float64Array): number {
  const l1 = io[IK_L1]!, l2 = io[IK_L2]!;
  let f = io[IK_TF]!, u = io[IK_TU]!;
  const maxD = l1 + l2;
  const minD = Math.abs(l1 - l2) + 1e-9;
  let d = Math.sqrt(f * f + u * u);
  let clamped = 0;
  if (d > maxD) {
    if (d > maxD * (1 + REACH_TOL)) clamped = 1;
    f *= maxD / d; u *= maxD / d; d = maxD;
  } else if (d < minD) {
    clamped = 1;
    if (d < 1e-12) { f = 0; u = -minD; } else { f *= minD / d; u *= minD / d; }
    d = minD;
  }
  // Angle at the hip between the hip-to-target line and the thigh: atan2 of the sine (from Kahan's stable Heron
  // area) and the cosine (law of cosines). acos loses about 1e-8 rad near a straight knee; this keeps 1e-15.
  const delta = Math.atan2(4 * triangleArea(l1, d, l2), l1 * l1 + d * d - l2 * l2);
  const thigh = Math.atan2(f, -u) + delta;
  io[IK_THIGH] = thigh;
  io[IK_SHIN] = Math.atan2(f - l1 * Math.sin(thigh), -(u + l1 * Math.cos(thigh)));
  return clamped;
}

/** Scalar wrapper of `twoBoneIO` for tests and build-time code: writes thigh, shin into `out[0]`, `out[1]`. */
export function twoBone(l1: number, l2: number, tf: number, tu: number, out: Float64Array): number {
  const io = new Float64Array(6);
  io[IK_L1] = l1; io[IK_L2] = l2; io[IK_TF] = tf; io[IK_TU] = tu;
  const c = twoBoneIO(io);
  out[0] = io[IK_THIGH]!; out[1] = io[IK_SHIN]!;
  return c;
}

/** Forward kinematics of the two-bone chain: writes the foot position relative to the hip into `out[0]` (forward), `out[1]` (up). */
export function twoBoneFoot(l1: number, l2: number, thigh: number, shin: number, out: Float64Array): void {
  out[0] = l1 * Math.sin(thigh) + l2 * Math.sin(shin);
  out[1] = -l1 * Math.cos(thigh) - l2 * Math.cos(shin);
}

/** I/O slots of `hockTargetIO`: inputs toe forward, toe up, foot length, foot angle, reach; outputs hock forward, hock up, angle. */
export const HK_TF = 0, HK_TU = 1, HK_LF = 2, HK_FOOT = 3, HK_REACH = 4, HK_F = 5, HK_U = 6, HK_ANGLE = 7;

/**
 * Foot link of a digitigrade leg. The toe (relative to the hip) is the contact; the hock sits `lf` behind it along
 * the foot direction `foot` (absolute angle, from straight down). When the flat foot would put the hock beyond `reach`
 * from the hip, the foot turns about the toe (heel lift) just enough to bring the hock to `reach`, choosing the
 * turn closest to `foot`.
 */
export function hockTargetIO(io: Float64Array): void {
  const tf = io[HK_TF]!, tu = io[HK_TU]!, lf = io[HK_LF]!, foot = io[HK_FOOT]!, reach = io[HK_REACH]!;
  let hf = tf - lf * Math.sin(foot);
  let hu = tu + lf * Math.cos(foot);
  let angle = foot;
  const d0 = Math.sqrt(hf * hf + hu * hu);
  const dw = Math.sqrt(tf * tf + tu * tu);
  if (d0 > reach && dw > 1e-9) {
    // |w + lf e| = reach with e = unit vector from toe to hock: w.e = (reach^2 - D^2 - lf^2) / (2 lf).
    const cphi = (reach * reach - dw * dw - lf * lf) / (2 * lf * dw);
    const phi = Math.acos(cphi < -1 ? -1 : cphi > 1 ? 1 : cphi);
    const base = Math.atan2(tu, tf);
    const e0f = hf - tf;
    const e0u = hu - tu;
    const a1 = base - phi, a2 = base + phi;
    const dot1 = Math.cos(a1) * e0f + Math.sin(a1) * e0u;
    const dot2 = Math.cos(a2) * e0f + Math.sin(a2) * e0u;
    const a = dot2 > dot1 ? a2 : a1;
    hf = tf + lf * Math.cos(a); hu = tu + lf * Math.sin(a);
    angle = Math.atan2(tf - hf, -(tu - hu));
  }
  io[HK_F] = hf; io[HK_U] = hu; io[HK_ANGLE] = angle;
}
