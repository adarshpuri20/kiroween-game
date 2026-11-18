// Bug condition exploration (playtest-fixes task 1). Fails on unfixed code: ShellModel has no `panel`.
// **Validates: Requirements 2.1, 2.2, 2.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { NEW_HIGH_SCORE_TEXT } from "../../../game/render/overlays";
import type { GameState } from "../../../game/sim/state";
import type { StageEntry } from "../../../game/stages";
import { shellModel, type AppState } from "../../../game/ui/shell-model";
import { neighbourhoodId } from "../../../maze";
import { propConfig } from "../../support/prop-config";

type PanelView = { visible: boolean; title: string; resultLines: readonly string[] };
// `panel` does not exist on the unfixed ShellModel, so read it through a cast.
const panelOf = (state: AppState, registry: StageEntry[]): PanelView | undefined =>
  (shellModel(state, { registry }) as unknown as { panel?: PanelView }).panel;

const bbox = { south: 32.7, west: -117.17, north: 32.72, east: -117.15 };
const registry: StageEntry[] = [
  { displayName: "Alpha Town", loadPresetText: () => JSON.stringify({ shortName: "alpha", bbox, elements: [] }) },
];
const alphaId = neighbourhoodId("alpha", bbox);

const running = (sim: Partial<GameState>): AppState => ({
  screen: "running",
  selectedStageId: alphaId,
  startError: null,
  sim: sim as GameState,
});

describe("shellModel panel (bug condition)", () => {
  it("hides the panel on countdown, playing and paused", () => {
    fc.assert(
      fc.property(fc.constantFrom("countdown", "playing", "paused"), fc.nat(), (screen, score) => {
        const p = panelOf(running({ screen: screen as GameState["screen"], score }), registry);
        return p !== undefined && p.visible === false && p.title === "" && p.resultLines.length === 0;
      }),
      propConfig("panel hidden during a round"),
    );
  });

  it("game over shows title, final score, high score, and New high score! only when beaten", () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(100000), fc.nat(100000), (score, highScore, atStart) => {
        const p = panelOf(running({ screen: "gameOver", score, highScore, highScoreAtStart: atStart }), registry);
        if (!p) return false;
        const lines = [...p.resultLines];
        return (
          p.visible &&
          p.title === "The hunt is over." &&
          lines.includes(`Final score ${score}`) &&
          lines.includes(`High score ${Math.max(highScore, score)}`) &&
          lines.includes(NEW_HIGH_SCORE_TEXT) === score > atStart
        );
      }),
      propConfig("game over panel"),
    );
  });

  it("stage cleared shows title, score and stage label, and no picker", () => {
    const state = running({ screen: "stageCleared", score: 940 });
    const p = panelOf(state, registry);
    expect(p?.visible).toBe(true);
    expect(p?.title).toBe("Stage cleared!");
    expect([...(p?.resultLines ?? [])]).toEqual(expect.arrayContaining(["Score 940", "Alpha Town"]));
    expect(shellModel(state, { registry }).visibleControls).toEqual([]);
  });
});
