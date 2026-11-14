// Preservation (playtest-fixes task 2). Observed on unfixed code; must pass before and after the fix.
// **Validates: Requirements 3.1, 3.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { GameState } from "../../../game/sim/state";
import type { StageEntry } from "../../../game/stages";
import { shellModel, stageOptions, type AppState } from "../../../game/ui/shell-model";
import { neighbourhoodId } from "../../../maze";
import { propConfig } from "../../support/prop-config";

const bbox = { south: 32.7, west: -117.17, north: 32.72, east: -117.15 };
const presetText = (shortName: string): string => JSON.stringify({ shortName, bbox, elements: [] });

const stageArb = fc
  .array(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 4 })
  .map((names): StageEntry[] =>
    [...new Set(names)].map((n) => ({ displayName: `Stage ${n}`, loadPresetText: () => presetText(n) })),
  );

const idsOf = (registry: StageEntry[]): string[] =>
  registry.map((e) => {
    const parsed = JSON.parse(e.loadPresetText()) as { shortName: string };
    return neighbourhoodId(parsed.shortName, bbox);
  });

const running = (screen: GameState["screen"], selectedStageId: string): AppState => ({
  screen: "running",
  selectedStageId,
  startError: null,
  sim: { screen } as GameState,
});

describe("shellModel start screen preservation", () => {
  it("keeps controls, focus, options, high score line and error message", () => {
    fc.assert(
      fc.property(
        stageArb,
        fc.nat(3),
        fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: null }),
        fc.nat(100000),
        (registry, pick, startError, stored) => {
          const ids = idsOf(registry);
          const selectedStageId = ids[pick % ids.length]!;
          const state: AppState = { screen: "start", selectedStageId, startError, sim: null };
          const m = shellModel(state, { registry, highScoreOf: () => stored });
          const errorMessage = startError ?? "";
          expect(m.visibleControls).toEqual([
            "stagePicker",
            "play",
            "highScoreLine",
            ...(errorMessage !== "" ? ["errorArea"] : []),
          ]);
          expect(m.focusTarget).toBe("play");
          expect(m.liveMessage).toBe("");
          expect(m.errorMessage).toBe(errorMessage);
          expect(m.options).toEqual(stageOptions(registry, selectedStageId));
          expect(m.options.filter((o) => o.selected)).toHaveLength(1);
          expect(m.options.find((o) => o.selected)?.id).toBe(selectedStageId);
          expect(m.highScoreLine).toBe(`High score: ${stored}`);
        },
      ),
      propConfig("start screen model preserved"),
    );
  });

  it("an empty registry shows no high score line and no highScoreLine control", () => {
    const m = shellModel({ screen: "start", selectedStageId: "x", startError: null, sim: null }, { registry: [] });
    expect(m.visibleControls).toEqual(["stagePicker", "play"]);
    expect(m.highScoreLine).toBe("");
    expect(m.options).toEqual([]);
  });
});

describe("shellModel running screens preservation", () => {
  it("game over keeps its buttons, focus and live message", () => {
    fc.assert(
      fc.property(stageArb, (registry) => {
        const m = shellModel(running("gameOver", idsOf(registry)[0]!), { registry });
        expect(m.visibleControls).toEqual(["playAgain", "changeNeighbourhood"]);
        expect(m.focusTarget).toBe("playAgain");
        expect(m.liveMessage).toBe("Game over");
        expect(m.errorMessage).toBe("");
      }),
      propConfig("game over controls preserved"),
    );
  });

  it("countdown, playing and paused keep no controls and no focus target", () => {
    fc.assert(
      fc.property(stageArb, fc.constantFrom("countdown", "playing", "paused"), (registry, screen) => {
        const m = shellModel(running(screen as GameState["screen"], idsOf(registry)[0]!), { registry });
        expect(m.visibleControls).toEqual([]);
        expect(m.focusTarget).toBeNull();
        expect(m.liveMessage).toBe("");
      }),
      propConfig("round screens controls preserved"),
    );
  });

  it("stage cleared keeps the live message and no focus target", () => {
    const registry: StageEntry[] = [{ displayName: "A", loadPresetText: () => presetText("a") }];
    const m = shellModel(running("stageCleared", idsOf(registry)[0]!), { registry });
    expect(m.liveMessage).toBe("Stage cleared");
    expect(m.focusTarget).toBeNull();
  });
});
