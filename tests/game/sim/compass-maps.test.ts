// The screen compass on the seven real maps (2026-12-01). Deterministic: every street, both directions, every
// junction arrival, all four arrows. Pins the two things Forest's Soho recording showed:
//   1. Mid-street, an arrow that is not the one nearest straight back never turns Woody round.
//   2. At a junction with four or fewer streets, every street other than the way back has an arrow, unless the arrow
//      it needs is the one that means "back" (then pressing it mid-street turns Woody round first; that street is
//      reached from another side), or three streets leave in almost the same direction. Those exact counts are pinned
//      below, so any change to them is a deliberate one.
// Before the compass the same maps had up to 80 exits no arrow could take (Venice 80 of 528, Eixample 69 of 406, counting every junction).
const MISSES: Record<string, { sharesBack: number; noArrow: number }> = {
  "Gaslamp Quarter, San Diego": { sharesBack: 0, noArrow: 0 },
  "Midtown Manhattan, New York": { sharesBack: 3, noArrow: 0 },
  "Le Marais, Paris": { sharesBack: 0, noArrow: 0 },
  "Soho, London": { sharesBack: 2, noArrow: 0 },
  "Shibuya, Tokyo": { sharesBack: 2, noArrow: 0 },
  "Eixample, Barcelona": { sharesBack: 0, noArrow: 0 },
  "San Marco, Venice": { sharesBack: 8, noArrow: 1 },
};
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import { ARROWS, assignArrows, nearestArrows, toScreen } from "../../../game/sim/compass";
import { dirVector } from "../../../game/sim/events";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { chooseOutgoing } from "../../../game/sim/turn";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import { headingAt } from "../../../planner/geometry";
import { buildMazeIndex } from "../../../planner/maze-index";

const SCALE = DEFAULT_CONFIG.compassNorthScale!;
const TOL = Math.cos((DEFAULT_CONFIG.turnToleranceDeg * Math.PI) / 180);

describe("screen compass on the real maps", () => {
  STAGE_REGISTRY.forEach((entry, i) => {
    const name = STAGE_LIST[i]!.displayName;
    it(`${name}: no sideways reversal mid-street; exits with no arrow match the pinned counts`, () => {
      const r = resolveStage(entry);
      if (!r.ok) throw new Error(r.error.message);
      const b = buildStageMaze(r.value.preset);
      if (!b.ok) throw new Error(b.error.message);
      const maze = b.value;
      const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
      const base = createRound(ctx, 0);

      let wrongReversals = 0;
      let checks = 0;
      for (const c of maze.corridors) {
        const ic = ctx.index.corridors.get(c.id)!;
        for (const frac of [0.25, 0.5, 0.75]) {
          for (const dir of [1, -1] as const) {
            const distance = c.length * frac;
            const heading = headingAt(ic.corridor, distance, dir);
            const back = nearestArrows(toScreen({ x: -heading.x, y: -heading.y }, SCALE));
            const state: GameState = {
              ...base, screen: "playing", input: null,
              woody: { pos: { kind: "corridor", corridorId: c.id, distance }, dir, heading, arrivedBy: null, trail: [] },
            };
            for (const a of ARROWS) {
              checks++;
              const reversed = applyEvents(state, ctx, [{ type: "dir", dir: a }]).woody.dir !== dir;
              if (reversed !== back.includes(a)) wrongReversals++;
            }
          }
        }
      }
      expect(checks).toBeGreaterThan(0);
      expect(wrongReversals).toBe(0);

      let unreachable = 0;
      let sharesBack = 0;
      let exits = 0;
      for (const [, incs] of ctx.index.incident) {
        if (incs.length > 4) continue;
        for (const arr of incs) {
          const arrivedBy = { corridorId: arr.corridorId, end: arr.end };
          const heading = { x: -arr.heading.x, y: -arr.heading.y };
          const taken = new Set(
            ARROWS.map((a) => chooseOutgoing(incs, dirVector(a), heading, arrivedBy, TOL, SCALE))
              .filter((c) => c?.usedPressed)
              .map((c) => `${c!.incidence.corridorId}|${c!.incidence.end}`),
          );
          // The same junction with no way back reserved: what the streets alone can get.
          const free = assignArrows(incs.filter((x) => x !== arr), null, SCALE, TOL);
          const freeTaken = new Set([...free.values()]);
          for (const x of incs) {
            if (x === arr) continue;
            exits++;
            if (taken.has(`${x.corridorId}|${x.end}`)) continue;
            if (freeTaken.has(x)) sharesBack++;
            else unreachable++;
          }
        }
      }
      expect(exits).toBeGreaterThan(200);
      expect({ sharesBack, noArrow: unreachable }).toEqual(MISSES[name]);
    });
  });
});
