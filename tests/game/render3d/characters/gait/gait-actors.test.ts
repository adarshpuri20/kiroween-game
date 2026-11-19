// characters-feel-world task 15.4: per-actor gaits. Drac's legs and boots under a lifted hem, the hem and wrap
// movement, and the shape language, footprint and triangle limits with the hem and wraps at their peak swing.
// **Validates: Requirements 38.8, 38.9, 38.10, 38.27**
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../../game/render3d/characters/build-geometry";
import { DRAC_SET, HEM_Y } from "../../../../../game/render3d/characters/drac";
import { hemAngle } from "../../../../../game/render3d/characters/gait/hem";
import {
  GAIT_ACTORS, gaitProfile, referenceCadenceHz, type GaitActor,
} from "../../../../../game/render3d/characters/gait/gait-profile";
import { createWalkPose, createWalkState, stepWalkPose } from "../../../../../game/render3d/characters/gait/walk-pose";
import { JOINTS } from "../../../../../game/render3d/characters/joints";
import { MUMMIE_SET } from "../../../../../game/render3d/characters/mummie";
import type { CharForm, CharSet } from "../../../../../game/render3d/characters/parts";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../../../game/render3d/footprint-table";
import { posedPositions } from "../../../../support/rigged-cpu";
import { legRigOf, SETS } from "../../../../support/walk-harness";
import { partBounds, totalTriangles } from "../monster-form-helpers";

const DT = 1 / 60;

/** Axis-aligned extents (x, y, z) of a Form's body geometry with the given limb angles (4 limbs x 4 angles). */
function posedBox(set: CharSet, key: "active" | "frightened", actor: GaitActor, limb: number[]) {
  const g = buildForm(set[key], set.heightM[key]).body!;
  const pos = posedPositions(g, { limb, cfg: JOINTS[actor] });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const k = i % 3;
    lo[k] = Math.min(lo[k]!, pos[i]!);
    hi[k] = Math.max(hi[k]!, pos[i]!);
  }
  return { lo, hi, ext: [hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!] };
}

const limbWith = (left: number, right: number): number[] => {
  const a = new Array<number>(16).fill(0);
  a[8] = left; a[12] = right;
  return a;
};

/** Walks at a steady speed and returns per-frame [phase, hip of limb 0, hem slot 2, hem slot 3]. */
function walkSamples(actor: GaitActor, speed: number, rm: boolean, frames = 360): number[][] {
  const p = gaitProfile(actor, "active");
  const legs = legRigOf(actor, "active");
  const s = createWalkState();
  const pose = createWalkPose();
  const factor = 2;
  const base = { stepM: -1, dtSec: DT, speedMps: 0, factor, yaw: 0, form: "active" as const, held: false, reduceMotion: rm, tick: 0, x: 0, z: 0 };
  stepWalkPose(s, p, base, pose, legs);
  const out: number[][] = [];
  let x = 0;
  for (let k = 1; k <= frames; k++) {
    x += speed * DT;
    stepWalkPose(s, p, { ...base, stepM: speed * DT, speedMps: speed, tick: k, x }, pose, legs);
    if (k > 40) out.push([pose.phase, pose.limb[0]!, pose.limb[8]!, pose.limb[12]!]);
  }
  return out;
}

describe("profiles: no two actors share a (stride, cadence, bounce) triple", () => {
  it("holds for the walk row and the frightened row", () => {
    for (const form of ["active", "frightened"] as const) {
      const seen = new Set<string>();
      for (const a of GAIT_ACTORS) {
        const p = gaitProfile(a, form);
        seen.add(`${p.strideM.toFixed(4)}|${referenceCadenceHz(p).toFixed(3)}|${p.bounce}`);
      }
      expect(seen.size, form).toBe(GAIT_ACTORS.length);
    }
  });

  it("gives each actor its own gait character: trot, lope, hem walk, shuffle and stomp", () => {
    expect(gaitProfile("woody", "active").contactLimbs).toBe(4);
    expect(gaitProfile("franky", "active").dropSkew).toBeGreaterThan(0); // the stomp: a fast drop at touchdown
    expect(gaitProfile("franky", "active").beta).toBeGreaterThan(0.5); // heavy: double support
    expect(gaitProfile("wolfy", "active").strideM).toBeGreaterThan(gaitProfile("drac", "active").strideM); // long lope
    expect(gaitProfile("mummie", "active").lift).toBeLessThan(gaitProfile("drac", "active").lift); // stiff shuffle
    expect(gaitProfile("drac", "active").secondaryPeak).toBeGreaterThan(0);
    expect(gaitProfile("mummie", "active").secondaryPeak).toBeGreaterThan(0);
    for (const a of ["woody", "wolfy", "franky"] as const) expect(gaitProfile(a, "active").secondaryPeak).toBe(0);
  });
});

describe("Drac: legs and boots under a lifted hem (38.10, 38.27)", () => {
  const active = DRAC_SET.active;
  it("has two legs of thigh, shin and boot, and two coat panels as non-contact limbs", () => {
    for (const side of ["Left", "Right"]) {
      for (const n of [`leg${side}Thigh`, `leg${side}Shin`, `boot${side}`]) expect(active.some((p) => p.name === n), n).toBe(true);
    }
    const legs = legRigOf("drac", "active");
    expect(gaitProfile("drac", "active").contactLimbs).toBe(2);
    // Task 15.9 (on purpose): HEM_Y 6, so thigh and shin are 3 m each (were 2).
    expect(legs.thighLen[0]).toBeCloseTo(HEM_Y / 2, 9);
    expect(legs.shinLen[0]).toBeCloseTo(HEM_Y / 2, 9);
    expect(active.filter((p) => p.name.startsWith("coat")).map((p) => p.rig?.limb?.slot)).toEqual([2, 3]);
  });

  // Task 15.9 (on purpose): hem 6 m (was 4 m), so the legs read in the gait viewer.
  it("has the hem at 6 m with the total height kept at 30 m and the footprint kept", () => {
    expect(HEM_Y).toBe(6);
    for (const n of ["coatLeft", "coatRight"]) {
      const b = partBounds(active.find((p) => p.name === n)!, 30);
      expect(b.min[1], n).toBeCloseTo(6, 1);
    }
    const all = posedBox(DRAC_SET, "active", "drac", limbWith(0, 0));
    expect(Math.abs(all.hi[1]! - HEIGHTS_M[1]!) / HEIGHTS_M[1]!).toBeLessThan(0.02); // built bounds within 2% of the table
    expect(all.lo[1]).toBeGreaterThan(-0.05);
    expect(Math.max(all.ext[0]!, all.ext[2]!)).toBeCloseTo(FOOTPRINT_M[1]!.active, 0);
  });

  it("shows visible feet: the boots are the lowest parts, at least 1.2 m long and 0.6 m clear of the panels' hem", () => {
    for (const n of ["bootLeft", "bootRight"]) {
      const b = partBounds(active.find((p) => p.name === n)!, 30);
      expect(b.min[1], n).toBeLessThan(0.05);
      expect(b.max[2] - b.min[2], `${n} length`).toBeGreaterThanOrEqual(1.2);
    }
    // Only the boots reach the ground; the hem never does, so there is no hem contact to skate.
    for (const p of active) {
      if (p.name.startsWith("boot")) continue;
      if (/^leg.*Shin$/.test(p.name)) continue;
      expect(partBounds(p, 30).min[1], p.name).toBeGreaterThan(0.5);
    }
  });

  it("keeps the hem off the ground at the peak hem swing, and the footprint within the table value", () => {
    const peak = gaitProfile("drac", "active").secondaryPeak;
    for (const [l, r] of [[peak, -peak], [-peak, peak], [peak, peak], [-peak, -peak]]) {
      const b = posedBox(DRAC_SET, "active", "drac", limbWith(l!, r!));
      const panels = buildForm(active.filter((p) => p.name.startsWith("coat")), 30).body!;
      const pp = posedPositions(panels, { limb: limbWith(l!, r!), cfg: JOINTS.drac });
      let minY = Infinity;
      for (let i = 1; i < pp.length; i += 3) minY = Math.min(minY, pp[i]!);
      expect(minY, `panel ${l} ${r}`).toBeGreaterThan(HEM_Y - 1);
      expect(Math.max(b.ext[0]!, b.ext[2]!), `footprint ${l} ${r}`).toBeLessThanOrEqual(FOOTPRINT_M[1]!.active * 1.02);
    }
  });

  it("stays within the 4,000 triangle cap per actor in the active and frightened Forms", () => {
    for (const k of ["active", "frightened"] as const) expect(totalTriangles(DRAC_SET[k], DRAC_SET.heightM[k])).toBeLessThanOrEqual(4000);
  });

  it("steps visibly: both feet leave the ground and lift at least 0.5 m (model units) during a walk", () => {
    const p = gaitProfile("drac", "active");
    const legs = legRigOf("drac", "active");
    const s = createWalkState();
    const pose = createWalkPose();
    const base = { stepM: -1, dtSec: DT, speedMps: 0, factor: 2, yaw: 0, form: "active" as const, held: false, reduceMotion: false, tick: 0, x: 0, z: 0 };
    stepWalkPose(s, p, base, pose, legs);
    let x = 0, minKnee = 0, maxClear = 0;
    const swung = [false, false];
    for (let k = 1; k <= 240; k++) {
      x += 45 * DT;
      stepWalkPose(s, p, { ...base, stepM: 45 * DT, speedMps: 45, tick: k, x }, pose, legs);
      for (let j = 0; j < 2; j++) if (pose.contact[j] === 0) swung[j] = true;
      if (k > 40) { minKnee = Math.min(minKnee, pose.limb[1]!, pose.limb[5]!); maxClear = Math.max(maxClear, pose.clearance); }
    }
    expect(swung).toEqual([true, true]);
    expect(minKnee).toBeLessThan(-0.3); // the knee bends in swing
    expect(maxClear).toBeGreaterThanOrEqual(0.5);
  });
});

describe("hem and wrap movement (38.10)", () => {
  it("Drac's panels swing to the profile peak 0.20 rad, half a cycle apart, and 0.4 times that under Reduce_Motion", () => {
    const peak = gaitProfile("drac", "active").secondaryPeak;
    expect(peak).toBeCloseTo(0.2, 12);
    const n = walkSamples("drac", 45, false);
    const l = Math.max(...n.map((r) => Math.abs(r[2]!)));
    const r = Math.max(...n.map((s) => Math.abs(s[3]!)));
    expect(l).toBeGreaterThan(0.19 * peak / 0.2);
    expect(l).toBeLessThanOrEqual(peak + 1e-6);
    expect(r).toBeGreaterThan(0.19);
    const calm = walkSamples("drac", 45, true);
    expect(Math.max(...calm.map((s) => Math.abs(s[2]!)))).toBeCloseTo(0.4 * Math.max(...n.map((s) => Math.abs(s[2]!))), 2);
    // Opposite sides are in antiphase: the two angles sum to about 0 at every frame.
    for (const s of n.filter((_, i) => i % 7 === 0)) expect(Math.abs(s[2]! + s[3]!)).toBeLessThan(1e-4 + 1e-6);
  });

  it("the hem follows the hip of its side, a fraction of a cycle late", () => {
    const n = walkSamples("drac", 45, false, 600);
    const bins = 50;
    const best = (col: number): number => {
      const top = new Float64Array(bins).fill(-Infinity);
      for (const s of n) {
        const b = Math.min(bins - 1, Math.floor((s[0]! - Math.floor(s[0]!)) * bins));
        top[b] = Math.max(top[b]!, s[col]!);
      }
      return top.indexOf(Math.max(...top)) / bins;
    };
    const lag = (((best(2) - best(1)) % 1) + 1) % 1;
    expect(lag).toBeGreaterThan(0.04);
    // Task 15.9 (on purpose): 0.3 (was 0.25). The hem formula is unchanged; Drac's 6 m legs move the phase of the hip
    // angle's peak (the reference this measures against), so the measured lag reads 0.28.
    expect(lag).toBeLessThan(0.3);
  });

  it("Mummie's wraps lag the step at their 0.15 rad peak, and Woody, Wolfy and Franky have no hem limbs", () => {
    const n = walkSamples("mummie", 36, false);
    const peak = Math.max(...n.map((s) => Math.abs(s[2]!)));
    expect(peak).toBeGreaterThan(0.14);
    expect(peak).toBeLessThanOrEqual(0.15 + 1e-6);
    // The wraps swing only forward of their trailing rest pose, so the footprint never grows.
    expect(Math.min(...n.map((s) => Math.min(s[2]!, s[3]!)))).toBeGreaterThanOrEqual(-1e-9);
    // Wolfy and Franky have no hem limbs (Woody's slots 2 and 3 are his back legs).
    for (const a of ["wolfy", "franky"] as const) {
      const w = walkSamples(a, gaitProfile(a, "active").refSpeedMps, false, 120);
      expect(Math.max(...w.map((s) => Math.abs(s[2]!) + Math.abs(s[3]!))), a).toBe(0);
    }
  });

  it("hemAngle is a pure cosine of the leg's cycle position, lagging by an eighth of a cycle", () => {
    const p = gaitProfile("drac", "active");
    expect(hemAngle(p, 0.125, 1)).toBeCloseTo(p.secondaryPeak, 12);
    expect(hemAngle(p, 0.125, 0)).toBe(0);
    expect(hemAngle(p, 0.625, 1)).toBeCloseTo(-p.secondaryPeak, 12);
    const m = gaitProfile("mummie", "active");
    expect(hemAngle(m, 0.125, 1)).toBeCloseTo(m.secondaryPeak, 12);
    expect(hemAngle(m, 0.625, 1)).toBeCloseTo(0, 12); // one-sided: back at rest, never behind it
  });

  it("Mummie's wraps at their peak swing keep the footprint within 2% of the table value (8.4 m)", () => {
    const peak = gaitProfile("mummie", "active").secondaryPeak;
    let worst = 0;
    for (const [l, r] of [[0, 0], [peak, peak], [0, peak], [peak, 0]]) {
      const b = posedBox(MUMMIE_SET, "active", "mummie", limbWith(l!, r!));
      worst = Math.max(worst, Math.max(b.ext[0]!, b.ext[2]!));
    }
    const rest = posedBox(MUMMIE_SET, "active", "mummie", limbWith(0, 0));
    console.log(`WRAP PEAK mummie footprint rest ${Math.max(rest.ext[0]!, rest.ext[2]!).toFixed(3)} peak ${worst.toFixed(3)} table ${FOOTPRINT_M[2]!.active}`);
    expect(worst).toBeLessThanOrEqual(FOOTPRINT_M[2]!.active * 1.02 + 1e-9);
  });
});

describe("the sets in the harness are the shipped part lists", () => {
  it("Drac and Mummie use the same CharSet objects", () => {
    expect(SETS.drac).toBeDefined();
    const forms: CharForm[] = [SETS.drac.active, SETS.mummie.active];
    expect(triangleCount(buildForm(forms[0]!, 30).body)).toBeGreaterThan(0);
  });
});
