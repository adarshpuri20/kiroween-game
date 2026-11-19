// Property 59 (task 15.7, design G.5b, Requirements 38.24, 38.25): the walk is readable at the play camera.
// On Gaslamp at the Portrait_Viewport (1080 x 1729, DPR 1) with the real `fitCamera` and the real `actorScaleFactor`,
// for every junction and every actor: foot travel (the ground distance a planted foot moves relative to the hip during
// one stance, `beta x S` model units times the factor, projected for the four axis headings) is at least 2 px, and the
// bob (peak-to-peak of the real `bobY` over one cycle times the factor, projected as a vertical step) is at least 1 px.
// Both floors are proposals for Forest. Under Reduce_Motion the bob is checked as 0.4 times the normal one instead.
// **Validates: Requirements 38.24, 38.25**
import { describe, expect, it } from "vitest";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG, type CameraPose } from "../../../../../game/render3d/camera";
import { gaitProfile, GAIT_ACTORS, type GaitActor } from "../../../../../game/render3d/characters/gait/gait-profile";
import { createWalkPose, createWalkState, stepWalkPose } from "../../../../../game/render3d/characters/gait/walk-pose";
import { WOODY_HEIGHT } from "../../../../../game/render3d/actors";
import { WOODY_FOOTPRINT_M } from "../../../../../game/render3d/characters/woody";
import { monsterFootprint } from "../../../../../game/render3d/monster-rigs";
import { ACTOR_REFERENCE_HEIGHT_M, actorScaleFactor } from "../../../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../../../game/render3d/streets";
import { mazeExtent } from "../../../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../../support/gaslamp";
import { legRigOf } from "../../../../support/walk-harness";

export const FOOT_TRAVEL_MIN_PX = 2;
export const BOB_MIN_PX = 1;
const CANVAS = { width: 1080, height: 1729 };
const DT = 1 / 60;
/** Monster slots in the scene: Wolfy 0, Drac 1, Mummie 2, Franky 3. */
const SLOT: Partial<Record<GaitActor, number>> = { wolfy: 0, drac: 1, mummie: 2, franky: 3 };
const HEADINGS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function fit(): CameraPose {
  const e = mazeExtent(gaslampMaze!);
  const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  return fitCamera({ minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad }, CANVAS, RENDER3D_MARGIN, TILT_DEG);
}

/** The factor the scene gives the actor at scene position (x, z): the same arguments as `scene.ts`. */
function factorOf(pose: CameraPose, a: GaitActor, x: number, z: number): number {
  const slot = SLOT[a];
  return slot === undefined
    ? actorScaleFactor(pose, CANVAS, x, z, WOODY_HEIGHT, WOODY_FOOTPRINT_M)
    : actorScaleFactor(pose, CANVAS, x, z, ACTOR_REFERENCE_HEIGHT_M, monsterFootprint(slot, "active"));
}

/** Peak-to-peak `bobY` (model units) over one cycle of the real walk at the actor's reference speed. */
function bobRange(a: GaitActor, factor: number, reduceMotion: boolean): number {
  const p = gaitProfile(a, "active");
  const legs = legRigOf(a, "active");
  const s = createWalkState();
  const out = createWalkPose();
  const base = {
    dtSec: DT, speedMps: p.refSpeedMps, factor, yaw: 0, form: "active" as const, held: false, reduceMotion, tick: 0,
  };
  stepWalkPose(s, p, { ...base, stepM: -1, speedMps: 0 }, out, legs);
  const stepM = p.refSpeedMps * DT;
  for (let k = 0; k < 40; k++) stepWalkPose(s, p, { ...base, stepM }, out, legs); // blend and lift gate reach 1
  const start = s.phase;
  let lo = Infinity, hi = -Infinity;
  while (s.phase - start < 1) {
    stepWalkPose(s, p, { ...base, stepM }, out, legs);
    lo = Math.min(lo, out.bobY); hi = Math.max(hi, out.bobY);
  }
  return hi - lo;
}

/** Screen distance (px) of a vertical step of `dyWorld` at ground point (x, z). */
function verticalPx(pose: CameraPose, x: number, z: number, dyWorld: number): number {
  const a = projectToCanvas(pose, CANVAS, { x, y: 0, z })!;
  const b = projectToCanvas(pose, CANVAS, { x, y: dyWorld, z })!;
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Smallest screen distance (px) between the two ends of the planted-foot travel, over the four axis headings. */
function footTravelPx(pose: CameraPose, a: GaitActor, x: number, z: number, factor: number): number {
  const p = gaitProfile(a, "active");
  const half = (p.beta * p.strideM * factor) / 2;
  let min = Infinity;
  for (const [dx, dz] of HEADINGS) {
    const f = projectToCanvas(pose, CANVAS, { x: x + dx * half, y: 0, z: z + dz * half })!;
    const b = projectToCanvas(pose, CANVAS, { x: x - dx * half, y: 0, z: z - dz * half })!;
    min = Math.min(min, Math.hypot(f.x - b.x, f.y - b.y));
  }
  return min;
}

describe("Property 59: foot travel and bob are readable at the play camera", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("every actor at every junction has foot travel of at least 2 px and bob of at least 1 px"), () => {
    const pose = fit();
    const minFoot = new Map<GaitActor, number>();
    const minBob = new Map<GaitActor, number>();
    const rmRatio = new Map<GaitActor, [number, number]>();
    const fails: string[] = [];
    const bobCache = new Map<string, number>();
    const range = (a: GaitActor, factor: number, rm: boolean): number => {
      const key = `${a}|${factor.toFixed(6)}|${rm}`;
      let v = bobCache.get(key);
      if (v === undefined) { v = bobRange(a, factor, rm); bobCache.set(key, v); }
      return v;
    };
    for (const j of gaslampMaze!.junctions) {
      const x = j.x, z = -j.y;
      for (const a of GAIT_ACTORS) {
        const factor = factorOf(pose, a, x, z);
        const foot = footTravelPx(pose, a, x, z, factor);
        const bobModel = range(a, factor, false);
        const bob = verticalPx(pose, x, z, bobModel * factor);
        const ratio = range(a, factor, true) / bobModel;
        minFoot.set(a, Math.min(minFoot.get(a) ?? Infinity, foot));
        minBob.set(a, Math.min(minBob.get(a) ?? Infinity, bob));
        const r = rmRatio.get(a) ?? [Infinity, -Infinity];
        rmRatio.set(a, [Math.min(r[0], ratio), Math.max(r[1], ratio)]);
        if (foot < FOOT_TRAVEL_MIN_PX) fails.push(`${a} junction ${j.id} foot travel ${foot.toFixed(2)} px (factor ${factor.toFixed(2)})`);
        if (bob < BOB_MIN_PX) fails.push(`${a} junction ${j.id} bob ${bob.toFixed(2)} px (factor ${factor.toFixed(2)})`);
      }
    }
    const lines = GAIT_ACTORS.map((a) =>
      `${a}: min foot travel ${minFoot.get(a)!.toFixed(2)} px, min bob ${minBob.get(a)!.toFixed(2)} px, Reduce_Motion bob ratio ${rmRatio.get(a)!.map((v) => v.toFixed(3)).join("..")}`);
    console.log(`SCREEN PX ${CANVAS.width}x${CANVAS.height} DPR 1, ${gaslampMaze!.junctions.length} junctions\n${lines.join("\n")}`);
    expect(fails.slice(0, 10)).toEqual([]);
    // Reduce_Motion: the bob is 0.4 times the normal one (the calmer walk), so the pixel floor does not apply.
    for (const a of GAIT_ACTORS) {
      const [lo, hi] = rmRatio.get(a)!;
      expect(lo, `${a} Reduce_Motion ratio`).toBeGreaterThan(0.35);
      expect(hi, `${a} Reduce_Motion ratio`).toBeLessThan(0.45);
      // The stride is not scaled, so foot travel under Reduce_Motion is the same number and meets 2 px (checked above).
    }
  });
});
