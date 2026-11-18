// characters-feel-world task 1.5: Wolfy and Woody differ in silhouette and lightness under jittered viewing conditions.
// **Validates: Requirements 2.1, 2.2**
import fc from "fast-check";
import { Color, SRGBColorSpace } from "three";
import { describe, expect, it } from "vitest";
import { nextFacing } from "../../../../game/render3d/actors";
import { TILT_DEG } from "../../../../game/render3d/camera";
import { WOLFY, WOLFY_COLOURS } from "../../../../game/render3d/characters/wolfy";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { MONSTER_FRONT_YAW } from "../../../../game/render3d/monster-rigs";
import { propConfig } from "../../../support/prop-config";
import { FACINGS, maskIoU, silhouetteMask, type FacingName } from "../../../support/silhouette";

/** Side views (east, west), Requirement 2.1. Same value as WOLFY_WOODY_IOU_MAX in characters/wolfy.test.ts. */
const SIDE_IOU_MAX = 0.35;
/** North and south views: no pair of characters gets below 0.5 there (measured in task 1.4), so only the all-pairs limit applies (PAIR_IOU_MAX in silhouette.test.ts). */
const PAIR_IOU_MAX = 0.8;
/** Woody's body lightness floor (Requirement 2.2). */
const WOODY_BODY_L_MIN = 0.6;
/**
 * Wolfy fur lightness cap, same value as WOLFY_FUR_L_MAX in characters/wolfy.test.ts. Task 1.4 raised it from 0.35 to
 * 0.45 because no red-amber colour (hue 10-40 deg) at L <= 0.35 reaches the 3.3:1 contrast target.
 * Copied rather than imported: importing a test file would register its tests a second time.
 */
const WOLFY_FUR_L_MAX = 0.45;

const SIDE: FacingName[] = ["east", "west"];
const END: FacingName[] = ["north", "south"];
const WOLFY_YAW = MONSTER_FRONT_YAW[0]!;

function lightness(hex: string): number {
  const out = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(out, SRGBColorSpace);
  return out.l;
}

describe("Wolfy vs Woody", () => {
  it("Property 13: Wolfy and Woody differ in silhouette and lightness", () => {
    // Feature: characters-feel-world, Property 13: Wolfy and Woody differ in silhouette and lightness
    const worst = { side: 0, sideFacing: "" as string, end: 0, endFacing: "" as string };
    fc.assert(
      fc.property(
        fc.constantFrom(...SIDE, ...END),
        fc.double({ min: -0.05, max: 0.05, noNaN: true }), // yaw jitter, rad
        fc.double({ min: -3, max: 3, noNaN: true }),       // camera tilt jitter, degrees
        (facing, yawJitter, tiltJitter) => {
          const yaw = nextFacing(0, FACINGS[facing]) + yawJitter;
          const tilt = TILT_DEG + tiltJitter;
          const iou = maskIoU(silhouetteMask(WOODY, yaw, 0, tilt), silhouetteMask(WOLFY, yaw, WOLFY_YAW, tilt));
          const isSide = SIDE.includes(facing);
          const key = isSide ? "side" : "end";
          if (iou > worst[key]) { worst[key] = iou; worst[`${key}Facing`] = facing; }
          const limit = isSide ? SIDE_IOU_MAX : PAIR_IOU_MAX;
          expect(iou, `facing ${facing}, yaw ${yawJitter}, tilt ${tiltJitter}`).toBeLessThanOrEqual(limit);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 13: Wolfy and Woody differ in silhouette and lightness"),
    );
    const woodyBody = WOODY.active.find((p) => p.name === "body")!;
    expect(lightness(woodyBody.colour)).toBeGreaterThanOrEqual(WOODY_BODY_L_MIN);
    expect(lightness(WOLFY_COLOURS.fur)).toBeLessThanOrEqual(WOLFY_FUR_L_MAX);
    console.info(
      `Wolfy/Woody IoU worst over runs: side ${worst.side.toFixed(3)} (${worst.sideFacing}, limit ${SIDE_IOU_MAX}), ` +
        `north/south ${worst.end.toFixed(3)} (${worst.endFacing}, limit ${PAIR_IOU_MAX})`,
    );
  });
});
