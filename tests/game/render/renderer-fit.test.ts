// Baseline (playtest-fixes task 1): the renderer already scales the buffer by devicePixelRatio and
// fits the maze inside its margins. May pass on unfixed code; recorded as a baseline.
// **Validates: Requirements 2.5**
import fc from "fast-check";
import { describe, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRenderer } from "../../../game/render/renderer";
import { buildMazeIndex } from "../../../planner/maze-index";
import { propConfig } from "../../support/prop-config";
import { createRecordingCtx } from "../../support/recording-ctx";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });

describe("renderer fit and devicePixelRatio", () => {
  it("buffer equals round(css × dpr) and size follows the CSS box", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 320, max: 3840 }),
        fc.integer({ min: 240, max: 2160 }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        (w, h, dpr) => {
          const renderer = createRenderer({
            maze,
            index: buildMazeIndex(maze),
            config: DEFAULT_CONFIG,
            stageName: "Test",
            createCanvas: (width, height) => {
              const rec = createRecordingCtx({ width, height });
              return { width, height, getContext: () => rec };
            },
          });
          const ctx = createRecordingCtx();
          renderer.resize(ctx, w, h, dpr);
          return (
            ctx.canvas.width === Math.round(w * dpr) &&
            ctx.canvas.height === Math.round(h * dpr) &&
            renderer.size.width === w &&
            renderer.size.height === h &&
            renderer.dpr === dpr
          );
        },
      ),
      propConfig("renderer buffer scale"),
    );
  });
});
