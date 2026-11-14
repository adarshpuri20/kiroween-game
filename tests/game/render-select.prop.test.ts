import fc from "fast-check";
import { describe, it } from "vitest";
import { chooseRenderer, wantsForced2D } from "../../game/render-select";

// Feature: render-3d, Property 1: Renderer choice
// **Validates: Requirements 1.1, 1.2, 1.3, 2.3**

const otherParam = fc.stringMatching(/^[a-z]{1,6}=[a-z0-9]{0,4}$/).filter((p) => p !== "renderer=2d");

describe("Property 1: Renderer choice", () => {
  it("is 3d iff WebGL is available and renderer=2d is absent", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(otherParam, { maxLength: 4 }),
        fc.boolean(),
        fc.nat(4),
        fc.boolean(),
        (webgl, others, forced, at, question) => {
          const pairs = [...others];
          if (forced) pairs.splice(Math.min(at, pairs.length), 0, "renderer=2d");
          const search = (question && pairs.length > 0 ? "?" : "") + pairs.join("&");
          const expected = webgl && !forced ? "3d" : "2d";
          return wantsForced2D(search) === forced && chooseRenderer(webgl, search) === expected;
        },
      ),
      { numRuns: 200 },
    );
  });
});
