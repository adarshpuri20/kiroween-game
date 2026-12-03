// Woody's-view mid-street rule on the seven real maps: every street, both directions, three points along it.
// Only Down reverses; Up, Left and Right are buffered and leave Woody going the same way.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import { ARROWS } from "../../../game/sim/compass";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import { headingAt } from "../../../planner/geometry";
import { buildMazeIndex } from "../../../planner/maze-index";

const WOODY = { ...DEFAULT_CONFIG, steering: "woody" as const };

describe("Woody's view on the real maps", () => {
  STAGE_REGISTRY.forEach((entry, i) => {
    const name = STAGE_LIST[i]!.displayName;
    it(`${name}: only Down reverses mid-street`, () => {
      const r = resolveStage(entry);
      if (!r.ok) throw new Error(r.error.message);
      const b = buildStageMaze(r.value.preset);
      if (!b.ok) throw new Error(b.error.message);
      const maze = b.value;
      const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: WOODY };
      const base = createRound(ctx, 0);

      let wrong = 0;
      let checks = 0;
      for (const c of maze.corridors) {
        const ic = ctx.index.corridors.get(c.id)!;
        for (const frac of [0.25, 0.5, 0.75]) {
          for (const dir of [1, -1] as const) {
            const distance = c.length * frac;
            const heading = headingAt(ic.corridor, distance, dir);
            const state: GameState = {
              ...base, screen: "playing", input: null,
              woody: { pos: { kind: "corridor", corridorId: c.id, distance }, dir, heading, arrivedBy: null, trail: [] },
            };
            for (const a of ARROWS) {
              checks++;
              const after = applyEvents(state, ctx, [{ type: "dir", dir: a }]);
              const reversed = after.woody.dir !== dir;
              if (reversed !== (a === "down")) wrong++;
              if (!reversed && after.input !== a) wrong++;
            }
          }
        }
      }
      expect(checks).toBeGreaterThan(0);
      expect(wrong).toBe(0);
    });
  });
});
