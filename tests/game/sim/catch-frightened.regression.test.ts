// Regression: frightened-catch-score-fix. Replays the recorded failing run of
// "Property 12: Frightened catch scores 200 once" (game-loop, Requirement 12).
import fc from "fast-check";
import { describe, it } from "vitest";
import { checkFrightenedCatch, frightenedCatchArb } from "../../support/frightened-catch-property";

describe("Regression: Property 12 seed 1776253171 path 49:43:1:1:1", () => {
  it("the recorded counterexample now passes", () => {
    fc.assert(fc.property(frightenedCatchArb, checkFrightenedCatch), {
      seed: 1776253171,
      path: "49:43:1:1:1",
      endOnFailure: true,
    });
  });
});
