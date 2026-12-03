// Requirement 10.2 to 10.6: no context before a gesture, off by default, mute, volume, no Web Audio support.
// **Validates: Requirements 10.2, 10.3, 10.4, 10.6**
import { describe, expect, it } from "vitest";
import { AudioEngine, SOUND_EVENTS, DEFAULT_VOLUME, type SoundEvent } from "../../../game/audio/audio-engine";
import { fakeAudioWorld, flush } from "../../support/fake-audio";

describe("AudioEngine", () => {
  it("is muted by default and creates no AudioContext before the first gesture", async () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    expect(engine.isMuted()).toBe(true);
    engine.setMute(false);
    engine.setVolume(0.5);
    engine.play("treatPickup");
    await flush();
    expect(w.contexts()).toBe(0);
    expect(w.offlines()).toBe(0);
    expect(w.started).toHaveLength(0);
    expect(engine.isUnlocked()).toBe(false);
  });

  it("creates the AudioContext on the first pointerdown or keydown, once, and keeps listening until dispose", () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    expect(w.listenerCount()).toBe(2);
    w.fire("keydown");
    expect(w.contexts()).toBe(1);
    expect(engine.isUnlocked()).toBe(true);
    expect(w.listenerCount()).toBe(2);
    w.fire("pointerdown");
    expect(w.contexts()).toBe(1);
    engine.dispose();
    expect(w.listenerCount()).toBe(0);
  });

  it("a context left suspended by an untrusted first gesture resumes on the next real gesture (play-feel 1.1-1.3)", async () => {
    const w = fakeAudioWorld({ startSuspended: true });
    const engine = new AudioEngine(w.env);
    w.fire("keydown"); // synthetic: creates the context, but the browser keeps it suspended
    await flush();
    expect(w.contexts()).toBe(1);
    expect(w.contextState()).toBe("suspended");
    expect(w.listenerCount()).toBe(2); // still listening
    w.allowResume(); // the player now clicks for real
    w.fire("pointerdown");
    await flush();
    expect(w.contexts()).toBe(1); // the same context, resumed
    expect(w.contextState()).toBe("running");
    engine.setMute(false);
    engine.play("treatPickup");
    await flush();
    expect(w.started).toHaveLength(1);
  });

  it("keeps listening while every gesture leaves the context suspended, and never throws", async () => {
    const w = fakeAudioWorld({ startSuspended: true });
    new AudioEngine(w.env);
    for (let i = 0; i < 4; i++) {
      expect(() => w.fire(i % 2 === 0 ? "keydown" : "pointerdown")).not.toThrow();
      await flush();
    }
    expect(w.contexts()).toBe(1);
    expect(w.listenerCount()).toBe(2);
  });

  it("a context the browser suspends later (hidden tab, iOS interruption) resumes on the next gesture", async () => {
    const w = fakeAudioWorld();
    new AudioEngine(w.env);
    w.fire("pointerdown");
    expect(w.contextState()).toBe("running");
    w.suspend(); // the browser suspends it
    w.fire("keydown");
    await flush();
    expect(w.contextState()).toBe("running");
  });

  it("plays nothing while the context is suspended, so no burst of late sounds on resume", async () => {
    const w = fakeAudioWorld({ startSuspended: true });
    const engine = new AudioEngine(w.env);
    w.fire("keydown"); // untrusted: stays suspended
    engine.setMute(false);
    engine.play("treatPickup");
    engine.play("catch");
    await flush();
    expect(w.started).toHaveLength(0);
    w.allowResume();
    w.fire("pointerdown");
    await flush();
    engine.play("treatPickup");
    await flush();
    expect(w.started).toHaveLength(1);
  });

  it("plays nothing while muted, even after the gesture", async () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    w.fire("pointerdown");
    engine.play("catch");
    await flush();
    expect(w.started).toHaveLength(0);
    expect(w.masterGain()).toBe(0);
  });

  it("plays once unmuted, and the mute toggle silences output immediately and resumes", async () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    w.fire("pointerdown");
    engine.setMute(false);
    expect(w.masterGain()).toBe(DEFAULT_VOLUME);
    engine.play("powerPickup");
    await flush();
    expect(w.started).toHaveLength(1);

    engine.setMute(true);
    expect(w.masterGain()).toBe(0);
    expect(w.stopped()).toBe(1);
    engine.play("powerPickup");
    await flush();
    expect(w.started).toHaveLength(1);

    engine.setMute(false);
    expect(w.masterGain()).toBe(DEFAULT_VOLUME);
    engine.play("powerPickup");
    await flush();
    expect(w.started).toHaveLength(2);
  });

  it("applies a new volume to later output and clamps it to 0..1", () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    w.fire("keydown");
    engine.setMute(false);
    engine.setVolume(0.25);
    expect(w.masterGain()).toBe(0.25);
    engine.setVolume(7);
    expect(w.masterGain()).toBe(1);
    engine.setVolume(Number.NaN);
    expect(w.masterGain()).toBe(0);
    engine.setMute(true);
    engine.setVolume(0.4);
    expect(w.masterGain()).toBe(0);
    engine.setMute(false);
    expect(w.masterGain()).toBe(0.4);
  });

  it("scales a voice by its intensity and raises the sting's pitch with it", async () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    w.fire("keydown");
    engine.setMute(false);
    engine.play("monsterNear", 0.2);
    engine.play("monsterNear", 1);
    await flush();
    expect(w.started.map((s) => s.gain)).toEqual([0.2, 1]);
    expect(w.started[1]!.rate).toBeGreaterThan(w.started[0]!.rate);
    engine.play("monsterNear", 0);
    await flush();
    expect(w.started).toHaveLength(2);
  });

  it("every sound event renders and plays", async () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine(w.env);
    w.fire("keydown");
    engine.setMute(false);
    for (const e of SOUND_EVENTS as readonly SoundEvent[]) engine.play(e);
    await flush();
    expect(w.started).toHaveLength(SOUND_EVENTS.length);
  });

  it("without Web Audio it fails silently: no listeners, no throw, no sound", async () => {
    const w = fakeAudioWorld({ supported: false });
    const engine = new AudioEngine(w.env);
    expect(w.listenerCount()).toBe(0);
    expect(() => {
      engine.setMute(false);
      engine.setVolume(0.5);
      engine.play("gameOver");
      engine.dispose();
    }).not.toThrow();
    await flush();
    expect(w.contexts()).toBe(0);
    expect(w.started).toHaveLength(0);
  });

  it("an environment with no page target never unlocks", () => {
    const w = fakeAudioWorld();
    const engine = new AudioEngine({ ...w.env, gestureTarget: null });
    engine.setMute(false);
    engine.play("treatPickup");
    expect(w.contexts()).toBe(0);
  });
});
