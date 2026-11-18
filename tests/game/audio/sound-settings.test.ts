// Requirement 10.3, 10.4, 10.7 and the "off by default" rule: settings, persistence and the settings-panel controls.
// **Validates: Requirements 10.3, 10.4, 10.7**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AudioEngine, DEFAULT_VOLUME } from "../../../game/audio/audio-engine";
import { bindSound } from "../../../game/audio/sound-binding";
import {
  createSoundSettings, SOUND_ON_KEY, SOUND_VOLUME_KEY,
} from "../../../game/settings/sound-settings";
import { createFakeStorage } from "../../support/fake-storage";
import { fakeAudioWorld, flush } from "../../support/fake-audio";

class FakeInput {
  checked = false;
  value = "";
  listeners: Record<string, () => void> = {};
  addEventListener(type: string, l: () => void): void {
    this.listeners[type] = l;
  }
}

describe("sound settings", () => {
  it("is off by default with the default volume", () => {
    const s = createSoundSettings({ getStorage: () => createFakeStorage() });
    expect(s.isOn()).toBe(false);
    expect(s.getVolume()).toBe(DEFAULT_VOLUME);
  });

  it("persists the choice and the volume, and reads them back", () => {
    const storage = createFakeStorage();
    const a = createSoundSettings({ getStorage: () => storage });
    a.setOn(true);
    a.setVolume(0.3);
    expect(storage.getItem(SOUND_ON_KEY)).toBe("true");
    expect(storage.getItem(SOUND_VOLUME_KEY)).toBe("0.3");
    const b = createSoundSettings({ getStorage: () => storage });
    expect(b.isOn()).toBe(true);
    expect(b.getVolume()).toBe(0.3);
  });

  it("ignores junk in storage and survives a throwing storage", () => {
    const storage = createFakeStorage();
    storage.setItem(SOUND_ON_KEY, "maybe");
    storage.setItem(SOUND_VOLUME_KEY, "loud");
    const s = createSoundSettings({ getStorage: () => storage });
    expect(s.isOn()).toBe(false);
    expect(s.getVolume()).toBe(DEFAULT_VOLUME);
    const broken = createSoundSettings({ getStorage: () => { throw new Error("no storage"); } });
    expect(() => broken.setOn(true)).not.toThrow();
    expect(broken.isOn()).toBe(true);
  });
});

describe("bindSound", () => {
  function setup(saved?: { on?: string; volume?: string }) {
    const storage = createFakeStorage();
    if (saved?.on) storage.setItem(SOUND_ON_KEY, saved.on);
    if (saved?.volume) storage.setItem(SOUND_VOLUME_KEY, saved.volume);
    const world = fakeAudioWorld();
    const engine = new AudioEngine(world.env);
    const toggle = new FakeInput();
    const slider = new FakeInput();
    const doc = { getElementById: (id: string) => (id === "sound-on" ? toggle : id === "sound-volume" ? slider : null) };
    const settings = createSoundSettings({ getStorage: () => storage });
    bindSound(doc, settings, engine);
    return { world, engine, toggle, slider, storage };
  }

  it("starts muted and shows the controls in the saved state", () => {
    const t = setup();
    expect(t.engine.isMuted()).toBe(true);
    expect(t.toggle.checked).toBe(false);
    expect(t.slider.value).toBe("60");
    const saved = setup({ on: "true", volume: "0.2" });
    expect(saved.engine.isMuted()).toBe(false);
    expect(saved.toggle.checked).toBe(true);
    expect(saved.slider.value).toBe("20");
  });

  it("the toggle unmutes and mutes the engine and saves the choice", async () => {
    const t = setup();
    t.world.fire("pointerdown");
    t.toggle.checked = true;
    t.toggle.listeners["change"]!();
    expect(t.engine.isMuted()).toBe(false);
    expect(t.storage.getItem(SOUND_ON_KEY)).toBe("true");
    t.engine.play("treatPickup");
    await flush();
    expect(t.world.started).toHaveLength(1);
    t.toggle.checked = false;
    t.toggle.listeners["change"]!();
    expect(t.engine.isMuted()).toBe(true);
    expect(t.world.masterGain()).toBe(0);
  });

  it("the slider sets the engine volume", () => {
    const t = setup({ on: "true" });
    t.world.fire("keydown");
    t.slider.value = "35";
    t.slider.listeners["input"]!();
    expect(t.engine.getVolume()).toBe(0.35);
    expect(t.world.masterGain()).toBe(0.35);
  });
});

describe("settings panel markup", () => {
  const html = readFileSync(new URL("../../../game/index.html", import.meta.url), "utf8");

  it("has a labelled sound checkbox and volume slider inside the panel", () => {
    const panel = /<div class="panel" id="panel">([\s\S]*?)<span id="agents-badge"/.exec(html)?.[1] ?? "";
    expect(panel).toMatch(/<label for="sound-on">[^<]*<input type="checkbox" id="sound-on" \/>\s*Sound/);
    expect(panel).toMatch(/<label for="sound-volume"[^>]*>\s*Volume\s*<input type="range" id="sound-volume"/);
    expect(panel).not.toMatch(/id="sound-on"[^>]*checked/);
  });
});
