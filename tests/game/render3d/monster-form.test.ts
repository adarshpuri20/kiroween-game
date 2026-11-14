// monster-agents task 10.1: the form each of the four monsters shows.
// **Validates: Requirements 14.4, 14.6, 14.7, 14.12**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { flashOn, wolfyMaterial } from "../../../game/render3d/actors";
import { MONSTER_SETS } from "../../../game/render3d/monster-rigs";
import { MONSTER_COUNT, monsterForm } from "../../../game/render3d/monster-rigs";
import type { GameState } from "../../../game/sim/state";

const rate = DEFAULT_CONFIG.tickRate;

function stateWith(frightened: number, denWaits: number[] = [0, 0, 0, 0]): GameState {
  return { monsters: denWaits.map((denWait) => ({ denWait })), timers: { frightened } } as unknown as GameState;
}

describe("monsterForm", () => {
  it("there are four monsters", () => {
    expect(MONSTER_COUNT).toBe(4);
  });

  it("active with no timer, frightened while it runs, flash form in the final 2 s only", () => {
    for (let i = 0; i < 4; i++) {
      expect(monsterForm(stateWith(0), i, DEFAULT_CONFIG)).toBe("active");
      expect(monsterForm(stateWith(5 * rate), i, DEFAULT_CONFIG)).toBe("frightened");
      expect(monsterForm(stateWith(2 * rate + 1), i, DEFAULT_CONFIG)).toBe("frightened");
      expect(monsterForm(stateWith(2 * rate), i, DEFAULT_CONFIG)).toBe("frightenedFlash");
      expect(monsterForm(stateWith(1), i, DEFAULT_CONFIG)).toBe("frightenedFlash");
    }
  });

  it("the lit flash phase exists only in the final 2 s", () => {
    expect(flashOn(2 * rate + 1, rate, 0, false)).toBe(false);
    expect(flashOn(2 * rate, rate, 0, false)).toBe(true);
    expect(flashOn(2 * rate, rate, 10, false)).toBe(false);
  });

  it("no flash under Reduce_Motion: a steady bright tint", () => {
    for (let tick = 0; tick < 60; tick++) {
      expect(flashOn(rate, rate, tick, true)).toBe(false);
      expect(wolfyMaterial("frightenedFlash", false, true)).toBe("paleBright");
      expect(wolfyMaterial("frightenedFlash", true, true)).toBe("paleBright");
    }
  });

  it("den wins and is per monster; the den form differs from active", () => {
    const s = stateWith(5 * rate, [0, 30, 0, 0]);
    expect(monsterForm(s, 0, DEFAULT_CONFIG)).toBe("frightened");
    expect(monsterForm(s, 1, DEFAULT_CONFIG)).toBe("den");
    for (const set of MONSTER_SETS) {
      expect(set.heightM.den !== set.heightM.active || set.footprintM.den !== set.footprintM.active).toBe(true);
    }
  });
});
