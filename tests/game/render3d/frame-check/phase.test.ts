// characters-feel-world task 14.1 (Requirements 37.1, 37.8, 37.9): the sample phase and the FC5 counting rule.
// **Validates: Requirements 37.1, 37.8, 37.9**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { FC5_COUNTED_PHASES, NOT_COUNTED_REASON, fc5Scope, phaseInfo, unknownPhase } from "../../../../game/render3d/frame-check/phase";
import type { Screen } from "../../../../game/sim/state";

const SCREENS: Screen[] = ["countdown", "playing", "paused", "stageCleared", "deathBeat", "gameOver"];

describe("phaseInfo", () => {
  it("counts only the playing phase", () => {
    expect(FC5_COUNTED_PHASES).toEqual(["playing"]);
    expect(phaseInfo({ screen: "playing", tick: 7 })).toEqual({ phase: "playing", label: "playing", tick: 7, counted: true });
    for (const s of SCREENS.filter((x) => x !== "playing")) expect(phaseInfo({ screen: s, tick: 1 }).counted).toBe(false);
  });

  it("labels the catch and game over as the glossary does", () => {
    expect(phaseInfo({ screen: "deathBeat", tick: 3 }).label).toBe("catch");
    expect(phaseInfo({ screen: "gameOver", tick: 3 }).label).toBe("game over");
  });

  it("an uncounted sample cites Requirement 3 criterion 1", () => {
    expect(phaseInfo({ screen: "gameOver", tick: 0 }).reason).toBe(NOT_COUNTED_REASON);
    expect(NOT_COUNTED_REASON).toContain("Requirement 3 criterion 1");
  });

  it("no drawn state is never counted", () => {
    const u = unknownPhase();
    expect(u.counted).toBe(false);
    expect(u.reason).toContain("Requirement 3 criterion 1");
  });

  it("Property 45: phase and tick come from the state; counted exactly for FC5_COUNTED_PHASES; uncounted carries a reason", () => {
    fc.assert(
      fc.property(fc.constantFrom(...SCREENS), fc.integer({ min: 0, max: 1_000_000 }), (screen, tick) => {
        const p = phaseInfo({ screen, tick });
        expect(p.phase).toBe(screen);
        expect(p.tick).toBe(tick);
        expect(p.counted).toBe(FC5_COUNTED_PHASES.includes(screen));
        if (!p.counted) expect(p.reason).toMatch(/Requirement 3 criterion 1/);
        else expect(p.reason).toBeUndefined();
      }),
    );
  });

  it("fc5Scope: a playing dip stays in the pass test; other screens are excluded and fc5.pass is untouched", () => {
    const actors = [{ pass: true, inconclusive: false }, { pass: false, inconclusive: false }, { pass: false, inconclusive: true }];
    const playing = fc5Scope(phaseInfo({ screen: "playing", tick: 5 }), actors);
    expect(playing).toEqual({ counted: true, status: ["pass", "fail", "inconclusive"], pass: false });
    expect(fc5Scope(phaseInfo({ screen: "playing", tick: 5 }), [actors[0]!, actors[2]!]).pass).toBe(true);
    for (const s of SCREENS.filter((x) => x !== "playing")) {
      const r = fc5Scope(phaseInfo({ screen: s, tick: 9 }), actors);
      expect(r.counted).toBe(false);
      expect(r.pass).toBeNull();
      expect(r.status).toEqual(["excluded", "excluded", "excluded"]);
      expect(r.reason).toContain("Requirement 3 criterion 1");
    }
    expect(actors[1]!.pass).toBe(false);
    expect(fc5Scope(unknownPhase(), actors).counted).toBe(false);
  });
});
