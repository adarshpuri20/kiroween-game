// monster-agents, Property 14: Release schedule
// **Validates: Requirements 9.3, 9.4, 9.5, 9.7**
import fc from "fast-check";
import { describe, it } from "vitest";
import { DEFAULT_CONFIG, ticks, type GameConfig } from "../../../game/config";
import { playingRound, releaseCtx } from "../../support/release-maze";
import { propConfig } from "../../support/prop-config";
import { runSim } from "../../support/sim-run";

const DEN = { kind: "junction", junctionId: 3 };

describe("monster-agents, Property 14: Release schedule", () => {
  it("monster i is released exactly when Grace is over and the clock reached i x interval; held ones sit at the Den", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 0, max: 40 }),
        fc.integer({ min: 1, max: 500 }),
        (intervalSeconds, grace, count) => {
          const config: GameConfig = {
            ...DEFAULT_CONFIG,
            seconds: { ...DEFAULT_CONFIG.seconds, releaseInterval: intervalSeconds },
          };
          const interval = ticks(config, intervalSeconds);
          const ctx = releaseCtx(config);
          const { states } = runSim(ctx, playingRound(ctx, grace), count);
          states.forEach((s, k) => {
            const tickNo = k + 1; // Tick that produced `s`
            s.monsters.forEach((m, i) => {
              const expected = tickNo >= grace + 1 + i * interval;
              if (m.released !== expected) throw new Error(`monster ${i} released=${m.released} at Tick ${tickNo}`);
              if (!m.released && JSON.stringify(m.pos) !== JSON.stringify(DEN)) {
                throw new Error(`held monster ${i} left the Den at Tick ${tickNo}`);
              }
            });
          });
        },
      ),
      propConfig("release schedule"),
    );
  });
});
