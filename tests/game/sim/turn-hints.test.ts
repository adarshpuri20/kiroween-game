// Turn_Hints model (play-feel Requirement 4): each hinted arrow is the arrow that really takes that street.
// **Validates: Requirements 4.1, 4.2, 4.3, 4.8**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { Dir } from "../../../game/sim/events";
import { gridYawDeg } from "../../../game/sim/grid-yaw";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { HINT_OFFSET_M, hintPoint, turnHints } from "../../../game/sim/turn-hints";
import { advanceWoody } from "../../../game/sim/woody";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import { isPortalIncidence, buildMazeIndex } from "../../../planner/maze-index";
import { headingAt } from "../../../planner/geometry";

function stage(i: number, steering: "screen" | "woody"): SimContext {
  const r = resolveStage(STAGE_REGISTRY[i]!);
  if (!r.ok) throw new Error(r.error.message);
  const b = buildStageMaze(r.value.preset);
  if (!b.ok) throw new Error(b.error.message);
  const maze = b.value;
  return { maze, index: buildMazeIndex(maze), config: { ...DEFAULT_CONFIG, steering, gridYawDeg: gridYawDeg(maze) } };
}

/** Woody on `corridorId`, `ahead` metres before the junction at its far end in direction `dir`. */
function approaching(ctx: SimContext, corridorId: string, dir: 1 | -1, ahead: number, input: Dir | null): GameState {
  const base = createRound(ctx, 0);
  const c = ctx.index.corridors.get(corridorId)!.corridor;
  const distance = dir > 0 ? c.length - ahead : ahead;
  return {
    ...base,
    input,
    woody: { pos: { kind: "corridor", corridorId, distance }, dir, heading: headingAt(c, distance, dir), arrivedBy: null, trail: [] },
  };
}

describe("turnHints", () => {
  for (const steering of ["screen", "woody"] as const) {
    STAGE_REGISTRY.forEach((_, i) => {
      const name = STAGE_LIST[i]!.displayName;
      it(`${name} (${steering}): every hinted arrow takes its street when Woody reaches the junction`, () => {
        const ctx = stage(i, steering);
        let checked = 0;
        for (const c of ctx.maze.corridors) {
          if (c.length < 12) continue;
          for (const dir of [1, -1] as const) {
            const model = turnHints(approaching(ctx, c.id, dir, 5, null), ctx);
            expect(model).not.toBeNull();
            for (const hint of model!.hints) {
              if (isPortalIncidence(hint.incidence)) continue; // a wrap continues from the partner junction
              for (const arrow of hint.arrows) {
                const s = approaching(ctx, c.id, dir, 5, arrow);
                const r = advanceWoody({ woody: s.woody, input: arrow, treatsEaten: s.treatsEaten, powerUpsTaken: s.powerUpsTaken }, ctx, 6);
                expect(r.woody.pos.kind).toBe("corridor");
                if (r.woody.pos.kind === "corridor") expect(r.woody.pos.corridorId, `${c.id} ${dir} ${arrow}`).toBe(hint.incidence.corridorId);
                checked += 1;
              }
            }
          }
        }
        expect(checked).toBeGreaterThan(100);
      });
    });
  }

  it("is null mid-street beyond the hint distance, and on a junction", () => {
    const ctx = stage(0, "screen");
    const long = ctx.maze.corridors.find((c) => c.length > DEFAULT_CONFIG.turnHintDistance + 10)!;
    expect(turnHints(approaching(ctx, long.id, 1, DEFAULT_CONFIG.turnHintDistance + 5, null), ctx)).toBeNull();
    const base = createRound(ctx, 0);
    expect(base.woody.pos.kind).toBe("junction");
    expect(turnHints(base, ctx)).toBeNull();
  });

  it("marks the buffered arrow when it takes a hinted street; never hints the way back or straight on", () => {
    const ctx = stage(0, "screen");
    let marked = 0;
    for (const c of ctx.maze.corridors.slice(0, 200)) {
      if (c.length < 12) continue;
      const free = turnHints(approaching(ctx, c.id, 1, 5, null), ctx)!;
      for (const h of free.hints) {
        expect(h.incidence.corridorId === c.id && h.incidence.end === "end").toBe(false);
        const withArrow = turnHints(approaching(ctx, c.id, 1, 5, h.arrows[0]!), ctx)!;
        expect(withArrow.buffered).toBe(h.arrows[0]);
        marked += 1;
      }
    }
    expect(marked).toBeGreaterThan(20);
  });

  it("a hint on a portal street sits by its junction, not at the map origin (Claude Code pass)", () => {
    const ctx = stage(0, "screen");
    const j = ctx.maze.junctions[5]!;
    const portal = { corridorId: "portal:none", end: "start" as const, other: -1, length: 0, lengthMm: 0, heading: { x: 0.6, y: 0.8 } };
    const p = hintPoint(ctx, j.id, portal);
    expect(p.x).toBeCloseTo(j.x + HINT_OFFSET_M * 0.6);
    expect(p.y).toBeCloseTo(j.y + HINT_OFFSET_M * 0.8);
  });

  it("is deterministic and does not change the state", () => {
    const ctx = stage(1, "screen");
    const c = ctx.maze.corridors.find((x) => x.length > 12)!;
    const s = approaching(ctx, c.id, 1, 5, "left");
    const before = JSON.stringify(s);
    expect(JSON.stringify(turnHints(s, ctx))).toBe(JSON.stringify(turnHints(s, ctx)));
    expect(JSON.stringify(s)).toBe(before);
  });
});
