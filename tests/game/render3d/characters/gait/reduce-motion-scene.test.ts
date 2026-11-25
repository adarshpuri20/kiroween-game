// characters-feel-world task 15.6 (G.6): Reduce_Motion keeps a calmer walk, measured on the live scene path
// (`buildScene` + `updateScene`, so `applyWalk` runs as in the game). Eased channels are 0.4 times the normal ones, the
// stride, phase and stance rule are unchanged so planted feet stay planted, the tail and ears are still, and there is
// no screen motion. Updated on purpose: the old "Reduce_Motion pose is zero" tests are gone (15.5, Requirement 4.4).
// **Validates: Requirements 4.4, 38.11, 38.12**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../../game/config";
import { gaitProfile, MIN_CLEARANCE_FRAC, REDUCE_MOTION_SCALE, type GaitActor } from "../../../../../game/render3d/characters/gait/gait-profile";
import { YAW_SNAP_RAD } from "../../../../../game/render3d/characters/gait/walk-pose";
import type { ActorRig } from "../../../../../game/render3d/characters/rig";
import { buildScene, updateScene, type SceneHandle } from "../../../../../game/render3d/scene";
import { createRound, type GameState } from "../../../../../game/sim/state";
import type { Position } from "../../../../../planner/types";
import { buildMazeIndex, positionToXY } from "../../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../../support/synthetic-maze";
import { syntheticCity } from "../../../../support/synthetic-city";
import { footWorld } from "../../../../support/walk-harness";

const ACTORS: GaitActor[] = ["woody", "wolfy", "drac", "mummie", "franky"]; // scene slots 0..4
const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 300, seed: 0 });
const index = buildMazeIndex(maze);
const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
const c = maze.corridors[0]!;
const at = (distance: number): Position => ({ kind: "corridor", corridorId: c.id, distance });
const heading = (() => {
  const a = positionToXY(index, at(1)), b = positionToXY(index, at(2));
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
})();
const FRAMES = 150, WARM = 60;
const rigOf = (h: SceneHandle, s: number): ActorRig => (s === 0 ? h.woody : h.monsters[s - 1]!);

function state(tick: number, dist: (s: number) => number, over: Partial<GameState> = {}, hd = heading): GameState {
  return {
    ...base, tick, screen: "playing", ...over,
    woody: { ...base.woody, pos: at(dist(0)), heading: hd },
    monsters: base.monsters.map((m, i) => ({ ...m, denWait: 0, released: true, pos: at(dist(i + 1)) })),
  };
}

type Metric = { bob: [number, number]; shift: number; twist: number; roll: number; hip: [number, number]; knee: [number, number]; lift: number; sec: number };
const range = (m: [number, number], v: number): void => { m[0] = Math.min(m[0], v); m[1] = Math.max(m[1], v); };

/** Every actor walks its reference speed down one corridor for 2.5 s. Returns per-actor channel peaks and foot drift. */
function run(rm: boolean): { m: Metric[]; drift: number[]; still: boolean; h: SceneHandle } {
  const h = buildScene(maze, syntheticCity(maze));
  const m: Metric[] = ACTORS.map(() => ({ bob: [Infinity, -Infinity], shift: 0, twist: 0, roll: 0, hip: [Infinity, -Infinity], knee: [Infinity, -Infinity], lift: 0, sec: 0 }));
  const drift = ACTORS.map(() => 0);
  const prevFoot = ACTORS.map(() => new Map<number, { x: number; z: number }>());
  let still = true;
  let prev = state(0, () => 5);
  const p = { x: 0, y: 0, z: 0 };
  for (let f = 1; f <= FRAMES; f++) {
    const s = state(f, (k) => 5 + (f * gaitProfile(ACTORS[k]!, "active").refSpeedMps) / 60);
    updateScene(h, prev, s, 0, rm, f);
    prev = s;
    ACTORS.forEach((actor, k) => {
      const w = h.walks[k]!, rig = rigOf(h, k), pose = w.pose;
      if (f >= WARM) {
        const t = m[k]!;
        range(t.bob, pose.bobY); range(t.hip, pose.limb[0]!); range(t.knee, pose.limb[1]!);
        t.shift = Math.max(t.shift, Math.abs(pose.shiftZ)); t.twist = Math.max(t.twist, Math.abs(pose.twist));
        t.roll = Math.max(t.roll, Math.abs(pose.roll)); t.sec = Math.max(t.sec, Math.abs(pose.secondary));
        t.lift = Math.max(t.lift, pose.clearance - MIN_CLEARANCE_FRAC * gaitProfile(actor, "active").legLenM);
      }
      if (rm && (rig.rig.uTail.value !== 0 || rig.rig.uEar.value !== 0)) still = false;
      const now = new Map<number, { x: number; z: number }>();
      const tol = 0.05 * gaitProfile(actor, "active").strideM * rig.inner.scale.y;
      for (let l = 0; l < 4; l++) {
        if (!w.legs.active.has[l] || pose.contact[l] !== 1) continue;
        footWorld(actor, w.legs.active, l, pose, rig.inner.scale.y, rig.root.position.x, rig.root.position.z, rig.root.rotation.y, p);
        now.set(l, { x: p.x, z: p.z });
        const was = prevFoot[k]!.get(l);
        if (was && rm) drift[k] = Math.max(drift[k]!, Math.hypot(p.x - was.x, p.z - was.z) / tol);
      }
      prevFoot[k] = now;
    });
  }
  return { m, drift, still, h };
}

describe("Reduce_Motion calmer walk on the live scene path (G.6, Requirements 4.4, 38.11)", () => {
  const normal = run(false);
  const calm = run(true);

  it("bob, shift, twist and swing lift are 0.4 times the normal ones for every actor; the legs still move", () => {
    const rows: string[] = [];
    ACTORS.forEach((actor, k) => {
      const n = normal.m[k]!, r = calm.m[k]!;
      const bob = (r.bob[1] - r.bob[0]) / (n.bob[1] - n.bob[0]);
      const shift = r.shift / n.shift, twist = r.twist / n.twist, lift = r.lift / n.lift;
      const hip = (r.hip[1] - r.hip[0]) / (n.hip[1] - n.hip[0]), knee = (r.knee[1] - r.knee[0]) / (n.knee[1] - n.knee[0]);
      const sec = n.sec > 0 ? r.sec / n.sec : NaN;
      rows.push(`RM ratios ${actor}: bob ${bob.toFixed(3)} shift ${shift.toFixed(3)} twist ${twist.toFixed(3)} lift ${lift.toFixed(3)} secondary ${sec.toFixed(3)} | hip swing ${hip.toFixed(3)} knee flex ${knee.toFixed(3)} | roll ${r.roll.toFixed(4)} vs ${n.roll.toFixed(4)}`);
      for (const [name, v] of [["bob", bob], ["shift", shift], ["twist", twist], ["lift", lift]] as const) {
        expect(v, `${actor} ${name}`).toBeGreaterThan(REDUCE_MOTION_SCALE - 0.05);
        expect(v, `${actor} ${name}`).toBeLessThan(REDUCE_MOTION_SCALE + 0.05);
      }
      if (n.sec > 0) expect(sec, `${actor} secondary`).toBeCloseTo(REDUCE_MOTION_SCALE, 1);
      expect(r.roll, actor).toBeLessThanOrEqual(n.roll + 1e-12);
      expect(r.hip[1] - r.hip[0], `${actor} legs still swing`).toBeGreaterThan(0.1); // the stride is not scaled
      expect(r.knee[1] - r.knee[0], `${actor} knees still flex`).toBeGreaterThan(0);
    });
    console.log(rows.join("\n"));
  });

  it("planted feet do not move (drift 0 within the 0.05 x S x factor tolerance), with at least one foot down", () => {
    ACTORS.forEach((actor, k) => {
      expect(calm.drift[k]!, actor).toBeLessThanOrEqual(1);
      expect(calm.h.walks[k]!.pose.contact.some((v, i) => calm.h.walks[k]!.legs.active.has[i] && v === 1), actor).toBe(true);
    });
    console.log(`RM foot drift / tolerance: ${ACTORS.map((a, k) => `${a} ${calm.drift[k]!.toFixed(4)}`).join(", ")}`);
  });

  it("the tail and ears stay still, and the walk adds no camera, shake, flash or wobble output", () => {
    expect(calm.still).toBe(true);
    expect(calm.h.fx.nudgeM).toBe(0);
    const keys = Object.keys(calm.h.walks[0]!.pose).sort();
    expect(keys).toEqual(["amp", "bobY", "clearance", "contact", "limb", "phase", "pitch", "roll", "secondary", "shiftZ", "twist"].sort());
    // frightened monsters: no silhouette wobble under Reduce_Motion (x and z scales stay equal to y)
    const h = buildScene(maze, syntheticCity(maze));
    let prev = state(0, () => 5, { timers: { ...base.timers, frightened: 300 } });
    for (let f = 1; f <= 20; f++) {
      const s = state(f, (k) => 5 + f * 0.5 + k, { timers: { ...base.timers, frightened: 300 } });
      updateScene(h, prev, s, 0, true, f);
      prev = s;
      for (const mon of h.monsters) expect(mon.inner.scale.x).toBe(mon.inner.scale.y);
    }
  });

  it("Woody's turn under Reduce_Motion snaps the heading in one frame (Requirement 23.6) and the feet re-plant", () => {
    const h = buildScene(maze, syntheticCity(maze));
    let prev = state(0, () => 5);
    const east = { x: 1, y: 0 }, north = { x: 0, y: 1 };
    for (let f = 1; f <= 30; f++) {
      const s = state(f, (k) => 5 + f * 0.8 + k, {}, east);
      updateScene(h, prev, s, 0, true, f);
      prev = s;
    }
    const before = h.woody.root.rotation.y;
    const s = state(31, (k) => 5 + 31 * 0.8 + k, {}, north);
    updateScene(h, prev, s, 0, true, 31);
    const step = Math.abs(Math.atan2(Math.sin(h.woody.root.rotation.y - before), Math.cos(h.woody.root.rotation.y - before)));
    expect(step).toBeCloseTo(Math.PI / 2, 6); // 90 degrees in one frame, as the Reduce_Motion turn rule says
    expect(step).toBeGreaterThan(YAW_SNAP_RAD); // so the walk treats it as a snap and re-plants every foot
    const w = h.walks[0]!;
    expect(w.pose.contact.filter((v, i) => w.legs.active.has[i] && v === 1).length).toBeGreaterThanOrEqual(2);
    expect(h.motion[0]!.yaw).toBeCloseTo(h.woody.root.rotation.y, 12);
  });
});
