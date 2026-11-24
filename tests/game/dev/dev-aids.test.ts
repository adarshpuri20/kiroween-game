// Task 6.4 (maze-dual-carriageway-and-wraps), criteria 2.19 and 2.20: the dev-only sim probe and calm mode.
// **Validates: Requirements 2.19, 2.20**
import { describe, expect, it } from "vitest";
import { createDevAids, holdGrace, isCalm } from "../../../game/dev/dev-aids";
import type { SimProbe } from "../../../game/dev/sim-probe";
import { dirVector, type Dir } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import { isPortalIncidence } from "../../../planner/maze-index";
import { ctxOf, gaslamp } from "../../support/portal-walk-support";

const EAST_END = 5757928693;
const WEST_END = 10040852408;
const maze = gaslamp.value;
const ctx: SimContext = ctxOf(maze);

const playing = (): GameState => {
  const s = createRound(ctx, 0);
  return { ...s, screen: "playing", timers: { ...s.timers, countdown: 0, grace: 0 } };
};

/** Woody on the east stub, `d` metres from the east junction, heading into it, with `left` buffered. */
function nearEastEnd(d: number): GameState {
  const inc = (ctx.index.incident.get(EAST_END) ?? []).find((i) => !isPortalIncidence(i))!;
  const atStart = inc.end === "start";
  const s = playing();
  return {
    ...s,
    input: "left",
    woody: {
      pos: { kind: "corridor", corridorId: inc.corridorId, distance: atStart ? d : inc.length - d },
      dir: atStart ? -1 : 1,
      heading: { x: -inc.heading.x, y: -inc.heading.y },
      arrivedBy: null,
      trail: [],
    },
  };
}

describe("__simProbe shape (2.19)", () => {
  it("returns the documented JSON-safe fields for a built state", () => {
    const aids = createDevAids("");
    const state = playing();
    aids.reset(ctx, state);
    const p = aids.probe()!;
    expect(p.woody.at).toEqual({ kind: "junction", junctionId: maze.puppyStart });
    expect(p.woody.heading).toEqual({ x: 0, y: 0 });
    expect(p.woody.input).toBeNull();
    expect(p.score).toBe(0);
    expect(p.treats).toEqual({ eaten: 0, total: maze.treats.length });
    expect(p.treatsHere.source).toBe("junction");
    expect(p.treatsHere.ids.length).toBeGreaterThan(0);
    expect(p.portals).toEqual(maze.portals);
    expect(p.endCaps).toEqual(maze.endCaps ?? []);
    expect(p.lastWrap).toBeNull();
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it("on a corridor it lists only that corridor's uneaten treats", () => {
    const aids = createDevAids("");
    const s = nearEastEnd(5);
    aids.reset(ctx, s);
    const p = aids.probe()!;
    expect(p.woody.at.kind).toBe("corridor");
    expect(p.woody.input).toBe("left");
    expect(p.treatsHere.corridorIds).toEqual([(s.woody.pos as { corridorId: string }).corridorId]);
    const eaten = s.treatsEaten.slice();
    for (const t of p.treatsHere.ids) eaten[t] = true;
    aids.onDraw({ ...s, treatsEaten: eaten, treatsLeft: s.treatsLeft - p.treatsHere.ids.length });
    expect(aids.probe()!.treatsHere.ids).toEqual([]);
  });

  it("installs on the given target and is null before a round exists", () => {
    const target: { __simProbe?: () => SimProbe | null } = {};
    const aids = createDevAids("", target);
    expect(typeof target.__simProbe).toBe("function");
    expect(target.__simProbe!()).toBeNull();
    aids.reset(ctx, playing());
    expect(target.__simProbe!()).not.toBeNull();
  });
});

describe("__simProbe is read-only (2.19)", () => {
  it("two calls agree and the state is unchanged", () => {
    const aids = createDevAids("");
    const state = nearEastEnd(5);
    const before = JSON.stringify(state);
    aids.reset(ctx, state);
    const a = aids.probe()!;
    a.portals.length = 0; // mutating a result must not reach the live data
    a.treatsHere.ids.length = 0;
    const b = aids.probe()!;
    const c = aids.probe()!;
    expect(c).toEqual(b);
    expect(b.portals).toEqual(maze.portals);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe("last wrap detection (2.19)", () => {
  it("records { from, to, tick } for a scripted portal crossing", () => {
    const aids = createDevAids("");
    const prev = nearEastEnd(0.5);
    aids.reset(ctx, prev);
    const next = step(prev, ctx, []).state;
    aids.onTick(prev, next);
    aids.onDraw(next);
    expect(aids.probe()!.lastWrap).toEqual({ from: EAST_END, to: WEST_END, tick: next.tick });
  });

  it("stays null for ordinary walking and clears on reset", () => {
    const aids = createDevAids("");
    const prev = playing();
    aids.reset(ctx, prev);
    const dirs: Dir[] = ["up", "down", "left", "right"];
    let s: GameState = { ...prev, input: dirs.find((d) => dirVector(d).x !== 0)! };
    for (let i = 0; i < 20; i++) {
      const n = step(s, ctx, []).state;
      aids.onTick(s, n);
      s = n;
    }
    expect(aids.probe()!.lastWrap).toBeNull();
    const w = nearEastEnd(0.5);
    const after = step(w, ctx, []).state;
    aids.onTick(w, after);
    aids.reset(ctx, after);
    expect(aids.probe()!.lastWrap).toBeNull();
  });
});

describe("?debug=calm (2.20)", () => {
  it("is on only for debug=calm", () => {
    expect(isCalm("?debug=calm")).toBe(true);
    expect(isCalm("?fps=1&debug=calm")).toBe(true);
    expect(isCalm("?debug=gait")).toBe(false);
    expect(isCalm("")).toBe(false);
    expect(createDevAids("").afterTick()).toBeNull();
    expect(createDevAids("?debug=calm").afterTick()).toBe(holdGrace);
  });

  const run = (hold: ((s: GameState) => GameState) | null, n: number): { s: GameState; moved: boolean } => {
    const dirs: Dir[] = ["up", "left", "down", "right"];
    // In the app the countdown sets Grace before the first playing tick; the hold keeps it from reaching zero.
    let s = hold ? hold(playing()) : playing();
    const start = JSON.stringify(s.woody.pos);
    for (let i = 0; i < n; i++) {
      if (i % 20 === 0) s = { ...s, input: dirs[(i / 20) % 4]! };
      const out = step(s, ctx, []).state;
      s = hold ? hold(out) : out;
    }
    return { s, moved: JSON.stringify(s.woody.pos) !== start };
  };

  it("without calm the monsters leave the den (control)", () => {
    expect(run(null, 600).s.monsters.some((m) => m.released)).toBe(true);
  });

  it("with calm every monster stays in the den over 600 ticks while Woody moves", () => {
    const { s, moved } = run(holdGrace, 600);
    expect(moved).toBe(true);
    for (const m of s.monsters) {
      expect(m.released).toBe(false);
      expect(m.pos).toEqual({ kind: "junction", junctionId: maze.den });
    }
  });
});
