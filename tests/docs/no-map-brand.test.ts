// start-hint-text 3.1: no text the player can see names a commercial map service.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOW_TO } from "../../game/custom-map";

const BRANDS = /Google Maps|Apple Maps|Bing Maps/i;

describe("player-visible map hint", () => {
  it("the start panel in game/index.html names no map service", () => {
    expect(readFileSync("game/index.html", "utf8")).not.toMatch(BRANDS);
  });
  it("the How_To message names no map service", () => {
    expect(HOW_TO).not.toMatch(BRANDS);
  });
});
