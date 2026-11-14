// monster-agents, Property 16: Server on, off or slow gives equal Game_States
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { tickEventsArb } from "../../support/sim-run";
import { fakeClient, fakeClock, makeCoordinator, runWithCoordinator, type ClientMode } from "../../support/plan-ahead-run";
import { playingRound, releaseCtx } from "../../support/release-maze";
import { propConfig } from "../../support/prop-config";

const ctx = releaseCtx();
const modes: readonly ClientMode[] = ["correct", "none", "slow"];

describe("plan-ahead (Property 16)", () => {
  /** **Validates: Requirements 11.7, 18.10** */
  it("gives equal Game_States after every Tick with a correct, absent or slow server", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(tickEventsArb, { minLength: 1, maxLength: 400 }), async (events) => {
        const initial = playingRound(ctx, 0);
        const runs = [];
        for (const mode of modes) {
          const clock = fakeClock();
          const coordinator = makeCoordinator(ctx, fakeClient(mode, ctx, clock), clock, true, () => undefined);
          runs.push(await runWithCoordinator(ctx, initial, coordinator, events));
        }
        const [first, ...rest] = runs;
        for (const other of rest) {
          expect(other.states).toEqual(first?.states);
        }
      }),
      propConfig("monster-agents, Property 16: equal Game_States for server on, off and slow"),
    );
  });
});
