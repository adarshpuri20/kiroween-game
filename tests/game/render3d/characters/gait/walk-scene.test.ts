// characters-feel-world task 15.5 (G.4, G3 wiring): the Walk_Pose in the built scene. Death beat with no slide, idle
// and den breathing, the frightened scurry, Mummie's wraps turning with the shoulders, and Woody's turn rule.
// **Validates: Requirements 38.5, 38.7, 38.17, 38.18, 38.19, 4.1, 4.2, 4.4**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../../game/config";
import { createTravel } from "../../../../../game/render3d/characters/anim-rig";
import { gaitProfile } from "../../../../../game/render3d/characters/gait/gait-profile";
import { applyWalk, createActorWalk } from "../../../../../game/render3d/characters/gait/walk-apply";
import { JOINTS, limbKind } from "../../../../../game/render3d/characters/joints";
import { MUMMIE_SET } from "../../../../../game/render3d/characters/mummie";
import { createActorRig } from "../../../../../game/render3d/characters/rig";
import { createGradientMap } from "../../../../../game/render3d/characters/toon";
import { buildScene, updateScene, type SceneHandle } from "../../../../../game/render3d/scene";
import { createRound, type GameState } from "../../../../../game/sim/state";
import type { Position } from "../../../../../planner/types";
import { buildMazeIndex, positionToXY } from "../../../../../planner/maze-index";
import { riggedPoint } from "../../../../support/rigged-cpu";
import { buildSyntheticMaze } from "../../../../support/synthetic-maze";
import { syntheticCity } from "../../../../support/synthetic-city";
import { footWorld, SETS } from "../../../../support/walk-harness";
import { Vector2 } from "three";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const index = buildMazeIndex(maze);
const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
const c = maze.corridors[0]!;
const at = (distance: number): Position => ({ kind: "corridor", corridorId: c.id, distance });
const DT = 1 / 60;

/** Woody's heading along corridor `c` (maze Local_Plane), as the sim keeps it while he runs it. */
const heading = (() => {
  const a = positionToXY(index, at(1)), b = positionToXY(index, at(2));
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
})();

/** One frame: Woody at `pos`, heading along the corridor, the monsters where the round put them (60 ticks a second). */
function frame(h: SceneHandle, prevPos: Position, pos: Position, tick: number, screen: GameState["screen"] = "playing", rm = false): void {
  const prev: GameState = { ...base, tick: tick - 1, screen, woody: { ...base.woody, pos: prevPos, heading } };
  const state: GameState = { ...base, tick, screen, woody: { ...base.woody, pos, heading } };
  updateScene(h, prev, state, 0, rm, tick);
}

/** World position (x, z) of every planted foot of actor slot `s` this frame. */
function plantedFeet(h: SceneHandle, s: number, actor: "woody"): Map<number, { x: number; z: number }> {
  const w = h.walks[s]!;
  const legs = w.legs.active;
  const rig = h.woody;
  const out = new Map<number, { x: number; z: number }>();
  const p = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 4; k++) {
    if (!legs.has[k] || w.pose.contact[k] !== 1) continue;
    footWorld(actor, legs, k, w.pose, rig.inner.scale.y, rig.root.position.x, rig.root.position.z, rig.root.rotation.y, p);
    out.set(k, { x: p.x, z: p.z });
  }
  return out;
}

describe("death beat (Requirement 38.19)", () => {
  it("eases the walk to its stop pose in at most 0.25 s, holds the position and slides no planted foot", () => {
    const h = buildScene(maze, syntheticCity(maze));
    let d = 1;
    let prev = at(d);
    for (let t = 1; t <= 40; t++) { d += 0.6; const pos = at(d); frame(h, prev, pos, t); prev = pos; }
    expect(h.walks[0]!.pose.amp).toBeGreaterThan(0.99);
    const root = h.woody.root.position.clone();
    const feet0 = plantedFeet(h, 0, "woody");
    expect(feet0.size).toBeGreaterThanOrEqual(2);
    const phase = h.walks[0]!.state.phase;
    let amp = h.walks[0]!.pose.amp;
    let zeroAt = -1;
    for (let k = 1; k <= 30; k++) {
      frame(h, prev, prev, 40 + k, "deathBeat"); // the sim holds every actor during the beat
      expect(h.woody.root.position.distanceTo(root)).toBe(0); // rendered change = sim change = 0
      const a = h.walks[0]!.pose.amp;
      expect(amp - a).toBeLessThanOrEqual(1 / (0.15 * 60) + 1e-9);
      expect(a).toBeLessThanOrEqual(amp);
      if (a === 0 && zeroAt < 0) zeroAt = k;
      amp = a;
      // Feet planted when the beat began stay where they are (the phase is frozen, nothing steps).
      const feet = plantedFeet(h, 0, "woody");
      for (const [limb, p0] of feet0) {
        const p = feet.get(limb);
        expect(p, `limb ${limb} still planted`).toBeDefined();
        expect(Math.hypot(p!.x - p0.x, p!.z - p0.z)).toBeLessThanOrEqual(1e-6);
      }
    }
    expect(zeroAt).toBeGreaterThan(0);
    expect(zeroAt * DT).toBeLessThanOrEqual(0.25 + 1e-9);
    expect(h.walks[0]!.state.phase).toBe(phase);
  });
});

describe("idle and den breathing (Requirement 38.17)", () => {
  it("a standing actor breathes at most 0.01 of its height, keeps its phase and its feet planted", () => {
    const h = buildScene(maze, syntheticCity(maze));
    const still = at(5);
    frame(h, still, still, 1);
    const feet0 = plantedFeet(h, 0, "woody");
    const phase = h.walks[0]!.state.phase;
    const ys: number[] = [];
    let maxJoint = 0;
    const limb0 = Float32Array.from(h.walks[0]!.pose.limb);
    for (let t = 2; t <= 92; t++) {
      frame(h, still, still, t);
      ys.push(h.woody.inner.position.y);
      for (let i = 0; i < 16; i++) maxJoint = Math.max(maxJoint, Math.abs(h.walks[0]!.pose.limb[i]! - limb0[i]!));
      for (const [limb, p0] of feet0) {
        const p = plantedFeet(h, 0, "woody").get(limb)!;
        expect(Math.hypot(p.x - p0.x, p.z - p0.z)).toBeLessThanOrEqual(1e-6);
      }
    }
    const range = Math.max(...ys) - Math.min(...ys);
    const height = gaitProfile("woody", "active").heightM * h.woody.inner.scale.y;
    console.log(`IDLE woody: body range ${range.toFixed(4)} m (cap ${(0.01 * height).toFixed(3)} m), largest joint change ${maxJoint.toFixed(4)} rad`);
    expect(range).toBeGreaterThan(0);
    expect(range).toBeLessThanOrEqual(0.01 * height * 2 + 1e-9); // amplitude at most 0.01 of the height either way
    expect(h.walks[0]!.state.phase).toBe(phase);
  });

  it("a monster in the den breathes with its den height and its phase does not move", () => {
    const h = buildScene(maze, syntheticCity(maze));
    const den: GameState = { ...base, tick: 1, monsters: base.monsters.map((m, i) => (i === 2 ? { ...m, denWait: 500, released: true } : m)) }; // drawn on the street in den form
    updateScene(h, den, den, 0, false, 1);
    const ys: number[] = [];
    for (let t = 2; t <= 92; t++) {
      const s = { ...den, tick: t };
      updateScene(h, s, s, 0, false, t);
      ys.push(h.monsters[2]!.inner.position.y);
    }
    expect(h.walks[3]!.form).toBe("den");
    expect(h.walks[3]!.state.phase).toBe(0);
    const range = Math.max(...ys) - Math.min(...ys);
    expect(range).toBeGreaterThan(0);
    expect(range).toBeLessThanOrEqual(0.02 * gaitProfile("mummie", "den").denHeightM * h.monsters[2]!.inner.scale.y + 1e-9);
  });
});

describe("frightened scurry (Requirement 38.18)", () => {
  it.each(["wolfy", "drac", "mummie", "franky"] as const)("%s: the same path gives 1.3 times the phase in the frightened Form, on its own stub legs", (actor) => {
    const run = (form: "active" | "frightened") => {
      const rig = createActorRig(actor, SETS[actor], { gradientMap: createGradientMap(), viewportCss: new Vector2(1080, 1729) });
      const w = createActorWalk(actor, SETS[actor]);
      const travel = createTravel(1);
      for (let f = 0; f <= 120; f++) {
        applyWalk(w, rig, travel, 0, { x: f * 0.4, z: 0, yaw: 0, turnYaw: 0, factor: 1, form, held: false, moving: true, reduceMotion: false, tick: f, tSec: f * DT });
      }
      return w;
    };
    const a = run("active");
    const f = run("frightened");
    expect(f.state.phase / a.state.phase).toBeCloseTo(1.3, 6);
    expect(f.form).toBe("frightened");
    if (actor === "wolfy") {
      // Wolfy's frightened Form is a squat body with no rigged legs (design G.4): the scurry shows as body motion only.
      expect([...f.legs.frightened.has]).toEqual([0, 0, 0, 0]);
      expect(f.pose.limb.every((v) => v === 0)).toBe(true);
      expect(f.pose.amp).toBeGreaterThan(0.99);
      return;
    }
    // the frightened Form's own stub legs carry the pose (its leg rig, not the active one)
    for (let k = 0; k < 2; k++) expect(f.legs.frightened.has[k]).toBe(1);
    expect(f.pose.limb.slice(0, 8).some((v) => v !== 0)).toBe(true);
  });
});

describe("Mummie's wraps take the shoulder twist (task 15.5)", () => {
  it("the wrap root moves exactly with the shoulder next to it; before 15.5 it stayed and opened a gap", () => {
    const cfg = JOINTS.mummie;
    const twist = gaitProfile("mummie", "active").twistRad;
    for (const name of ["wrapLeft", "wrapRight"] as const) {
      const part = MUMMIE_SET.active.find((p) => p.name === name)!;
      const slot = part.rig!.limb!.slot;
      const [x, y, z] = part.pos;
      const wrap = { x, y, z };
      const torso = { x, y, z };
      riggedPoint(wrap, [limbKind(slot, 0), part.rig!.pivot[0], part.rig!.pivot[1], part.rig!.limb!.lat], [...part.rig!.limb!.knee, ...part.rig!.limb!.ankle], { cfg, twist });
      riggedPoint(torso, [0, 0, 0, 0], [0, 0, 0, 0], { cfg, twist });
      expect(Math.hypot(wrap.x - torso.x, wrap.y - torso.y, wrap.z - torso.z)).toBeLessThan(1e-9);
      // The gap the untwisted wrap would leave at the peak twist: the shoulder point moves this far, the wrap did not.
      const gap = Math.hypot(torso.x - x, torso.z - z);
      console.log(`WRAP ${name}: shoulder moves ${gap.toFixed(3)} m at the 0.14 rad twist peak; wrap radius ${part.size[0]} m`);
      expect(gap).toBeGreaterThan(part.size[0]); // so an untwisted wrap would visibly detach
    }
  });

  it("Woody's back legs (slots 2 and 3, +x frame) are not twisted", () => {
    const p = { x: -3, y: 9, z: 2 };
    riggedPoint(p, [limbKind(2, 0), -3, 6.8, 2], [-3, 3.4, -3, 0], { cfg: JOINTS.woody, twist: 0.1 });
    expect(p).toEqual({ x: -3, y: 9, z: 2 });
  });
});
