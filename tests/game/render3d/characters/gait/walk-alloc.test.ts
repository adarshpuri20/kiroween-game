// Property 56 (no allocation): `stepWalkPose` allocates nothing per frame (task 15.7, Requirement 38.16).
// **Validates: Requirements 38.16**
//
// Method: median heap growth per frame over 7 batches of 20,000 frames after a 300,000-frame JIT warm-up
// (tests/support/alloc-growth.ts). A single before/after reading passes or fails by where a collection falls; the median
// does not. One boxed double per frame reads 16 bytes, and the 15.1 path read 40. The limit is 1 byte per frame.
// The file runs alone in the serial project and has no other test: the mixed inputs of other tests change the type
// feedback V8 optimises on, and then the same code boxes numbers (one run read 160 bytes per frame).
import { describe, expect, it } from "vitest";
import { GAIT_ACTORS, gaitProfile } from "../../../../../game/render3d/characters/gait/gait-profile";
import { createWalkPose, createWalkState, stepWalkPose, type WalkInput } from "../../../../../game/render3d/characters/gait/walk-pose";
import { medianGrowth } from "../../../../support/alloc-growth";
import { legRigOf } from "../../../../support/walk-harness";

const DT = 1 / 60;
const LIMIT_B_PER_FRAME = 1;

describe("Property 56: stepWalkPose allocates nothing per frame", () => {
  it("reads under 1 byte/frame of median heap growth for every actor, with and without legs, walking and idle", () => {
    const rows: string[] = [];
    for (const a of GAIT_ACTORS) for (const withLegs of [false, true]) for (const idle of [false, true]) {
      const p = gaitProfile(a, "active");
      const legs = withLegs ? legRigOf(a, "active") : undefined;
      const s = createWalkState();
      const out = createWalkPose();
      const f: WalkInput = {
        stepM: idle ? 0 : 0.7, dtSec: DT, speedMps: idle ? 0 : 42, factor: 2.2, yaw: 0.3, form: "active", held: false,
        reduceMotion: false, tick: 0, x: 0, z: 0,
      };
      const g = medianGrowth((k) => {
        f.tick = k; f.x = k * 0.6; f.yaw = 0.3 + 0.001 * (k % 100);
        stepWalkPose(s, p, f, out, legs);
      }, 300000, 7, 20000);
      rows.push(`${a} legs=${withLegs} idle=${idle}: ${g.bytesPerCall.toFixed(2)} B/frame`);
      expect(g.bytesPerCall, `${a} legs=${withLegs} idle=${idle}: batches ${g.batches}`).toBeLessThan(LIMIT_B_PER_FRAME);
    }
    console.log(`ALLOC\n${rows.join("\n")}`);
  }, 120000);
});
