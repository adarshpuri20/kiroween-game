// characters-feel-world task 2.5 (Requirements 19.3, 19.9, 21.1, 21.4): release prediction against the real sim, the
// arc windows and the per-monster slot. **Validates: Requirements 19.3, 19.4, 19.9, 21.4, 21.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, ticks, type GameConfig } from "../../../../game/config";
import { castlePlacement } from "../../../../game/render3d/castle/castle-placement";
import {
  landingScale, LANDING_BEAT_TICKS, LANDING_PEAK_SCALE, LEAP_DURATION_TICKS, leapAt, leapPosition, leapT, leapWindows,
  predictReleaseTick, RETURN_DURATION_TICKS,
} from "../../../../game/render3d/castle/leap-arc";
import { createLeapMemory, stepLeapSlot } from "../../../../game/render3d/castle/leap-slot";
import { step } from "../../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../../game/sim/state";
import type { Maze } from "../../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { makeCtx } from "../../../support/sim-run";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const NO_CATCH: GameConfig = { ...DEFAULT_CONFIG, catchRadius: -1 };
const synthetic = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });

/** Runs `n` Ticks of `ctx` from `s`, returning the states (the first entry is `s`). */
function run(ctx: SimContext, s: GameState, n: number): GameState[] {
  const out = [s];
  for (let k = 0; k < n; k++) { s = step(s, ctx, []).state; out.push(s); }
  return out;
}

/** Compares every prediction with the tick at which the monster is first seen released (same reset epoch). */
function checkPredictions(states: GameState[], config: GameConfig): { checked: number; perMonster: number[] } {
  let checked = 0;
  const perMonster = [0, 0, 0, 0];
  for (let k = 0; k < states.length; k++) {
    const s = states[k]!;
    for (let i = 0; i < 4; i++) {
      if (s.monsters[i]!.released) continue;
      const p = predictReleaseTick(s, config, i);
      if (p === null) continue;
      let actual = -1;
      for (let j = k + 1; j < states.length; j++) {
        if (states[j]!.resetEpoch !== s.resetEpoch) break;
        if (states[j]!.monsters[i]!.released) { actual = states[j]!.tick; break; }
      }
      if (actual < 0) continue;
      expect(p, `monster ${i} at tick ${s.tick} (${s.screen})`).toBe(actual);
      checked++;
      perMonster[i]!++;
    }
  }
  return { checked, perMonster };
}

/** A playing state at clock 130 with Wolfy frightened and in range of Woody, monsters 0 and 1 released, 2 and 3 not. */
function frightenedCatchState(ctx: SimContext): GameState {
  const base = createRound(ctx, 0);
  const at = { kind: "junction" as const, junctionId: ctx.maze.puppyStart };
  const monsters = base.monsters.map((m, i) => i < 2
    ? { ...m, released: true, mode: i === 0 ? ("frightened" as const) : ("normal" as const), pos: i === 0 ? at : m.pos } : m);
  return { ...base, screen: "playing", releaseClock: 130, timers: { ...base.timers, countdown: 0, grace: 0, frightened: 600 }, monsters };
}

function scenarios(maze: Maze): void {
  const ctx = makeCtx(maze);
  const noCatch = makeCtx(maze, NO_CATCH);

  it("round start: predictions match the real release tick for all four monsters", () => {
    const states = run(noCatch, createRound(noCatch, 0), 760);
    const first = [0, 1, 2, 3].map((i) => states.find((s) => s.monsters[i]!.released)!.tick);
    // Countdown 180, Grace 120, Release_Interval 120: released states at 301, 421, 541, 661.
    expect(first).toEqual([301, 421, 541, 661]);
    expect([0, 1, 2, 3].map((i) => predictReleaseTick(states[0]!, DEFAULT_CONFIG, i))).toEqual(first);
    const r = checkPredictions(states, DEFAULT_CONFIG);
    expect(r.perMonster.every((n) => n > 100)).toBe(true);
  });

  it("after a life is lost: predictions match through the reset countdown, Grace and the clock", () => {
    const base = createRound(ctx, 0);
    const at = { kind: "junction" as const, junctionId: ctx.maze.puppyStart };
    const released = base.monsters.map((m) => ({ ...m, released: true, pos: at }));
    const start: GameState = { ...base, screen: "playing", releaseClock: 700, timers: { ...base.timers, countdown: 0, grace: 0 }, monsters: released };
    let states = run(ctx, start, 80); // catch beat, then the countdown
    const reset = states.findIndex((s) => s.screen === "countdown");
    expect(reset).toBeGreaterThan(0);
    expect(states[reset]!.resetEpoch).toBe(1);
    expect(states[reset]!.lives).toBe(2);
    expect(predictReleaseTick(states[reset - 1]!, DEFAULT_CONFIG, 0)).toBeNull(); // catch beat: no prediction
    states = [...states.slice(0, reset), ...run(noCatch, states[reset]!, 760)];
    const r = checkPredictions(states.slice(reset), DEFAULT_CONFIG);
    expect(r.perMonster.every((n) => n > 100)).toBe(true);
  });

  it("after a frightened catch: Den_Wait, the clock gap and Grace all agree with the sim", () => {
    const states = run(ctx, frightenedCatchState(ctx), 1);
    const caught = states[1]!;
    expect(caught.monsters[0]!.denWait).toBe(ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.denWait) - 1);
    expect(caught.monsters[0]!.released).toBe(false);
    const all = [states[0]!, ...run(noCatch, caught, 700)];
    // Wolfy: Den_Wait (180) is the larger term; monster 2 and 3 wait for the clock.
    expect(predictReleaseTick(caught, DEFAULT_CONFIG, 0)).toBe(caught.tick + 180);
    expect(predictReleaseTick(caught, DEFAULT_CONFIG, 2)).toBe(caught.tick + 109 + 1); // the catch Tick already advanced the clock to 131
    const r = checkPredictions(all.slice(1), DEFAULT_CONFIG);
    expect(r.perMonster[0]).toBeGreaterThan(100);
    expect(r.perMonster[2]).toBeGreaterThan(50);
    expect(r.perMonster[3]).toBeGreaterThan(50);
  });
}

describe("predictReleaseTick on a synthetic maze", () => scenarios(synthetic));
describe("predictReleaseTick on Gaslamp", () => {
  if (gaslampAvailable) scenarios(gaslampMaze!);
  else it.skip(gaslampName("predictReleaseTick on Gaslamp"), () => undefined);
});

describe("predictReleaseTick details", () => {
  const ctx = makeCtx(synthetic);
  it("is null for a released monster, a missing monster and the catch beat", () => {
    const s = createRound(ctx, 0);
    expect(predictReleaseTick({ ...s, monsters: s.monsters.map((m) => ({ ...m, released: true })) }, DEFAULT_CONFIG, 0)).toBeNull();
    expect(predictReleaseTick(s, DEFAULT_CONFIG, 9)).toBeNull();
    expect(predictReleaseTick({ ...s, screen: "deathBeat" }, DEFAULT_CONFIG, 0)).toBeNull();
  });

  it("is the same while paused as while playing (the clock stands still)", () => {
    const playing: GameState = { ...createRound(ctx, 0), screen: "playing", timers: { ...createRound(ctx, 0).timers, countdown: 0, grace: 90 } };
    expect(predictReleaseTick({ ...playing, screen: "paused" }, DEFAULT_CONFIG, 1)).toBe(predictReleaseTick(playing, DEFAULT_CONFIG, 1));
  });
});

describe("arc windows and the arc end", () => {
  it("leapT is 1 on the release tick and below 1 the tick before; Reduce_Motion gives 1", () => {
    const rt = 301;
    expect(leapT(rt - LEAP_DURATION_TICKS, rt, LEAP_DURATION_TICKS)).toBe(1);
    expect(leapT(rt - LEAP_DURATION_TICKS, rt - 1, LEAP_DURATION_TICKS)).toBeCloseTo(59 / 60, 12);
    expect(leapT(0, 0, 60, true)).toBe(1);
    expect(leapT(0, 5, 0)).toBe(1);
  });

  it("the leap is the last 60 ticks before the release; leapAt never reports an arc at or after it", () => {
    const w = leapWindows(0, 301, false);
    expect(w.leapDur).toBe(60);
    expect(leapAt(w, 240.99, false).phase).toBe("inside");
    expect(leapAt(w, 241, false)).toEqual({ phase: "leap", t: 0 });
    expect(leapAt(w, 300, false).t).toBeCloseTo(59 / 60, 12);
  });

  it("is shortened to the remaining ticks, and is skipped (appears at the Den_Entry) with none left", () => {
    const w = leapWindows(276, 301, false);
    expect(w.leapDur).toBe(25);
    expect(leapAt(w, 276, false)).toEqual({ phase: "leap", t: 0 });
    expect(leapT(301 - w.leapDur, 301, w.leapDur)).toBe(1);
    const none = leapWindows(301, 301, false);
    expect(none.leapDur).toBe(0);
    expect(leapAt(none, 301, false).phase).toBe("inside");
  });

  it("Reduce_Motion shows no arc and no return flight", () => {
    const w = leapWindows(0, 181, true);
    for (const ct of [0, 50, 100, 150, 180.9]) expect(leapAt(w, ct, true).phase).toBe("inside");
  });

  it("return plus leap fit in Den_Wait (180): 90 + 60 at the default, shortened return for shorter waits", () => {
    const w = leapWindows(1000, 1180, true);
    expect([w.returnDur, w.leapDur]).toEqual([RETURN_DURATION_TICKS, LEAP_DURATION_TICKS]);
    expect(leapAt(w, 1000, false)).toEqual({ phase: "return", t: 0 });
    expect(leapAt(w, 1089.5, false).phase).toBe("return");
    expect(leapAt(w, 1090, false).phase).toBe("inside");
    expect(leapAt(w, 1120, false).phase).toBe("leap");
    expect(leapWindows(0, 120, true)).toMatchObject({ returnDur: 60, leapDur: 60 });
    expect(leapWindows(0, 60, true)).toMatchObject({ returnDur: 0, leapDur: 60 });
    expect(leapWindows(0, 30, true)).toMatchObject({ returnDur: 0, leapDur: 30 });
  });

  it("property: return and leap never overlap and never run past the release", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 500 }), fc.boolean(), (start, room, caught) => {
        const w = leapWindows(start, start + room, caught);
        expect(w.returnDur + w.leapDur).toBeLessThanOrEqual(room);
        expect(w.waitStart + w.returnDur).toBeLessThanOrEqual(w.releaseTick - w.leapDur);
        if (w.leapDur > 0) expect(leapAt(w, start + room, false).t).toBe(1);
      }),
      { numRuns: 100 },
    );
  });

  // Orchestrator decision 2026-11-24: one parabola, max y = max(peakY, start.y, end.y). Old values: peak 61 gave 47 at
  // t = 0.5 (a straight line); peak 150 gave 103. New: peak 61 is raised to 94 (apex at the start, t* = 0) and gives 70.5;
  // peak 150 gives 150 - (sqrt(56) + sqrt(150))^2 (0.5 - t*)^2 with t* = sqrt(56) / (sqrt(56) + sqrt(150)).
  it("leapPosition: endpoints, apex at max(peakY, endpoints), flat when start = end = peak", () => {
    const a = { x: 0, y: 94, z: 0 };
    const b = { x: 100, y: 0, z: -50 };
    expect(leapPosition(a, b, 61, 0)).toEqual(a);
    expect(leapPosition(a, b, 61, 1)).toEqual(b);
    expect(leapPosition(a, b, 61, 0.5).y).toBeCloseTo(70.5, 9); // peak raised to the castle y 94, t* = 0
    const u = Math.sqrt(56);
    const v = Math.sqrt(150);
    const ts = u / (u + v);
    expect(leapPosition(a, b, 150, ts).y).toBeCloseTo(150, 9);
    expect(leapPosition(a, b, 150, 0.5).y).toBeCloseTo(150 - (u + v) ** 2 * (0.5 - ts) ** 2, 9);
    expect(leapPosition({ x: 0, y: 5, z: 0 }, { x: 1, y: 5, z: 0 }, 5, 0.5).y).toBe(5);
  });

  it("landingScale: 1 before t = 0.98, rises to the release, falls back over the beat; 1 under Reduce_Motion", () => {
    const rt = 301;
    expect(landingScale(rt - 5, rt, 60, false)).toBe(1);
    expect(landingScale(rt - 1.2, rt, 60, false)).toBeCloseTo(1, 9); // t = 0.98 exactly
    expect(landingScale(rt - 0.6, rt, 60, false)).toBeCloseTo(1 + (LANDING_PEAK_SCALE - 1) / 2, 9);
    expect(landingScale(rt, rt, 60, false)).toBeCloseTo(LANDING_PEAK_SCALE, 9);
    expect(landingScale(rt + LANDING_BEAT_TICKS, rt, 60, false)).toBe(1);
    expect(landingScale(rt, rt, 60, true)).toBe(1);
    expect(landingScale(rt, rt, 0, false)).toBe(1);
  });
});

describe("stepLeapSlot against a real run", () => {
  const noCatch = makeCtx(synthetic, NO_CATCH);
  const placement = castlePlacement(synthetic, { minX: -150, maxX: 150, minZ: -150, maxZ: 150 }, 5);

  it("never an arc once released; the arc ends on the release tick; no monster in the air while released", () => {
    const states = run(noCatch, createRound(noCatch, 0), 700);
    const mem = createLeapMemory();
    const drawn = { x: 0, y: 0, z: 0 };
    let leapSeen = [0, 0, 0, 0];
    for (const s of states) {
      for (const alpha of [0, 0.5, 0.999]) {
        for (let i = 0; i < 4; i++) {
          const slot = mem.slots[i]!;
          stepLeapSlot(slot, s, i, DEFAULT_CONFIG, placement, s.tick + alpha, false, drawn);
          if (s.monsters[i]!.released) expect(slot.phase).toBe("street");
          else if (slot.phase === "leap") leapSeen[i]!++;
          if (!s.monsters[i]!.released && slot.rt === s.tick + 1) expect(slot.t).toBeCloseTo((59 + alpha) / 60, 9);
        }
      }
    }
    expect(leapSeen.every((n) => n >= 60 * 3)).toBe(true); // 60 ticks, three alphas each
  });

  it("a slot first seen with 30 ticks left shortens the arc and starts at the castle", () => {
    const base = createRound(noCatch, 0);
    const s: GameState = { ...base, screen: "playing", tick: 500, timers: { ...base.timers, countdown: 0, grace: 29 } };
    const slot = createLeapMemory().slots[0]!;
    stepLeapSlot(slot, s, 0, DEFAULT_CONFIG, placement, 500, false, { x: 0, y: 0, z: 0 });
    expect(slot.rt).toBe(530);
    expect(slot.phase).toBe("leap");
    expect(slot.t).toBe(0);
    expect(slot.pos.y).toBeCloseTo(placement.position.y, 9);
    stepLeapSlot(slot, { ...s, tick: 529, timers: { ...s.timers, grace: 0 } }, 0, DEFAULT_CONFIG, placement, 529.999, false, { x: 0, y: 0, z: 0 });
    expect(slot.t).toBeGreaterThan(0.999);
  });

  it("Reduce_Motion: the slot stays inside until released", () => {
    const states = run(noCatch, createRound(noCatch, 0), 320);
    const slot = createLeapMemory().slots[0]!;
    for (const s of states) {
      stepLeapSlot(slot, s, 0, DEFAULT_CONFIG, placement, s.tick, true, { x: 0, y: 0, z: 0 });
      expect(slot.phase).toBe(s.monsters[0]!.released ? "street" : "inside");
    }
  });
});
