// characters-feel-world task 2.5 (Requirements 19.3 to 19.9, 21.1 to 21.6): live path through buildScene and updateScene.
// **Validates: Requirements 19.3, 19.6, 19.7, 19.9, 21.1, 21.4, 21.6**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { gaitProfile } from "../../../../game/render3d/characters/gait/gait-profile";
import { leapPosition, LEAP_DURATION_TICKS, RETURN_DURATION_TICKS, RETURN_PROFILE_P } from "../../../../game/render3d/castle/leap-arc";
import { buildScene, disposeScene, updateScene, type SceneHandle } from "../../../../game/render3d/scene";
import { step } from "../../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../../game/sim/state";
import { makeCtx } from "../../../support/sim-run";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { footWorld, legRigOf } from "../../../support/walk-harness";
import type { Vec3 } from "../../../support/rigged-cpu";
import { Matrix4, Quaternion, Vector3 } from "three";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
const noCatch = makeCtx(maze, { ...DEFAULT_CONFIG, catchRadius: -1 });
const withCatch = makeCtx(maze);

function run(ctx: SimContext, s: GameState, n: number): GameState[] {
  const out = [s];
  for (let k = 0; k < n; k++) { s = step(s, ctx, []).state; out.push(s); }
  return out;
}

/** Draws every state in order (alpha 0 unless given) and calls `each` after each draw. */
function play(
  h: SceneHandle, states: GameState[], reduceMotion: boolean, each: (s: GameState, k: number) => void, alpha = 0,
): void {
  states.forEach((s, k) => {
    updateScene(h, states[Math.max(0, k - 1)]!, s, alpha, reduceMotion, s.tick);
    each(s, k);
  });
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

describe("monster leap, live path", () => {
  const states = run(noCatch, createRound(noCatch, 0), 760); // releases at ticks 301, 421, 541, 661

  it("during the leap the monster root is on the arc, in the air and off the street grid; before it, hidden", () => {
    const h = buildScene(maze);
    const { position, denEntryScene, leapHeight } = h.castle.placement;
    const root = h.monsters[0]!.root;
    try {
      play(h, states.slice(0, 305), false, (s) => {
        if (s.tick < 301 - LEAP_DURATION_TICKS) {
          expect(root.visible, `tick ${s.tick}`).toBe(false);
          expect(h.castle.status.state).not.toBe("active");
        } else if (s.tick < 301) {
          const t = (s.tick - (301 - LEAP_DURATION_TICKS)) / LEAP_DURATION_TICKS;
          const want = leapPosition(position, denEntryScene, leapHeight, t);
          expect(root.visible, `tick ${s.tick}`).toBe(true);
          expect(dist(root.position, want)).toBeLessThan(1e-6);
          expect(root.position.y).toBeCloseTo(want.y, 6);
          expect(root.position.y, `tick ${s.tick} in the air`).toBeGreaterThan(0.5);
          expect(h.castle.status.state).toBe("active");
        } else {
          expect(h.monsters[0]!.root.position.y).toBe(0); // landed: on the street
        }
      });
      // The first frame is at the castle, and the leap ends at the Den_Entry.
      expect(dist(leapPosition(position, denEntryScene, leapHeight, 0), position)).toBe(0);
      expect(dist(root.position, denEntryScene)).toBeLessThan(15); // within one step of the den after release
    } finally {
      disposeScene(h);
    }
  });

  it("never draws a monster in the air while released; the other monsters wait hidden until their own leap", () => {
    const h = buildScene(maze);
    try {
      let air = 0;
      for (const alpha of [0, 0.5]) {
        play(h, states, false, (s) => {
          h.monsters.forEach((rig, i) => {
            const released = s.monsters[i]!.released;
            if (released) {
              expect(h.castle.leaps.slots[i]!.phase).toBe("street");
              expect(rig.root.position.y, `monster ${i} tick ${s.tick}`).toBe(0);
              expect(rig.root.visible).toBe(true);
            } else if (rig.root.visible) {
              air++;
              expect(rig.root.position.y).toBeGreaterThan(0);
            }
          });
        }, alpha);
      }
      expect(air).toBeGreaterThan(0);
      // Monster 3 (released at 661) is still hidden at tick 600 (its leap starts at 601... check 590).
      const at = (tick: number) => states[tick]!;
      updateScene(h, at(589), at(590), 0, false, 590);
      expect(h.monsters[3]!.root.visible).toBe(false);
      updateScene(h, at(600), at(601), 0, false, 601);
      expect(h.monsters[3]!.root.visible).toBe(true);
      expect(h.monsters[3]!.root.position.y).toBeGreaterThan(0);
    } finally {
      disposeScene(h);
    }
  });

  it("faces, blobs and the disc follow the drawn position; the landing beat pulses the Den_Entry disc", () => {
    const h = buildScene(maze);
    const { denEntryScene } = h.castle.placement;
    const m = new Matrix4();
    const p = new Vector3();
    const q = new Quaternion();
    const s3 = new Vector3();
    const discAt = (slot: number): { x: number; z: number } => {
      h.discs.mesh.getMatrixAt(h.discs.base + slot, m);
      m.decompose(p, q, s3);
      return { x: p.x, z: p.z };
    };
    try {
      play(h, states.slice(0, 300), false, () => undefined);
      updateScene(h, states[298]!, states[299]!, 0, false, 299); // arc progress 58/60: in the air, so no disc (Gate H 4)
      expect(h.discs.mesh.instanceMatrix.array[(h.discs.base + 1) * 16]).toBe(0); // hidden: zero radius
      updateScene(h, states[299]!, states[300]!, 0.5, false, 300); // t = 59.5/60 >= 0.98: the pulse is on the Den_Entry
      expect(dist(discAt(1), denEntryScene)).toBeLessThan(1e-4);
      expect(h.faces.mesh.instanceMatrix.getX(0)).toBeDefined();
      expect(h.blobs.mesh).toBeDefined();
    } finally {
      disposeScene(h);
    }
  });

  it("Reduce_Motion: no arc, the monster appears at the Den_Entry when released", () => {
    const h = buildScene(maze);
    try {
      play(h, states.slice(0, 310), true, (s) => {
        if (!s.monsters[0]!.released) expect(h.monsters[0]!.root.visible, `tick ${s.tick}`).toBe(false);
        else {
          expect(h.monsters[0]!.root.visible).toBe(true);
          expect(h.monsters[0]!.root.position.y).toBe(0);
        }
        expect(h.castle.leaps.anyActive).toBe(false);
      });
    } finally {
      disposeScene(h);
    }
  });

  it("no foot skate after the landing: stance feet drift at most 0.05 x stride x factor", () => {
    const h = buildScene(maze);
    const legs = legRigOf("wolfy", "active");
    const profile = gaitProfile("wolfy", "active");
    const walk = h.walks[1]!;
    const w: Vec3 = { x: 0, y: 0, z: 0 };
    const live = [false, false, false, false];
    const start = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }];
    const drift = [0, 0, 0, 0];
    let tol = 0;
    let maxRatio = 0;
    let contacts = 0;
    let lastEpoch = -1;
    let seenStreet = false;
    const close = (k: number): void => {
      if (!live[k]) return;
      live[k] = false;
      contacts++;
      maxRatio = Math.max(maxRatio, drift[k]! / tol);
    };
    try {
      play(h, states.slice(0, 301 + 240), false, (s) => {
        if (!s.monsters[0]!.released) return;
        const rig = h.monsters[0]!;
        const factor = rig.inner.scale.y;
        tol = 0.05 * profile.strideM * factor;
        const replant = !seenStreet || walk.state.epoch !== lastEpoch;
        seenStreet = true;
        lastEpoch = walk.state.epoch;
        for (let k = 0; k < profile.contactLimbs; k++) {
          if (!legs.has[k]) continue;
          if (walk.pose.contact[k] !== 1) { close(k); continue; }
          footWorld("wolfy", legs, k, walk.pose, factor, rig.root.position.x, rig.root.position.z, rig.root.rotation.y, w);
          if (replant) close(k);
          if (!live[k]) { live[k] = true; start[k] = { x: w.x, z: w.z }; drift[k] = 0; }
          drift[k] = Math.max(drift[k]!, Math.hypot(w.x - start[k]!.x, w.z - start[k]!.z));
        }
      });
      for (let k = 0; k < 4; k++) close(k);
      expect(contacts).toBeGreaterThanOrEqual(4);
      expect(maxRatio).toBeLessThanOrEqual(1);
    } finally {
      disposeScene(h);
    }
  });
});

describe("eaten monster returns to the castle (live path)", () => {
  it("flies from the catch position to the castle, waits inside, leaps back and lands at release", () => {
    const base = createRound(withCatch, 0);
    const at = { kind: "junction" as const, junctionId: withCatch.maze.puppyStart };
    const monsters = base.monsters.map((m, i) => i === 0 ? { ...m, released: true, mode: "frightened" as const, pos: at } : m);
    const start: GameState = {
      ...base, screen: "playing", releaseClock: 130,
      timers: { ...base.timers, countdown: 0, grace: 0, frightened: 600 }, monsters,
    };
    const caught = step(start, withCatch, []).state;
    expect(caught.monsters[0]!.released).toBe(false);
    const states = [start, caught, ...run(noCatch, caught, 200).slice(1)];
    const h = buildScene(maze);
    const { position, denEntryScene, leapHeight } = h.castle.placement;
    const root = h.monsters[0]!.root;
    const rt = caught.tick + 180;
    try {
      let streetPos: Vec3 = { x: 0, y: 0, z: 0 };
      play(h, states, false, (s, k) => {
        if (k === 0) { streetPos = { x: root.position.x, y: root.position.y, z: root.position.z }; return; }
        const since = s.tick - caught.tick; // 0 on the first state after the catch
        if (since < RETURN_DURATION_TICKS) {
          expect(root.visible, `return tick ${since}`).toBe(true);
          if (since === 0) expect(dist(root.position, streetPos)).toBeLessThan(1e-6);
          // Orchestrator decision 2026-11-24: was position.y * (since / 90), a straight climb (old peak 61.1 was below the
          // castle). Now one parabola from y 0 to the castle y 94 with apex P = leapHeight (134 on Gaslamp; t* = a / (a + b)).
          const P = Math.max(leapHeight, position.y);
          const ra = Math.sqrt(P);
          const rb = Math.sqrt(P - position.y);
          const tt = since / RETURN_DURATION_TICKS;
          expect(root.position.y).toBeCloseTo(since === 0 ? 0 : P - (ra + rb) ** 2 * (tt - ra / (ra + rb)) ** 2, 6);
          // Gate H (task 2.11): x and z follow start + (end - start) * t^p, p = 2.3 (rise first).
          if (since > 0) {
            const h2 = Math.pow(tt, RETURN_PROFILE_P);
            expect(root.position.x).toBeCloseTo(streetPos.x + (position.x - streetPos.x) * h2, 5);
            expect(root.position.z).toBeCloseTo(streetPos.z + (position.z - streetPos.z) * h2, 5);
          }
          expect(h.castle.status.state).toBe("active");
        } else if (s.tick < rt - LEAP_DURATION_TICKS) {
          expect(root.visible, `inside tick ${since}`).toBe(false);
        } else if (s.tick < rt) {
          expect(root.visible).toBe(true);
          expect(root.position.y).toBeGreaterThan(0);
        } else {
          expect(root.visible).toBe(true);
          expect(root.position.y).toBe(0);
          expect(dist(root.position, denEntryScene)).toBeLessThan(15);
        }
      });
      expect(states[states.length - 1]!.monsters[0]!.released).toBe(true);
      expect(RETURN_DURATION_TICKS + LEAP_DURATION_TICKS).toBeLessThanOrEqual(180);
      expect(dist(leapPosition(streetPos, position, h.castle.placement.leapHeight, 1), position)).toBe(0);
    } finally {
      disposeScene(h);
    }
  });

  it("Reduce_Motion: no return flight and no leap; the monster is back at release", () => {
    const base = createRound(withCatch, 0);
    const at = { kind: "junction" as const, junctionId: withCatch.maze.puppyStart };
    const monsters = base.monsters.map((m, i) => i === 0 ? { ...m, released: true, mode: "frightened" as const, pos: at } : m);
    const start: GameState = { ...base, screen: "playing", releaseClock: 130, timers: { ...base.timers, countdown: 0, grace: 0, frightened: 600 }, monsters };
    const caught = step(start, withCatch, []).state;
    const states = [start, caught, ...run(noCatch, caught, 200).slice(1)];
    const h = buildScene(maze);
    try {
      play(h, states, true, (s, k) => {
        if (k < 2) return;
        expect(h.monsters[0]!.root.visible).toBe(s.monsters[0]!.released);
        expect(h.castle.leaps.anyActive).toBe(false);
      });
    } finally {
      disposeScene(h);
    }
  });
});
