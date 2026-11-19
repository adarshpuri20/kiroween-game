// CPU mirror of `rigged()` in game/render3d/characters/rig-glsl.ts (task 15.2, design G.8). Same chain, same constants
// (joints.ts), so a test can pose built geometry exactly as the vertex shader does. Pure; allocation only in `posedPositions`.
import type { BufferGeometry } from "three";
import {
  ABDUCTION_MAX_RAD, decodeLimbKind, LIMB_ANGLES, LIMB_KIND_BASE, twistInPlace, TWIST_LIMB_SLOT, type JointConfig, JOINTS,
} from "../../game/render3d/characters/joints";

export type Vec3 = { x: number; y: number; z: number };

export type CpuPose = {
  /** 4 limbs x [hip, knee, ankle, abduction] (a `WalkPose.limb`). Missing = rest. */
  limb?: ArrayLike<number>;
  twist?: number;
  tail?: number;
  ear?: number;
  cfg?: JointConfig;
};

/** Standard counter-clockwise rotation of (a, b) about (ca, cb). */
export function rot2(a: number, b: number, ca: number, cb: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const da = a - ca;
  const db = b - cb;
  return [ca + c * da - s * db, cb + s * da + c * db];
}

/**
 * One vertex through the rig. `rig` = aRig (kind, pivot forward, pivot up, hip lateral), `lk` = aLimb
 * (knee forward, knee up, ankle forward, ankle up). Writes into `p`.
 */
export function riggedPoint(
  p: Vec3, rig: readonly number[], lk: readonly number[], pose: CpuPose,
): void {
  const cfg = pose.cfg ?? JOINTS.woody;
  const twist = pose.twist ?? 0;
  const k = rig[0]!;
  const twisted = (): void => twistInPlace(p, twist, cfg.hipY, cfg.shoulderY);
  if (k >= LIMB_KIND_BASE) {
    const d = decodeLimbKind(k);
    if (!d) return;
    const a = (i: number): number => pose.limb?.[d.slot * LIMB_ANGLES + i] ?? 0;
    const fz = cfg.fwdZ === 1;
    let f = fz ? p.z : p.x;
    let u = p.y;
    const lat = fz ? p.x : p.z;
    if (d.segment > 1) [f, u] = rot2(f, u, lk[2]!, lk[3]!, a(2));
    if (d.segment > 0) [f, u] = rot2(f, u, lk[0]!, lk[1]!, a(1));
    [f, u] = rot2(f, u, rig[1]!, rig[2]!, a(0));
    const b = Math.min(ABDUCTION_MAX_RAD, Math.max(-ABDUCTION_MAX_RAD, a(3)));
    const [l2, u2] = rot2(lat, u, rig[3]!, rig[2]!, b);
    if (fz) { p.x = l2; p.y = u2; p.z = f; } else { p.x = f; p.y = u2; p.z = l2; }
    // Coat panels and wraps of the +z-authored actors turn with the shoulders (task 15.5).
    if (fz && d.slot >= TWIST_LIMB_SLOT) twisted();
    return;
  }
  if (k !== 2 && k !== 3) { twisted(); return; }
  if (k === 2) {
    const c = Math.cos(pose.tail ?? 0);
    const s = Math.sin(pose.tail ?? 0);
    const dx = p.x - rig[1]!;
    const dz = p.z - rig[2]!;
    p.x = rig[1]! + c * dx + s * dz;
    p.z = rig[2]! - s * dx + c * dz;
    twisted();
    return;
  }
  const ang = pose.ear ?? 0;
  [p.x, p.y] = rot2(p.x, p.y, rig[1]!, rig[2]!, ang);
  twisted();
}

/** Every vertex of `geo` (needs aRig and aLimb) posed by `pose`, as a flat xyz array. */
export function posedPositions(geo: BufferGeometry, pose: CpuPose): Float32Array {
  const pos = geo.getAttribute("position");
  const rig = geo.getAttribute("aRig");
  const lk = geo.getAttribute("aLimb");
  const out = new Float32Array(pos.count * 3);
  const p: Vec3 = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < pos.count; i++) {
    p.x = pos.getX(i); p.y = pos.getY(i); p.z = pos.getZ(i);
    riggedPoint(p, [rig.getX(i), rig.getY(i), rig.getZ(i), rig.getW(i)], [lk.getX(i), lk.getY(i), lk.getZ(i), lk.getW(i)], pose);
    out[i * 3] = p.x; out[i * 3 + 1] = p.y; out[i * 3 + 2] = p.z;
  }
  return out;
}
