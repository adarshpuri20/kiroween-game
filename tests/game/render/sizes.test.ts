// Bug condition exploration (playtest-fixes task 1). Fails on unfixed code: game/render/sizes does not exist.
// **Validates: Requirements 2.6**
import { describe, expect, it } from "vitest";
import { actorRadius, streetCoreWidth } from "../../../game/render/sizes";

describe("sizes", () => {
  it("street core is max(6, 9 × scale)", () => {
    expect(streetCoreWidth(0)).toBe(6);
    expect(streetCoreWidth(0.5)).toBe(6);
    expect(streetCoreWidth(2)).toBe(18);
  });

  it("actor radius is max(8, street core)", () => {
    expect(actorRadius(0)).toBe(8);
    expect(actorRadius(1)).toBe(9);
    expect(actorRadius(3)).toBe(27);
  });
});
