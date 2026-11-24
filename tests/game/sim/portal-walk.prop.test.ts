// Feature: characters-feel-world, Property 31: Crossing a portal is atomic and lands on a valid Position
// **Validates: Requirements 27.2, 27.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyBeatPlans, type BeatPlans } from "../../../game/sim/apply-plans";
import { isCatch } from "../../../game/sim/catch";
import { dirVector, type Dir } from "../../../game/sim/events";
import { moveAlongPlan } from "../../../game/sim/monsters";
import { startingMonster } from "../../../game/sim/monster-state";
import { createRound, type GameState, type WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import type { Maze } from "../../../maze/types";
import { isPortalIncidence, portalId, type Incidence } from "../../../planner/maze-index";
import type { MonsterPlan } from "../../../planner/monster-types";
import { PORTAL_ID_PREFIX, type PortalLink, type Position, type Traversal, type Vec } from "../../../planner/types";
import { MAZES, OUT, ctxOf, empty, J } from "../../support/portal-walk-support";
import { propConfig } from "../../support/prop-config";

const SETUPS = MAZES.map(({ maze }) => ({ maze, ctx: ctxOf(maze), links: maze.portals ?? [] })).filter((s) => s.links.length > 0);
const DIRS: Dir[] = ["up", "down", "left", "right"];
const dirFor = (v: Vec): Dir => DIRS.find((d) => dirVector(d).x === v.x && dirVector(d).y === v.y)!;
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
const isReal = (maze: Maze, p: Position): boolean =>
  p.kind === "junction"
    ? maze.junctions.some((j) => j.id === p.junctionId)
    : !p.corridorId.startsWith(PORTAL_ID_PREFIX) && maze.corridors.some((c) => c.id === p.corridorId);

const unit = fc.double({ min: 0, max: 1, noNaN: true });
const pick = fc.nat({ max: 1000 });

describe("Property 31: Crossing a portal is atomic and lands on a valid Position", () => {
  let crossings = 0;

  it("Woody crosses in the same tick, spends no budget on the wrap, never rests on a portal id, and does not bounce", () => {
    fc.assert(
      fc.property(
        pick, pick, fc.boolean(), pick, unit, unit, fc.constantFrom("none", "outward", "inward", "sideways"),
        (mi, li, dirFrom, ii, fd, fe, pressKind) => {
          const { maze, ctx, links } = SETUPS[mi % SETUPS.length]!;
          const link: PortalLink = links[li % links.length]!;
          const start = dirFrom ? link.from : link.to;
          const partner = dirFrom ? link.to : link.from;
          const side = dirFrom ? link.fromSide : link.toSide;
          const incs = (ctx.index.incident.get(start) ?? []).filter((i: Incidence) => !isPortalIncidence(i));
          fc.pre(incs.length > 0);
          const inc = incs[ii % incs.length]!;
          const d = Math.max(0.001, fd * Math.min(3, inc.length));
          const e = 0.01 + fe * 0.24;
          const budget = d + e;
          const out = OUT[side];
          const pressVec: Vec | null =
            pressKind === "none" ? null
              : pressKind === "outward" ? out
                : pressKind === "inward" ? { x: -out.x, y: -out.y }
                  : { x: Math.abs(out.y), y: Math.abs(out.x) };
          const atStart = inc.end === "start";
          const woody: WoodyState = {
            pos: { kind: "corridor", corridorId: inc.corridorId, distance: atStart ? d : inc.length - d },
            dir: atStart ? -1 : 1,
            heading: { x: -inc.heading.x, y: -inc.heading.y },
            arrivedBy: null,
            trail: [],
          };
          // New with adjacent-side links and stubs that run along the edge (task 3.10): a press that nothing at the start
          // junction uses stays pending after the wrap. If it then qualifies at the partner's portal (it is that end's
          // outward direction), Woody wraps straight back: the press doing what it says, not a bounce. Skip those
          // draws. The old Gaslamp stubs ran straight to the edge, so the press was always consumed at the start.
          const partnerSide = dirFrom ? link.toSide : link.fromSide;
          const cosTol = Math.cos((ctx.config.turnToleranceDeg * Math.PI) / 180) - 1e-9;
          if (pressVec !== null) {
            const usedAtStart = (ctx.index.incident.get(start) ?? []).some((i: Incidence) => dot(pressVec, i.heading) >= cosTol);
            fc.pre(usedAtStart || dot(pressVec, OUT[partnerSide]) < cosTol);
          }
          const input = pressVec === null ? null : dirFor(pressVec);
          const r = advanceWoody({ woody, input, ...empty(maze) }, ctx, budget);

          // Every resulting Position is a junction or a maze.corridors Position, never a portal id.
          expect(isReal(maze, r.woody.pos)).toBe(true);
          expect(r.travelled).toBeLessThanOrEqual(budget + 1e-9);

          const pos = r.woody.pos;
          const exitEnds = (ctx.index.incident.get(partner) ?? []).filter((i) => !isPortalIncidence(i));
          const crossed =
            pos.kind === "corridor" &&
            exitEnds.some((x) => {
              const c = ctx.index.corridors.get(x.corridorId)!.corridor;
              return x.corridorId === pos.corridorId && Math.abs((x.end === "start" ? pos.distance : c.length - pos.distance) - e) < 1e-6;
            });
          if (crossed) {
            crossings += 1;
            // Same tick, wrap cost nothing: the whole budget was walked.
            expect(r.travelled).toBeCloseTo(budget, 6);
            expect(r.woody.arrivedBy).toBeNull();
            // No bounce loop: with no further press, a few more ticks never return along the approach.
            let w = r.woody;
            for (let t = 0; t < 10; t++) {
              w = advanceWoody({ woody: w, input: null, ...empty(maze) }, ctx, 0.25).woody;
              expect(isReal(maze, w.pos)).toBe(true);
              expect(w.pos.kind === "junction" && w.pos.junctionId === start).toBe(false);
              expect(w.pos.kind === "corridor" && w.pos.corridorId === inc.corridorId).toBe(false);
            }
          } else if (pos.kind === "corridor" && pos.corridorId === inc.corridorId && budget > d) {
            // Woody reached the stub and came back out the way he arrived: only a qualifying press allows it.
            expect(pressVec !== null && dot(pressVec, inc.heading) >= Math.cos((ctx.config.turnToleranceDeg * Math.PI) / 180) - 1e-9).toBe(true);
          }
        },
      ),
      propConfig("Feature: characters-feel-world, Property 31: crossing a portal is atomic"),
    );
  });

  it("the property exercised real crossings", () => {
    expect(crossings).toBeGreaterThan(0);
  });

  it("a monster plan with a portal step is consumed whole by moveSteps", () => {
    fc.assert(
      fc.property(pick, pick, fc.boolean(), fc.double({ min: 1e-6, max: 50, noNaN: true }), (mi, li, dirFrom, metres) => {
        const { ctx, links } = SETUPS[mi % SETUPS.length]!;
        const link = links[li % links.length]!;
        const from = dirFrom ? link.from : link.to;
        const to = dirFrom ? link.to : link.from;
        const step: Traversal = { corridorId: portalId(link), fromDistance: 0, toDistance: 1, fromJunction: from, toJunction: to };
        const monster = { ...startingMonster("wolfy", ctx), released: true, pos: J(from), plan: [step] };
        const m = moveAlongPlan(monster, metres);
        expect(m.pos).toEqual(J(to));
        expect(m.plan).toEqual([]);
        expect(m.last).toEqual(step);
      }),
      propConfig("Feature: characters-feel-world, Property 31: crossing a portal is atomic"),
    );
  });

  it("applyBeatPlans rejects a beat plan with an unknown corridor or portal id", () => {
    const setups = SETUPS;
    fc.assert(
      fc.property(pick, fc.nat({ max: 99999 }), fc.boolean(), (mi, n, asPortal) => {
        const { ctx } = setups[mi % setups.length]!;
        const badId = asPortal ? `${PORTAL_ID_PREFIX}${n}-${n + 1}` : `nope-${n}`;
        fc.pre(!ctx.index.corridors.has(badId) && !ctx.index.portals.has(badId));
        const round = createRound(ctx, 0);
        const state: GameState = { ...round, screen: "playing", monsters: round.monsters.map((m, i) => (i === 0 ? { ...m, released: true } : m)) };
        const den = ctx.maze.den;
        const bad: Traversal = { corridorId: badId, fromDistance: 0, toDistance: 10, fromJunction: den, toJunction: den };
        const mp: MonsterPlan = {
          plan: { steps: [bad], length: 10 }, destination: J(den), mode: "normal", charging: false, intentKind: "following", intent: "x",
        };
        const bp: BeatPlans = { beatIndex: 0, resetEpoch: 0, plans: [mp, null, null, null] };
        const out = applyBeatPlans(state, ctx, bp);
        expect(out.monsters[0]!.plan.some((s) => s.corridorId === badId)).toBe(false);
      }),
      propConfig("Feature: characters-feel-world, Property 31: crossing a portal is atomic"),
    );
  });

  it("no catch is reported between actors near the two ends of a link", () => {
    fc.assert(
      fc.property(pick, pick, unit, unit, (mi, li, fa, fb) => {
        const { ctx, links } = SETUPS[mi % SETUPS.length]!;
        const link = links[li % links.length]!;
        const near = (junctionId: number, f: number): Position => {
          const inc = (ctx.index.incident.get(junctionId) ?? []).find((i) => !isPortalIncidence(i));
          if (inc === undefined) return J(junctionId);
          const d = f * Math.min(3, inc.length);
          return { kind: "corridor", corridorId: inc.corridorId, distance: inc.end === "start" ? d : inc.length - d };
        };
        expect(isCatch(ctx.index, near(link.from, fa), near(link.to, fb), ctx.config.catchRadius)).toBe(false);
      }),
      propConfig("Feature: characters-feel-world, Property 31: crossing a portal is atomic"),
    );
  });
});
