// Turn_Hints model (play-feel Requirement 4): each hinted arrow is the arrow that really takes that street.
// **Validates: Requirements 4.1, 4.2, 4.3, 4.8**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { Dir } from "../../../game/sim/events";
import { gridYawDeg } from "../../../game/sim/grid-yaw";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { HINT_OFFSET_M, hintPoint, turnHints } from "../../../game/sim/turn-hints";
import { advanceWoody } from "../../../game/sim/woody";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import { isPortalIncidence, buildMazeIndex, PORTALS_IN_GAME_PLANS } from "../../../planner/maze-index";
import { headingAt } from "../../../planner/geometry";

function stage(i: number, steering: "screen" | "woody"): SimContext {
  const r = resolveStage(STAGE_REGISTRY[i]!);
  if (!r.ok) throw new Error(r.error.message);
  const b = buildStageMaze(r.value.preset);
  if (!b.ok) throw new Error(b.error.message);
  const maze = b.value;
  return { maze, index: buildMazeIndex(maze, { portals: PORTALS_IN_GAME_PLANS }), config: { ...DEFAULT_CONFIG, steering, gridYawDeg: gridYawDeg(maze) } };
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

let portalHintsSeen = 0;

describe("turnHints", () => {
  for (const steering of ["screen", "woody"] as const) {
    STAGE_REGISTRY.forEach((_, i) => {
      const name = STAGE_LIST[i]!.displayName;
      it(`${name} (${steering}): every hinted arrow takes its street when Woody reaches the junction`, () => {
        const ctx = stage(i, steering);
        let checked = 0;
        let portals = 0;
        for (const c of ctx.maze.corridors) {
          if (c.length < 12) continue;
          for (const dir of [1, -1] as const) {
            const model = turnHints(approaching(ctx, c.id, dir, 5, null), ctx);
            expect(model).not.toBeNull();
            for (const hint of model!.hints) {
              for (const arrow of hint.arrows) {
                const s = approaching(ctx, c.id, dir, 5, arrow);
                const r = advanceWoody({ woody: s.woody, input: arrow, treatsEaten: s.treatsEaten, powerUpsTaken: s.powerUpsTaken }, ctx, 6);
                expect(r.woody.pos.kind).toBe("corridor");
                if (r.woody.pos.kind !== "corridor") continue;
                if (isPortalIncidence(hint.incidence)) {
                  // A wrap lands on the partner junction and carries on from there (kiro-review-fixes 5.1).
                  const after = ctx.index.incident.get(hint.incidence.other) ?? [];
                  expect(after.some((inc) => inc.corridorId === (r.woody.pos as { corridorId: string }).corridorId), `${c.id} ${dir} ${arrow} portal`).toBe(true);
                  portals += 1;
                } else {
                  expect(r.woody.pos.corridorId, `${c.id} ${dir} ${arrow}`).toBe(hint.incidence.corridorId);
                }
                checked += 1;
              }
            }
          }
        }
        expect(checked).toBeGreaterThan(100);
        portalHintsSeen += portals;
      });
    });
  }

  it("a portal street that is a turn gets a hint, and its arrow really wraps (kiro-review-fixes 5.1)", () => {
    // The seven stages have no sideways portal at any junction (portalHintsSeen counts them above), so build one:
    // Woody comes down street D into junction 1; street A goes on (east, a little south), the portal goes west to 4.
    const maze: Maze = {
      generatorVersion: "t", attribution: "t", neighbourhoodId: "t", seed: 0,
      bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
      junctions: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 10, y: -3 }, { id: 4, x: 30, y: 0 }, { id: 3, x: 20, y: 0 }, { id: 5, x: 0, y: 40 }],
      corridors: [
        { id: "A", from: 1, to: 2, length: Math.hypot(10, 3), polyline: [[0, 0], [10, -3]] },
        { id: "C", from: 3, to: 4, length: 10, polyline: [[20, 0], [30, 0]] },
        { id: "D", from: 5, to: 1, length: 40, polyline: [[0, 40], [0, 0]] },
      ],
      treats: [], powerUps: [], puppyStart: 5, den: 5,
      portals: [{ from: 1, to: 4, fromSide: "west", toSide: "east" }],
    };
    const ctx: SimContext = { maze, index: buildMazeIndex(maze, { portals: PORTALS_IN_GAME_PLANS }), config: { ...DEFAULT_CONFIG, steering: "screen" } };
    const model = turnHints(approaching(ctx, "D", 1, 5, null), ctx)!;
    const portalHint = model.hints.find((h) => isPortalIncidence(h.incidence));
    expect(portalHint, JSON.stringify(model.hints.map((h) => [h.incidence.corridorId, h.arrows]))).toBeDefined();
    const arrow = portalHint!.arrows[0]!;
    const s = approaching(ctx, "D", 1, 5, arrow);
    const r = advanceWoody({ woody: s.woody, input: arrow, treatsEaten: [], powerUpsTaken: [] }, ctx, 6);
    expect(r.woody.pos.kind === "corridor" ? r.woody.pos.corridorId : r.woody.pos.junctionId).toBe("C");
    // The hint sits beside junction 1, to the west, not at the origin of the map.
    expect(portalHint!.at.x).toBeLessThan(0);
  });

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
