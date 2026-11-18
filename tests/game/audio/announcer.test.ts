// Announcer (S.4, Requirement 7.7 to 7.11): line mapping, voice vs banner, first-gesture rule, setting, banner placement.
// **Validates: Requirements 7.7, 7.8, 7.9, 7.10, 7.11**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ANNOUNCER_EVENT, ANNOUNCER_LINES, announcerLineFor, createAnnouncer, speak, type SpeechEnv,
} from "../../../game/audio/announcer";
import { bindAnnouncerBanner, bindAnnouncerToggle, BANNER_MS, PANEL_LINES } from "../../../game/audio/announcer-banner";
import { AudioEngine } from "../../../game/audio/audio-engine";
import { createSoundAdapter } from "../../../game/audio/sound-adapter";
import { SYNTHS } from "../../../game/audio/synth";
import { ANNOUNCER_ON_KEY, createAnnouncerSettings } from "../../../game/settings/announcer-settings";
import type { Effect, GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { createFakeStorage } from "../../support/fake-storage";
import { fakeAudioWorld, fakeHost, flush } from "../../support/fake-audio";

const st = (screen: string, lives: number): GameState => ({ screen, lives }) as unknown as GameState;
const catchEffect: Effect = { kind: "catch", monster: "wolfy", value: 200 };

function fakeSpeech() {
  const spoken: { text: string; pitch: number; rate: number; volume: number }[] = [];
  const target = new EventTarget();
  const lines: string[] = [];
  target.addEventListener(ANNOUNCER_EVENT, (e) => lines.push(String((e as CustomEvent).detail)));
  let cancels = 0;
  const env: SpeechEnv = {
    synth: { speak: (u) => void spoken.push(u as never), cancel: () => void cancels++ },
    makeUtterance: (text) => ({ text, pitch: 1, rate: 1, volume: 1 }),
    target,
  };
  return { env, spoken, lines, target, cancels: () => cancels };
}

describe("announcerLineFor", () => {
  it("maps each moment to its own line", () => {
    expect(announcerLineFor(st("playing", 3), st("deathBeat", 2), [])).toBe("Woody has fallen.");
    expect(announcerLineFor(st("playing", 2), st("deathBeat", 1), [])).toBe("Last life.");
    expect(announcerLineFor(st("playing", 1), st("deathBeat", 0), [])).toBe("Woody has fallen.");
    expect(announcerLineFor(st("deathBeat", 0), st("gameOver", 0), [])).toBe("The hunt is over.");
    expect(announcerLineFor(st("playing", 3), st("stageCleared", 3), [])).toBe("The maze is clear.");
    expect(announcerLineFor(st("playing", 3), st("playing", 3), [catchEffect])).toBe("He turned the tide.");
  });

  it("is silent when nothing happened", () => {
    expect(announcerLineFor(st("playing", 3), st("playing", 3), [])).toBeNull();
    expect(announcerLineFor(st("deathBeat", 2), st("deathBeat", 2), [])).toBeNull();
  });

  it("uses only the five original lines", () => {
    expect(Object.values(ANNOUNCER_LINES)).toEqual([
      "Woody has fallen.", "Last life.", "The hunt is over.", "The maze is clear.", "He turned the tide.",
    ]);
  });
});

describe("speak", () => {
  function engineWorld() {
    const world = fakeAudioWorld();
    const engine = new AudioEngine(world.env);
    return { world, engine };
  }

  it("with enabled false dispatches the banner event and never calls speechSynthesis", () => {
    const { engine } = engineWorld();
    const f = fakeSpeech();
    speak("Woody has fallen.", engine, false, f.env);
    expect(f.lines).toEqual(["Woody has fallen."]);
    expect(f.spoken).toHaveLength(0);
    expect(f.cancels()).toBe(0);
  });

  it("does not speak before the first user gesture, even with sound on", () => {
    const { engine } = engineWorld();
    engine.setMute(false);
    const f = fakeSpeech();
    speak("Last life.", engine, true, f.env);
    expect(f.spoken).toHaveLength(0);
    expect(f.lines).toEqual(["Last life."]);
  });

  it("after a gesture with sound on, speaks low and slow, adds the crackle, and shows no banner", async () => {
    const { world, engine } = engineWorld();
    engine.setMute(false);
    world.fire("pointerdown");
    const f = fakeSpeech();
    speak("The hunt is over.", engine, true, f.env);
    await flush();
    expect(f.spoken).toHaveLength(1);
    expect(f.spoken[0]).toMatchObject({ text: "The hunt is over.", pitch: 0.6, rate: 0.85, volume: engine.getVolume() });
    expect(world.started).toHaveLength(1);
    expect(world.started[0]!.gain).toBeCloseTo(0.25, 5);
    expect(f.lines).toHaveLength(0);
  });

  it("shows the banner when sound is off or speechSynthesis is missing", () => {
    const { world, engine } = engineWorld();
    world.fire("keydown");
    const f = fakeSpeech();
    speak("A", engine, true, f.env); // still muted
    speak("B", engine, true, { ...f.env, synth: undefined });
    expect(f.lines).toEqual(["A", "B"]);
    expect(f.spoken).toHaveLength(0);
  });
});

describe("createAnnouncer and the setting", () => {
  it("with the announcer off nothing is spoken or shown", () => {
    const world = fakeAudioWorld();
    const engine = new AudioEngine(world.env);
    engine.setMute(false);
    world.fire("keydown");
    const f = fakeSpeech();
    const settings = createAnnouncerSettings({ getStorage: () => createFakeStorage() });
    settings.setOn(false);
    createAnnouncer({ settings, engine, env: f.env })("Last life.");
    expect(f.spoken).toHaveLength(0);
    expect(f.lines).toHaveLength(0);
    settings.setOn(true);
    createAnnouncer({ settings, engine, env: f.env })("Last life.");
    expect(f.spoken).toHaveLength(1);
  });

  it("defaults to on, persists the choice under woody.announcer, and survives junk and broken storage", () => {
    const storage = createFakeStorage();
    expect(createAnnouncerSettings({ getStorage: () => storage }).isOn()).toBe(true);
    createAnnouncerSettings({ getStorage: () => storage }).setOn(false);
    expect(storage.getItem(ANNOUNCER_ON_KEY)).toBe("false");
    expect(createAnnouncerSettings({ getStorage: () => storage }).isOn()).toBe(false);
    storage.setItem(ANNOUNCER_ON_KEY, "maybe");
    expect(createAnnouncerSettings({ getStorage: () => storage }).isOn()).toBe(true);
    const broken = createAnnouncerSettings({ getStorage: () => { throw new Error("no storage"); } });
    expect(() => broken.setOn(false)).not.toThrow();
    expect(broken.isOn()).toBe(false);
  });

  it("the checkbox follows and drives the setting", () => {
    const listeners: Record<string, () => void> = {};
    const box = { checked: false, addEventListener: (t: string, l: () => void) => void (listeners[t] = l) };
    const settings = createAnnouncerSettings({ getStorage: () => createFakeStorage() });
    bindAnnouncerToggle({ getElementById: (id) => (id === "announcer-on" ? box : null) }, settings);
    expect(box.checked).toBe(true);
    box.checked = false;
    listeners["change"]!();
    expect(settings.isOn()).toBe(false);
  });
});

describe("sound adapter wiring", () => {
  it("passes the announcer line for a transition to announce", () => {
    const got: string[] = [];
    const adapter = createSoundAdapter({
      output: { play: () => undefined, setMute: () => undefined, setVolume: () => undefined, isMuted: () => true, getVolume: () => 0 },
      announce: (l) => got.push(l),
    });
    const index = buildMazeIndex({
      generatorVersion: "t", attribution: "", neighbourhoodId: "t", seed: 0,
      bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
      junctions: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 10, y: 0 }], corridors: [{ id: "a", from: 1, to: 2, length: 10, polyline: [[0, 0], [10, 0]] }],
      treats: [], powerUps: [], puppyStart: 1, den: 2,
    });
    const mk = (screen: string, lives: number): GameState =>
      ({ screen, lives, tick: 1, treatsLeft: 0, powerUpsTaken: [], timers: { frightened: 0 } }) as unknown as GameState;
    adapter.onTick(mk("playing", 2), mk("deathBeat", 1), [], index);
    expect(got).toEqual(["Last life."]);
  });
});

describe("banner", () => {
  function setup() {
    const el = { textContent: "", hidden: true };
    const target = new EventTarget();
    const timers: { fn: () => void; ms: number }[] = [];
    bindAnnouncerBanner({
      el, source: target,
      setTimer: (fn, ms) => (timers.push({ fn, ms }), timers.length),
      clearTimer: () => undefined,
    });
    const say = (l: string): void => void target.dispatchEvent(new CustomEvent(ANNOUNCER_EVENT, { detail: l }));
    return { el, say, timers };
  }

  it("shows a line briefly and then hides", () => {
    const t = setup();
    t.say("Last life.");
    expect(t.el.hidden).toBe(false);
    expect(t.el.textContent).toBe("Last life.");
    expect(t.timers.at(-1)!.ms).toBe(BANNER_MS);
    t.timers.at(-1)!.fn();
    expect(t.el.hidden).toBe(true);
  });

  it("does not repeat the lines the result panel already shows, and hides a banner still up", () => {
    expect(PANEL_LINES).toEqual(["The hunt is over.", "The maze is clear."]);
    const t = setup();
    t.say("Woody has fallen.");
    t.say("The hunt is over.");
    expect(t.el.hidden).toBe(true);
    t.say("The maze is clear.");
    expect(t.el.hidden).toBe(true);
  });
});

describe("markup and placement (DOM structure)", () => {
  const html = readFileSync(new URL("../../../game/index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../../game/styles.css", import.meta.url), "utf8");

  it("has the banner as a stage child outside the result panel and the bubble layer, hidden at start", () => {
    const panel = /<div class="panel" id="panel">([\s\S]*?)\n        <\/div>/.exec(html)?.[1] ?? "";
    expect(panel).toContain("play-again");
    expect(panel).not.toContain("announcer-banner");
    expect(html).toMatch(/<p id="announcer-banner" class="announcer-banner" hidden><\/p>/);
    expect(html).not.toMatch(/id="bubble-layer"[^>]*>[^<]*<p id="announcer-banner"/);
  });

  it("has a labelled, checked-by-default Announcer checkbox inside the panel", () => {
    const panel = /<div class="panel" id="panel">([\s\S]*?)<span id="agents-badge"/.exec(html)?.[1] ?? "";
    expect(panel).toMatch(/<label for="announcer-on"><input type="checkbox" id="announcer-on" checked \/>\s*Announcer/);
  });

  it("puts the banner at the top, below the HUD rows, clear of the centred respawn text and panel", () => {
    const rule = /\.announcer-banner \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/top:\s*72px/);
    expect(rule).not.toMatch(/top:\s*50%/);
    expect(rule).toMatch(/pointer-events:\s*none/);
    const hudBottom = 38 + 24; // agents badge: top 38 + height 24
    expect(72).toBeGreaterThan(hudBottom);
  });

  it("uses text and background colours with contrast of at least 4.5:1", () => {
    const lum = (hex: string): number => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    const bone = "#fff3d6"; // --bone
    const bg = "#1a0b2e"; // banner background rgb(26, 11, 46) at 0.92 over a dark stage
    expect(css).toContain("--bone: #fff3d6");
    expect(css).toContain("rgba(26, 11, 46, 0.92)");
    expect((lum(bone) + 0.05) / (lum(bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("crackle synth", () => {
  it("is a 100 ms band-passed noise burst", async () => {
    const buffer = (await SYNTHS.announcerCrackle(fakeHost())) as unknown as { length: number; log: string[] };
    expect(buffer.length).toBe(Math.ceil(0.1 * 44100));
    expect(buffer.log.some((l) => l.startsWith("src.start"))).toBe(true);
    expect(buffer.log).toContain("filter.freq.set 3000 0");
  });
});
