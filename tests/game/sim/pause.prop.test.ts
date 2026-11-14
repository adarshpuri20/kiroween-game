import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyEvents } from "../../../game/sim/apply-events";
import type { Dir, InputEvent } from "../../../game/sim/events";
import { createRound } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

// Feature: game-loop, Property 13: Pause and resume preserve the state
// **Validates: Requirements 5.11, 5.12, 5.13, 5.14**

const dirArb = fc.constantFrom<Dir>("up", "down", "left", "right");
const dirEventArb = dirArb.map((dir): InputEvent => ({ type: "dir", dir }));

/** Events that can arrive while paused and must change nothing: directions and blur. */
const pausedEventArb: fc.Arbitrary<InputEvent> = fc.oneof(
  dirEventArb,
  fc.constant<InputEvent>({ type: "blur" }),
);

/** A run of direction-only Ticks long enough to leave the countdown (180 Ticks) and play on. */
const runArb = fc.tuple(
  syntheticMazeArb,
  fc.array(fc.array(dirEventArb, { minLength: 0, maxLength: 1 }), { minLength: 185, maxLength: 420 }),
  fc.nat(),
  fc.constantFrom<"pause" | "blur">("pause", "blur"),
  fc.array(fc.array(pausedEventArb, { minLength: 0, maxLength: 3 }), { minLength: 0, maxLength: 30 }),
);

describe("Property 13: Pause and resume preserve the state", () => {
  it("pause or blur, paused frames, then pause restores the exact state", () => {
    fc.assert(
      fc.property(runArb, ([maze, ticks, pick, pauseKind, pausedFrames]) => {
        const ctx = makeCtx(maze);
        const run = runSim(ctx, createRound(ctx, 0), ticks);
        const playing = run.states.filter((s) => s.screen === "playing");
        fc.pre(playing.length > 0);
        const before = playing[pick % playing.length]!;

        // Pause (5.11) changes only the screen; no time passes.
        const paused = applyEvents(before, ctx, [{ type: pauseKind }]);
        expect(paused.screen).toBe("paused");
        expect(paused).toEqual({ ...before, screen: "paused" });

        // Paused frames: nothing changes, and blur or directions never resume (5.13).
        let current = paused;
        for (const events of pausedFrames) {
          const result = step(current, ctx, events);
          expect(result.state).toEqual(paused);
          expect(result.effects).toEqual([]);
          current = result.state;
        }
        expect(current.screen).toBe("paused");

        // Resume with pause (5.12): everything equals the state before pausing,
        // including the Frightened, Grace, Den_Wait and Replan timers (5.14).
        const resumed = applyEvents(current, ctx, [{ type: "pause" }]);
        expect(resumed.screen).toBe("playing");
        expect(resumed).toEqual(before);
        expect(resumed.timers).toEqual(before.timers);
      }),
      propConfig("Property 13: Pause and resume preserve the state"),
    );
  });

  it("pause and blur do nothing outside the playing Screen, and blur never resumes", () => {
    fc.assert(
      fc.property(runArb, ([maze, ticks, pick]) => {
        const ctx = makeCtx(maze);
        const run = runSim(ctx, createRound(ctx, 0), ticks);
        const all = [run.initial, ...run.states];
        const s = all[pick % all.length]!;
        const blurred = applyEvents(s, ctx, [{ type: "blur" }]);
        if (s.screen === "playing") {
          expect(blurred).toEqual({ ...s, screen: "paused" });
        } else {
          expect(blurred).toEqual(s);
          if (s.screen !== "paused") {
            expect(applyEvents(s, ctx, [{ type: "pause" }])).toEqual(s);
          }
        }
      }),
      propConfig("Property 13: pause and blur only from playing"),
    );
  });
});
