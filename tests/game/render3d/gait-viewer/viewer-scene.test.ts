// Gait_Viewer scene (task 15.8.1, Requirements 38.30, 38.31, 38.33, 38.35): the real rig, follower and walk, headless.
// **Validates: Requirements 38.30, 38.31, 38.33, 38.35, 38.36**
import { describe, expect, it } from "vitest";
import { framePose, projectedHeightPx, actorHeightM } from "../../../../game/render3d/gait-viewer/camera-frame";
import { DEFAULT_OPTIONS, type ViewerOptions } from "../../../../game/render3d/gait-viewer/controls";
import { buildViewerScene, stepViewer } from "../../../../game/render3d/gait-viewer/viewer-scene";
import { GAIT_ACTORS } from "../../../../game/render3d/characters/gait/gait-profile";

const DEG = Math.PI / 180;
const CANVAS = { width: 1080, height: 1729 };

describe("close camera", () => {
  it("frames every actor 300 to 500 px tall at 1080x1729, front and side, and centres it", () => {
    for (const actor of GAIT_ACTORS) {
      for (const side of [false, true]) {
        const at = { x: 37, y: 0, z: -12 };
        const pose = framePose(CANVAS, actor, side, at);
        const px = projectedHeightPx(pose, CANVAS, at, actorHeightM(actor));
        expect(px, `${actor} side=${side}`).toBeGreaterThan(300);
        expect(px, `${actor} side=${side}`).toBeLessThan(500);
        expect(pose.tiltDeg).toBe(side ? 80 : 50);
        expect(pose.target.x).toBe(at.x);
      }
    }
  });
});

function yawSteps(actor: ViewerOptions["actor"], seconds: number): { max: number; sharpMax: number; phase0: number; phase1: number; limb: number } {
  const v = buildViewerScene();
  const o: ViewerOptions = { ...DEFAULT_OPTIONS, actor };
  const slot = GAIT_ACTORS.indexOf(actor);
  let prev = 0, max = 0, sharpMax = 0;
  let limb = 0;
  stepViewer(v, 1 / 60, o);
  const phase0 = v.walks[slot]!.state.phase;
  for (let f = 0; f < seconds * 60; f++) {
    stepViewer(v, 1 / 60, o);
    const yaw = v.motion[slot]!.yaw;
    let d = Math.abs(yaw - prev) % (2 * Math.PI);
    if (d > Math.PI) d = 2 * Math.PI - d;
    if (f > 0) {
      max = Math.max(max, d);
      let gap = Math.abs(prev - v.facing) % (2 * Math.PI);
      if (gap > Math.PI) gap = 2 * Math.PI - gap;
      if (gap > 20 * DEG) sharpMax = Math.max(sharpMax, d);
    }
    prev = yaw;
    limb = Math.max(limb, Math.abs(v.walks[slot]!.pose.limb[0]!));
  }
  return { max: max / DEG, sharpMax: sharpMax / DEG, phase0, phase1: v.walks[slot]!.state.phase, limb };
}

describe("real chain, headless", () => {
  it("turns Woody at most 7 degrees per frame and the monsters at most 14 (Requirement 38.35)", () => {
    // The 7 degree cap acts while the drawn yaw is more than 20 degrees from the sim facing (turn-rate.ts); below that
    // the follower's own step applies (up to the 14 degree bound).
    const w = yawSteps("woody", 14);
    expect(w.sharpMax).toBeGreaterThan(6.9); // the cap is reached at the corners and the U-turn
    expect(w.sharpMax).toBeLessThanOrEqual(7.0001);
    expect(w.max).toBeLessThanOrEqual(14.0001);
    for (const m of ["wolfy", "drac", "mummie", "franky"] as const) {
      const r = yawSteps(m, 14);
      expect(r.sharpMax, m).toBeGreaterThan(13.5);
      expect(r.sharpMax, m).toBeLessThanOrEqual(14.0001);
    }
  });

  it("drives the real walk pose of every actor: the phase grows and the hip swings", () => {
    for (const a of GAIT_ACTORS) {
      const r = yawSteps(a, 3);
      expect(r.phase1, a).toBeGreaterThan(r.phase0 + 1);
      expect(r.limb, a).toBeGreaterThan(0.05);
    }
  });

  it("shows only the chosen actor", () => {
    const v = buildViewerScene();
    stepViewer(v, 1 / 60, { ...DEFAULT_OPTIONS, actor: "mummie" });
    expect(v.rigs.map((r) => r.root.visible)).toEqual([false, false, false, true, false]);
  });

  it("slow motion scales the loop and the walk, not the speed: a quarter of the phase in the same real time", () => {
    const run = (slow: number): number => {
      const v = buildViewerScene();
      const o = { ...DEFAULT_OPTIONS, actor: "franky" as const, slow };
      stepViewer(v, 1 / 60, o);
      for (let f = 0; f < 120; f++) stepViewer(v, 1 / 60, o);
      return v.walks[4]!.state.phase;
    };
    const ratio = run(0.25) / run(1);
    expect(ratio).toBeGreaterThan(0.2);
    expect(ratio).toBeLessThan(0.3);
  });

  it("frightened changes the monster's pace but leaves Woody alone", () => {
    const pace = (actor: "wolfy" | "woody", frightened: boolean): number => {
      const v = buildViewerScene();
      const o = { ...DEFAULT_OPTIONS, actor, frightened };
      for (let f = 0; f < 60; f++) stepViewer(v, 1 / 60, o);
      return Math.hypot(v.at.x, v.at.z);
    };
    expect(pace("wolfy", true)).toBeLessThan(pace("wolfy", false));
    expect(pace("woody", true)).toBeCloseTo(pace("woody", false), 6);
  });

  it("reduce motion snaps the yaw to the corner at once (as in play)", () => {
    const v = buildViewerScene();
    const o = { ...DEFAULT_OPTIONS, actor: "woody" as const, reduceMotion: true };
    let big = 0, prev = 0;
    for (let f = 0; f < 14 * 60; f++) {
      stepViewer(v, 1 / 60, o);
      const d = Math.abs(v.motion[0]!.yaw - prev);
      big = Math.max(big, Math.min(d, 2 * Math.PI - d));
      prev = v.motion[0]!.yaw;
    }
    expect(big / DEG).toBeGreaterThan(80);
  });
});
