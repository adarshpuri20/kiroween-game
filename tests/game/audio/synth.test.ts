// Requirement 10.1 and 10.5: one synth function per sound event, deterministic, no random source.
// **Validates: Requirements 10.1, 10.5**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOUND_EVENTS } from "../../../game/audio/audio-engine";
import { SYNTHS } from "../../../game/audio/synth";
import { fakeHost } from "../../support/fake-audio";

const logOf = async (event: (typeof SOUND_EVENTS)[number]): Promise<string> => {
  const host = fakeHost();
  const buffer = (await SYNTHS[event](host)) as unknown as { log: string[]; length: number };
  return `${buffer.length}\n${buffer.log.join("\n")}`;
};

describe("synth", () => {
  it("maps each SoundEvent to its own synth function", () => {
    expect(Object.keys(SYNTHS).sort()).toEqual([...SOUND_EVENTS].sort());
    expect(new Set(Object.values(SYNTHS)).size).toBe(SOUND_EVENTS.length);
    for (const e of SOUND_EVENTS) expect(typeof SYNTHS[e]).toBe("function");
  });

  it("renders a non-empty buffer for every event", async () => {
    for (const e of SOUND_EVENTS) {
      const log = await logOf(e);
      expect(Number(log.split("\n")[0])).toBeGreaterThan(0);
      // The announcer crackle is noise only: it has a buffer source and no oscillator.
      expect(log, e).toContain(e === "announcerCrackle" ? "src.start" : "osc.start");
    }
  });

  it("gives every event a different graph", async () => {
    const logs = await Promise.all(SOUND_EVENTS.map(logOf));
    expect(new Set(logs).size).toBe(SOUND_EVENTS.length);
  });

  it("is deterministic, including the noise burst of the catch sound", async () => {
    for (const e of SOUND_EVENTS) expect(await logOf(e)).toBe(await logOf(e));
    expect(await logOf("catch")).toMatch(/src\.start 0 \s*-?\d/);
  });

  it("the audio sources use no Math.random", () => {
    for (const f of ["synth.ts", "audio-engine.ts", "sound-adapter.ts", "sound-binding.ts"]) {
      expect(readFileSync(new URL(`../../../game/audio/${f}`, import.meta.url), "utf8"), f).not.toMatch(/Math\.random\s*\(/);
    }
  });
});
