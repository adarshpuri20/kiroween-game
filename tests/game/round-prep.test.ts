import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../game/config";
import { prepareRound } from "../../game/round-prep";
import type { StageEntry } from "../../game/stages";

const presetText = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const registry: StageEntry[] = [{ displayName: "Gaslamp", loadPresetText: () => presetText }];

describe("prepareRound steering", () => {
  it.each(["screen", "woody"] as const)("puts %s into the sim and renderer config", (mode) => {
    const r = prepareRound(registry, "", () => false, mode);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.ctx.config.steering).toBe(mode);
    expect(r.value.options.config.steering).toBe(mode);
    expect(r.value.ctx.config.lives).toBe(DEFAULT_CONFIG.lives);
  });

  it("defaults to the DEFAULT_CONFIG steering", () => {
    const r = prepareRound(registry, "", () => false);
    if (!r.ok) throw new Error("not ok");
    expect(r.value.ctx.config.steering).toBe(DEFAULT_CONFIG.steering);
  });
});

describe("start panel markup", () => {
  const html = readFileSync(new URL("../../game/index.html", import.meta.url), "utf8");
  it("has the Woody's view checkbox, unticked by default (play-feel 2.2), with its label", () => {
    expect(html).toMatch(/<label for="steering-woody"><input type="checkbox" id="steering-woody" \/> Steer from Woody's view \(Up = forward\)<\/label>/);
  });
});
