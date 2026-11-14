// Feature: game-loop, Property 12: Frightened catch scores 200 once
// **Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8, 18.7**
import fc from "fast-check";
import { describe, it } from "vitest";
import { checkFrightenedCatch, frightenedCatchArb } from "../../support/frightened-catch-property";
import { propConfig } from "../../support/prop-config";

describe("Property 12: Frightened catch scores 200 once", () => {
  it("a frightened catch adds 200 once, sends Wolfy to the Den for 180 Ticks, costs no life, then releases in the right mode", () => {
    fc.assert(fc.property(frightenedCatchArb, checkFrightenedCatch), propConfig("Property 12: Frightened catch scores 200 once"));
  });
});
