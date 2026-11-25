// characters-feel-world task 2.7 (Requirement 20): introduction prompts. Pure rules, the release watcher, the live path
// through buildScene/updateScene, the HUD layer, the announcer wiring and the original-wording rule.
// **Validates: Requirements 20.1, 20.2, 20.3, 20.4, 20.5**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { createAnnouncer } from "../../../../game/audio/announcer";
import { bindTaglineSpeech } from "../../../../game/audio/tagline-speech";
import {
  INTRO_FULL_MS, INTRO_NAME_MS, INTRO_PROMPT_EVENT, introPromptEvent, MONSTER_TAGLINES, type IntroPromptEvent,
} from "../../../../game/render3d/castle/intro-prompt";
import { createIntroTracker, trackIntroReleases } from "../../../../game/render3d/castle/intro-release";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { bindIntroPrompt, INTRO_PROMPT_EVENT as HUD_EVENT } from "../../../../game/ui/intro-prompt/intro-prompt-layer";
import { MONSTER_ORDER } from "../../../../planner/monster-types";
import { step } from "../../../../game/sim/step";
import { createRound, type GameState } from "../../../../game/sim/state";
import { makeCtx } from "../../../support/sim-run";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
const ctx = makeCtx(maze, { ...DEFAULT_CONFIG, catchRadius: -1 });

function run(n: number): GameState[] {
  let s = createRound(ctx, 0);
  const out = [s];
  for (let k = 0; k < n; k++) { s = step(s, ctx, []).state; out.push(s); }
  return out;
}

describe("introPromptEvent", () => {
  it("is the full prompt on life 1 of stage 1", () => {
    const e = introPromptEvent("wolfy", 1, 1)!;
    expect(e).toMatchObject({ monster: "wolfy", name: "Wolfy", tagline: "The hunger never sleeps.", fullDisplay: true });
    expect(e.durationMs).toBe(INTRO_FULL_MS);
  });
  it("is name only on a later life or on stage 2, and shorter", () => {
    for (const [life, stage] of [[2, 1], [3, 1], [1, 2]] as const) {
      const e = introPromptEvent("wolfy", life, stage)!;
      expect(e.fullDisplay).toBe(false);
      expect(e.tagline).toBeNull();
      expect(e.durationMs).toBe(INTRO_NAME_MS);
      expect(e.durationMs).toBeLessThan(INTRO_FULL_MS);
    }
  });
  it("is null after stage 2", () => {
    expect(introPromptEvent("wolfy", 1, 3)).toBeNull();
    expect(introPromptEvent("franky", 1, 9)).toBeNull();
  });
  it("keeps the four taglines exactly as written (original wording)", () => {
    expect(MONSTER_TAGLINES).toEqual({
      wolfy: "The hunger never sleeps.",
      drac: "He comes for the warmth in your veins.",
      mummie: "She counts your steps.",
      franky: "Built from the best parts.",
    });
  });
  it("the HUD layer mirrors the event name", () => {
    expect(HUD_EVENT).toBe(INTRO_PROMPT_EVENT);
  });
});

describe("release watcher", () => {
  const states = run(760); // releases after ticks 301, 421, 541, 661

  it("fires once per monster, on the tick released first flips true, in monster order", () => {
    const seen: { e: IntroPromptEvent; tick: number }[] = [];
    let cur = 0;
    const t = createIntroTracker((e) => seen.push({ e, tick: cur }));
    for (const s of states) { cur = s.tick; trackIntroReleases(t, s, DEFAULT_CONFIG); }
    expect(seen.map((x) => x.e.monster)).toEqual([...MONSTER_ORDER]);
    seen.forEach((x, i) => {
      const first = states.find((s) => s.monsters[i]!.released)!;
      expect(x.tick).toBe(first.tick);
      expect(x.e.fullDisplay).toBe(true);
    });
  });

  it("a later life is name only, and a re-release after a catch does not prompt", () => {
    const seen: IntroPromptEvent[] = [];
    const t = createIntroTracker((e) => seen.push(e));
    const base = states[states.length - 1]!;
    const none = base.monsters.map((m) => ({ ...m, released: false }));
    const lifeTwo: GameState = { ...base, screen: "countdown", lives: DEFAULT_CONFIG.lives - 1, monsters: none };
    trackIntroReleases(t, lifeTwo, DEFAULT_CONFIG);
    const out: GameState = { ...lifeTwo, screen: "playing", monsters: base.monsters.map((m, i) => ({ ...m, released: i === 0 })) };
    trackIntroReleases(t, out, DEFAULT_CONFIG);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ monster: "wolfy", fullDisplay: false, tagline: null });
    // Wolfy is caught (den form) and released again: no second prompt.
    trackIntroReleases(t, { ...out, monsters: out.monsters.map((m, i) => ({ ...m, released: i === 0 ? false : m.released })) }, DEFAULT_CONFIG);
    trackIntroReleases(t, out, DEFAULT_CONFIG);
    expect(seen).toHaveLength(1);
  });

  it("does not fire for monsters already released when the first frame is seen", () => {
    const seen: IntroPromptEvent[] = [];
    const t = createIntroTracker((e) => seen.push(e));
    trackIntroReleases(t, states[states.length - 1]!, DEFAULT_CONFIG);
    expect(seen).toEqual([]);
  });
});

type FakeEl = { textContent: string | null; hidden: boolean; dataset: Record<string, string | undefined>;
  style: { borderColor: string; transition: string }; classList: { toggle(n: string, on: boolean): void; on: boolean } };
function fakeBox(): FakeEl {
  const classList = { on: false, toggle(_n: string, on: boolean) { classList.on = on; } };
  return { textContent: "", hidden: true, dataset: {}, style: { borderColor: "", transition: "" }, classList };
}

describe("HUD layer, live path", () => {
  it("the prompt element appears when the scene releases a monster, then hides after its duration", () => {
    const source = new EventTarget();
    const box = fakeBox(), nameEl = fakeBox(), taglineEl = fakeBox();
    const timers: { fn: () => void; ms: number }[] = [];
    bindIntroPrompt({
      box, nameEl, taglineEl, source, reduceMotion: () => false,
      setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => undefined,
    });
    expect(box.hidden).toBe(true);
    const h = buildScene(maze);
    h.castle.intro.dispatch = (e) => source.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: e }));
    try {
      const states = run(305);
      let shownAt = -1;
      states.forEach((s, k) => {
        updateScene(h, states[Math.max(0, k - 1)]!, s, 0, false, s.tick);
        if (shownAt < 0 && !box.hidden) shownAt = s.tick;
      });
      const release = states.find((s) => s.monsters[0]!.released)!.tick;
      expect(shownAt).toBe(release);
      expect(box.dataset.state).toBe("shown");
      expect(nameEl.textContent).toBe("Wolfy");
      expect(taglineEl.textContent).toBe("The hunger never sleeps.");
      // Wall-clock timer is only a safety net now; the render clock ends the prompt (intro-prompt-duration.test.ts).
      expect(timers[timers.length - 1]!.ms).toBeGreaterThan(INTRO_FULL_MS);
      timers[timers.length - 1]!.fn();
      expect(box.hidden).toBe(true);
    } finally {
      disposeScene(h);
    }
  });

  it("Reduce_Motion shows the same text with the fade switched off", () => {
    const source = new EventTarget();
    const box = fakeBox(), nameEl = fakeBox(), taglineEl = fakeBox();
    bindIntroPrompt({ box, nameEl, taglineEl, source, reduceMotion: () => true,
      setTimer: () => 1, clearTimer: () => undefined });
    source.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: introPromptEvent("drac", 1, 1) }));
    expect(box.hidden).toBe(false);
    expect(box.style.transition).toBe("none");
    expect(box.classList.on).toBe(true);
    expect(taglineEl.textContent).toBe(MONSTER_TAGLINES.drac);
  });

  it("a name-only prompt leaves the tagline empty", () => {
    const source = new EventTarget();
    const box = fakeBox(), nameEl = fakeBox(), taglineEl = fakeBox();
    bindIntroPrompt({ box, nameEl, taglineEl, source, reduceMotion: () => false, setTimer: () => 1, clearTimer: () => undefined });
    source.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: introPromptEvent("mummie", 2, 1) }));
    expect(nameEl.textContent).toBe("Mummie");
    expect(taglineEl.textContent).toBe("");
  });
});

describe("announcer wiring (Requirement 20.5)", () => {
  function engine(muted: boolean) {
    const spoken: string[] = [];
    return {
      spoken,
      out: { isMuted: () => muted, isUnlocked: () => true, getVolume: () => 1, play: () => undefined } as never,
      env: {
        synth: { speak: (u: { text?: string }) => spoken.push(String(u.text)), cancel: () => undefined },
        makeUtterance: (text: string) => ({ text, pitch: 0, rate: 0, volume: 0 }),
        target: null,
      },
    };
  }
  const fire = (source: EventTarget, e: IntroPromptEvent | null) =>
    source.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: e }));

  it("speaks the tagline when the announcer is on and says nothing when it is off", () => {
    for (const on of [true, false]) {
      const e = engine(false);
      const source = new EventTarget();
      bindTaglineSpeech(source, createAnnouncer({ settings: { isOn: () => on }, engine: e.out, env: e.env }));
      fire(source, introPromptEvent("franky", 1, 1));
      expect(e.spoken).toEqual(on ? ["Built from the best parts."] : []);
    }
  });
  it("says nothing for a name-only prompt", () => {
    const e = engine(false);
    const source = new EventTarget();
    bindTaglineSpeech(source, createAnnouncer({ settings: { isOn: () => true }, engine: e.out, env: e.env }));
    fire(source, introPromptEvent("franky", 2, 1));
    expect(e.spoken).toEqual([]);
  });
});
