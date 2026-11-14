// Bug condition exploration (playtest-fixes task 1). Fails on unfixed code: game/render/sizes does not exist.
// **Validates: Requirements 2.6**
import fc from "fast-check";
import { describe, it } from "vitest";
import { actorRadius, streetCoreWidth } from "../../../game/render/sizes";
import { propConfig } from "../../support/prop-config";

describe("sizes properties", () => {
  it("sprite diameter is at least 16 px and at least 2 × the street core", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 10, noNaN: true }), (scale) => {
        const d = 2 * actorRadius(scale);
        return d >= 16 && d >= 2 * streetCoreWidth(scale);
      }),
      propConfig("sprite size"),
    );
  });
});
