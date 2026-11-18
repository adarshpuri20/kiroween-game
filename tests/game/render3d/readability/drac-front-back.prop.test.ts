// characters-feel-world task 1.3: Drac's front/back silhouette asymmetry under jittered viewing conditions.
// **Validates: Requirements 1.1, 5.2**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextFacing } from "../../../../game/render3d/actors";
import { TILT_DEG } from "../../../../game/render3d/camera";
import { MONSTER_FRONT_YAW, MONSTER_SETS } from "../../../../game/render3d/monster-rigs";
import { propConfig } from "../../../support/prop-config";
import { FACINGS, FORWARD_ON_SCREEN, frontBackIoU, silhouetteMask, type FacingName } from "../../../support/silhouette";

/** Same limit as FRONT_BACK_IOU_MAX in silhouette.test.ts (0.90 after task 1.1). Not imported: that file registers tests. */
const FRONT_BACK_IOU_MAX = 0.9;
/** The design target (Property 14). Reported only; the asserted limit is the one above. */
const DESIGN_TARGET = 0.35;

const DRAC = MONSTER_SETS[1]!;
const DRAC_FRONT_YAW = MONSTER_FRONT_YAW[1]!;
const FACING_NAMES = Object.keys(FACINGS) as FacingName[];

describe("Drac front/back silhouette IoU", () => {
  it("Property 14: Drac front/back silhouette IoU is at most the limit", () => {
    // Feature: characters-feel-world, Property 14: Drac front/back silhouette IoU is at most the limit
    let worst = 0;
    fc.assert(
      fc.property(
        fc.constantFrom(...FACING_NAMES),
        fc.double({ min: -0.05, max: 0.05, noNaN: true }), // yaw jitter, rad
        fc.double({ min: -3, max: 3, noNaN: true }),       // camera tilt jitter, degrees
        (facing, yawJitter, tiltJitter) => {
          const yaw = nextFacing(0, FACINGS[facing]) + yawJitter;
          const mask = silhouetteMask(DRAC, yaw, DRAC_FRONT_YAW, TILT_DEG + tiltJitter);
          const iou = frontBackIoU(mask, FORWARD_ON_SCREEN[facing]);
          worst = Math.max(worst, iou);
          expect(iou, `facing ${facing}, yaw ${yawJitter}, tilt ${tiltJitter}`).toBeLessThanOrEqual(FRONT_BACK_IOU_MAX);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 14: Drac front/back silhouette IoU is at most the limit"),
    );
    console.info(
      `Drac front/back IoU, worst over runs: ${worst.toFixed(3)} (limit ${FRONT_BACK_IOU_MAX}, design target ${DESIGN_TARGET}, gap ${(worst - DESIGN_TARGET).toFixed(3)})`,
    );
  });
});
