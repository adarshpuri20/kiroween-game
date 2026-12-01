import { describe, expect, it } from "vitest";
import { resolveStage, STAGE_REGISTRY, type StageEntry } from "../../game/stages";
import { LOADING_LINE, loadingTitle, shellModel, stageOptions } from "../../game/ui/shell-model";

describe("loading screen", () => {
  it("shows a loading panel that names the Stage, with the spinner and no controls", () => {
    const id = stageOptions(STAGE_REGISTRY, "")[0]!.id;
    const m = shellModel({ screen: "loading", selectedStageId: id, startError: null, sim: null });
    expect(m.panel).toEqual({ visible: true, title: "Loading Gaslamp Quarter, San Diego…", resultLines: [LOADING_LINE], loading: true });
    expect(m.visibleControls).toEqual([]);
    expect(m.focusTarget).toBeNull();
    expect(m.badgeVisible).toBe(false);
    expect(m.liveMessage).toBe("Loading Gaslamp Quarter, San Diego…");
  });

  it("falls back to a plain title without a Stage name", () => {
    expect(loadingTitle(undefined)).toBe("Loading…");
  });

  it("the start panel has no spinner", () => {
    const m = shellModel({ screen: "start", selectedStageId: "", startError: null, sim: null });
    expect(m.panel.loading).toBeUndefined();
  });
});

describe("resolveStage cache", () => {
  it("parses each entry's preset once, however often the start screen lists the Stages", () => {
    let reads = 0;
    const base = STAGE_REGISTRY[0]!;
    const entry: StageEntry = { displayName: "Counted", loadPresetText: () => (reads++, base.loadPresetText()) };
    const a = resolveStage(entry);
    for (let i = 0; i < 50; i++) stageOptions([entry], "");
    const b = resolveStage(entry);
    expect(reads).toBe(1);
    expect(b).toBe(a);
    expect(a.ok).toBe(true);
  });

  it("gives the same Stage id as a fresh entry with the same preset (deterministic)", () => {
    const base = STAGE_REGISTRY[0]!;
    const fresh: StageEntry = { displayName: base.displayName, loadPresetText: base.loadPresetText };
    const x = resolveStage(base);
    const y = resolveStage(fresh);
    expect(x.ok && y.ok && x.value.stageId === y.value.stageId).toBe(true);
  });
});
