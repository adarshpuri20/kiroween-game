// Gate H first pass, finding 3: the introduction prompt lived on a wall-clock timer while the game runs on ticks, and the
// loop clamps one frame to 250 ms (15 ticks). On slow frames the prompt ended after about 15 ticks. The prompt now ends
// in render time (state.tick + alpha). Live path: a real round through buildScene/updateScene into the HUD layer, with a
// wall-clock timer that never fires, so only the render clock can hide the box.
// **Validates: Requirements 20.1, 20.2, 20.3, 20.4**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { INTRO_FULL_MS, INTRO_NAME_MS, INTRO_PROMPT_EVENT, INTRO_PROMPT_HIDE_EVENT } from "../../../../game/render3d/castle/intro-prompt";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import {
  bindIntroPrompt, INTRO_PROMPT_EVENT as HUD_EVENT, INTRO_PROMPT_HIDE_EVENT as HUD_HIDE_EVENT,
} from "../../../../game/ui/intro-prompt/intro-prompt-layer";
import { step } from "../../../../game/sim/step";
import { createRound, type GameState } from "../../../../game/sim/state";
import { makeCtx } from "../../../support/sim-run";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
const ctx = makeCtx(maze, { ...DEFAULT_CONFIG, catchRadius: -1 });
const TICKS_PER_MS = DEFAULT_CONFIG.tickRate / 1000;

function run(start: GameState, n: number): GameState[] {
  let s = start;
  const out = [s];
  for (let k = 0; k < n; k++) { s = step(s, ctx, []).state; out.push(s); }
  return out;
}

type Box = { hidden: boolean; dataset: Record<string, string | undefined>; textContent: string | null;
  style: { borderColor: string; transition: string }; classList: { toggle(n: string, on: boolean): void } };
const fake = (): Box => ({
  hidden: true, dataset: {}, textContent: "", style: { borderColor: "", transition: "" }, classList: { toggle() { /* none */ } },
});

/** Draws every `stride`-th state (a slow frame rate) and records, per frame, whether the box is shown. */
function drive(states: GameState[], stride: number): { ct: number; shown: boolean; name: string }[] {
  const source = new EventTarget();
  const box = fake(), nameEl = fake(), taglineEl = fake();
  bindIntroPrompt({
    box, nameEl, taglineEl, source, reduceMotion: () => false, setTimer: () => 1, clearTimer: () => undefined,
  });
  const h = buildScene(maze);
  h.castle.intro.dispatch = (e) => source.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: e }));
  h.castle.intro.hide = () => source.dispatchEvent(new Event(INTRO_PROMPT_HIDE_EVENT));
  const frames: { ct: number; shown: boolean; name: string }[] = [];
  try {
    let prev = states[0]!;
    for (let k = 0; k < states.length; k += stride) {
      const s = states[k]!;
      updateScene(h, prev, s, 0, false, s.tick);
      frames.push({ ct: s.tick, shown: !box.hidden, name: nameEl.textContent ?? "" });
      prev = s;
    }
  } finally {
    disposeScene(h);
  }
  return frames;
}

/** Checks the shown window of monster `i` (released at tick R, next monster at R + 120). */
function checkWindow(
  frames: { ct: number; shown: boolean; name: string }[], states: GameState[], i: number, name: string, ms: number,
  stride: number,
): void {
  const release = states.find((s) => s.monsters[i]!.released)!.tick;
  const next = release + 120;
  const seen = frames.find((f) => f.ct >= release)!.ct;
  const end = seen + ms * TICKS_PER_MS;
  const mine = frames.filter((f) => f.ct >= seen && f.ct < next);
  expect(mine.length).toBeGreaterThan(0);
  for (const f of mine) {
    if (f.ct < end) {
      expect(f.shown, `${name} frame ${f.ct} (stride ${stride}) still within ${ms} ms`).toBe(true);
      expect(f.name).toBe(name);
    } else {
      expect(f.shown, `${name} frame ${f.ct} (stride ${stride}) after ${ms} ms`).toBe(false);
    }
  }
  // within one frame: the first frame at or after the end is hidden, the last frame before it is shown
  // (when the next monster releases before a frame after the end exists, its own prompt covers the end: not observable)
  if (end + stride <= next) {
    const after = mine.find((f) => f.ct >= end);
    expect(after, `${name} has a frame after its end`).toBeDefined();
    expect(after!.ct - end).toBeLessThan(stride);
  }
}

describe("introduction prompt duration, live path", () => {
  it("mirrors the hide event name in the HUD layer", () => {
    expect(HUD_HIDE_EVENT).toBe(INTRO_PROMPT_HIDE_EVENT);
    expect(HUD_EVENT).toBe(INTRO_PROMPT_EVENT);
  });

  for (const stride of [1, 4, 15]) {
    it(`full prompts stay up for 1800 ms of game time at one frame per ${stride} tick(s)`, () => {
      const states = run(createRound(ctx, 0), 600);
      const frames = drive(states, stride);
      checkWindow(frames, states, 0, "Wolfy", INTRO_FULL_MS, stride);
      checkWindow(frames, states, 1, "Drac", INTRO_FULL_MS, stride);
    });

    it(`name-only prompts stay up for 1000 ms of game time at one frame per ${stride} tick(s)`, () => {
      const base = createRound(ctx, 0);
      const lifeTwo: GameState = { ...base, lives: DEFAULT_CONFIG.lives - 1 };
      const states = run(lifeTwo, 600);
      const frames = drive(states, stride);
      checkWindow(frames, states, 0, "Wolfy", INTRO_NAME_MS, stride);
      checkWindow(frames, states, 1, "Drac", INTRO_NAME_MS, stride);
    });
  }

  it("later state changes (the next monster releasing, released flags flipping) do not hide a shown prompt early", () => {
    const states = run(createRound(ctx, 0), 420);
    const frames = drive(states, 1);
    const release = states.find((s) => s.monsters[0]!.released)!.tick;
    const during = frames.filter((f) => f.ct >= release && f.ct < release + INTRO_FULL_MS * TICKS_PER_MS);
    expect(during.length).toBe(108);
    expect(during.every((f) => f.shown)).toBe(true);
  });
});
