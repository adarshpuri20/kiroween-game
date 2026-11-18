import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, ticks, type GameConfig } from "../../../game/config";
import { releaseAt } from "../../../game/sim/release";
import { createRound, resetPositions, restartStage, type GameState } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import { playingRound, releaseCtx } from "../../support/release-maze";
import { runSim } from "../../support/sim-run";

const DEN = { kind: "junction", junctionId: 3 };
const releasedFlags = (s: GameState): boolean[] => s.monsters.map((m) => m.released);

describe("release clock", () => {
  it("releases Wolfy, Drac, Mummie and Franky at 0, 1, 2 and 3 Release_Intervals after Grace", () => {
    const ctx = releaseCtx();
    const interval = ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.releaseInterval);
    expect(interval).toBe(120);
    const { states } = runSim(ctx, playingRound(ctx, 0), 3 * interval + 5);
    // states[k] is the result of Tick k + 1; release of monster i happens in Tick i * interval + 1.
    expect(releasedFlags(states[0]!)).toEqual([true, false, false, false]);
    expect(releasedFlags(states[interval - 1]!)).toEqual([true, false, false, false]);
    expect(releasedFlags(states[interval]!)).toEqual([true, true, false, false]);
    expect(releasedFlags(states[2 * interval - 1]!)).toEqual([true, true, false, false]);
    expect(releasedFlags(states[2 * interval]!)).toEqual([true, true, true, false]);
    expect(releasedFlags(states[3 * interval - 1]!)).toEqual([true, true, true, false]);
    expect(releasedFlags(states[3 * interval]!)).toEqual([true, true, true, true]);
  });

  it("holds monsters at the Den Junction until their release, and moves them after", () => {
    const ctx = releaseCtx();
    const { states } = runSim(ctx, playingRound(ctx, 0), 130);
    for (const s of states.slice(0, 119)) {
      expect(s.monsters[1]!.pos).toEqual(DEN);
      expect(s.monsters[2]!.pos).toEqual(DEN);
      expect(s.monsters[3]!.pos).toEqual(DEN);
    }
    expect(states[0]!.monsters[0]!.pos).not.toEqual(DEN);
    expect(states[129]!.monsters[1]!.pos).not.toEqual(DEN);
  });

  it("starts only when Grace ends", () => {
    const ctx = releaseCtx();
    const { states } = runSim(ctx, playingRound(ctx, 30), 40);
    expect(releasedFlags(states[29]!)).toEqual([false, false, false, false]);
    expect(states[29]!.releaseClock).toBe(0);
    expect(releasedFlags(states[30]!)).toEqual([true, false, false, false]);
    expect(states[39]!.releaseClock).toBe(10);
  });

  it("takes the Release_Interval from the config", () => {
    const config: GameConfig = { ...DEFAULT_CONFIG, seconds: { ...DEFAULT_CONFIG.seconds, releaseInterval: 1 } };
    const ctx = releaseCtx(config);
    expect(releaseAt(config, 1)).toBe(60);
    expect(releaseAt(config, 3)).toBe(180);
    const { states } = runSim(ctx, playingRound(ctx, 0), 62);
    expect(releasedFlags(states[59]!)).toEqual([true, false, false, false]);
    expect(releasedFlags(states[60]!)).toEqual([true, true, false, false]);
  });

  it("takes the first off-beat plan at release (Drac moves in its release Tick)", () => {
    const ctx = releaseCtx();
    const { states } = runSim(ctx, playingRound(ctx, 0), 122);
    const drac = states[120]!.monsters[1]!;
    expect(drac.released).toBe(true);
    expect(drac.pos).not.toEqual(DEN);
    expect(drac.destKey).not.toBeNull();
  });

  it("restarts the clock and holds all four at the Den after a life loss", () => {
    const ctx = releaseCtx();
    const base = playingRound(ctx, 0);
    const caught: GameState = {
      ...base,
      releaseClock: 500,
      woody: { ...base.woody, pos: { kind: "corridor", corridorId: "B", distance: 40 } },
      monsters: base.monsters.map((m, i) => ({
        ...m,
        released: true,
        pos: { kind: "corridor", corridorId: "B", distance: i === 0 ? 42 : 900 },
      })),
    };
    const out = runSim(ctx, step(caught, ctx, []).state, 60).final; // the 60 Tick death beat, then the reset
    expect(out.lives).toBe(2);
    expect(out.screen).toBe("countdown");
    expect(out.releaseClock).toBe(0);
    for (const m of out.monsters) {
      expect(m.released).toBe(false);
      expect(m.pos).toEqual(DEN);
    }
  });

  it("restarts the clock and holds all four at the Den on reset and stage start", () => {
    const ctx = releaseCtx();
    const { final } = runSim(ctx, playingRound(ctx, 0), 400);
    expect(final.releaseClock).toBeGreaterThan(300);
    for (const next of [resetPositions(final, ctx), restartStage(final, ctx)]) {
      expect(next.releaseClock).toBe(0);
      expect(next.screen).toBe("countdown");
      for (const m of next.monsters) {
        expect(m.released).toBe(false);
        expect(m.pos).toEqual(DEN);
      }
    }
    expect(createRound(ctx, 0).releaseClock).toBe(0);
  });
});
