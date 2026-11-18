import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { interpolatedXY } from "../../../game/render/interpolate";
import { mazeExtent } from "../../../game/render/extent";
import { createRenderer } from "../../../game/render/renderer";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { positionToXY, buildMazeIndex } from "../../../planner/maze-index";
import { createRecordingCtx } from "../../support/recording-ctx";
import { propConfig } from "../../support/prop-config";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const index = buildMazeIndex(maze);
const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
const base: GameState = { ...createRound(sim, 0), screen: "playing" };

type Which = "woody" | 0;
const posOf = (s: GameState, which: Which) => (which === "woody" ? s.woody.pos : s.monsters[0]!.pos);

function moved(junctionId: number, which: Which): GameState {
  const pos = { kind: "junction", junctionId } as const;
  if (which === "woody") return { ...base, woody: { ...base.woody, pos } };
  return { ...base, monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, pos } : m)) };
}

describe("interpolatedXY", () => {
  it("returns the current position when resetEpoch differs", () => {
    const j = maze.junctions[maze.junctions.length - 1]!;
    const cur = { ...moved(j.id, "woody"), resetEpoch: 1 };
    const p = interpolatedXY(index, base, cur, "woody", 0);
    expect(p).toEqual(positionToXY(index, cur.woody.pos as never));
  });

  it("mazeExtent covers every junction", () => {
    const e = mazeExtent(maze);
    for (const j of maze.junctions) {
      expect(j.x).toBeGreaterThanOrEqual(e.minX);
      expect(j.x).toBeLessThanOrEqual(e.maxX);
    }
  });
});

describe("Property 6: shared interpolated position (2D half)", () => {
  // Feature: render-3d, Property 6: Shared interpolated position
  // **Validates: Requirements 1.6, 4.9, 4.10, 11.1, 11.2, 11.3, 12.10, 12.11**
  it("lerps between prev and current with alpha clamped, and snaps on reset", () => {
    const ids = maze.junctions.map((j) => j.id);
    fc.assert(
      fc.property(
        fc.constantFrom(...ids),
        fc.constantFrom<Which>("woody", 0),
        fc.double({ min: -2, max: 3, noNaN: true }),
        fc.boolean(),
        (id, which, alpha, reset) => {
          const prev = base;
          const cur = { ...moved(id, which), resetEpoch: reset ? 1 : 0 };
          const a = positionToXY(index, posOf(prev, which));
          const b = positionToXY(index, posOf(cur, which));
          // A reset or a per-tick jump over 20 m (a wrap, task 8.16) shows the current position at once.
          const snap = reset || Math.hypot(b.x - a.x, b.y - a.y) > 20;
          const t = snap ? 1 : Math.min(1, Math.max(0, alpha));
          const p = interpolatedXY(index, prev, cur, which, alpha);
          expect(p.x).toBeCloseTo(a.x + (b.x - a.x) * t, 9);
          expect(p.y).toBeCloseTo(a.y + (b.y - a.y) * t, 9);
        },
      ),
      propConfig("shared interpolated position"),
    );
  });
});

describe("Renderer_2D reduce motion", () => {
  function pumpkinHeight(reduce: boolean, tick: number): number[] {
    const renderer = createRenderer({
      maze,
      index,
      config: DEFAULT_CONFIG,
      stageName: "Test",
      reduceMotion: () => reduce,
      createCanvas: (width, height) => {
        const rec = createRecordingCtx({ width, height });
        return { width, height, getContext: () => rec };
      },
    });
    const ctx = createRecordingCtx();
    renderer.resize(ctx, 800, 600, 1);
    ctx.clear();
    const s = { ...base, tick };
    renderer.draw(ctx, s, s, 1);
    return ctx.named("ellipse").map((c) => c.args[3] as number);
  }

  it("keeps the power-up pulse static when Reduce_Motion is on", () => {
    expect(pumpkinHeight(true, 0)).toEqual(pumpkinHeight(true, 23));
    expect(pumpkinHeight(false, 0)).not.toEqual(pumpkinHeight(false, 23));
  });
});
