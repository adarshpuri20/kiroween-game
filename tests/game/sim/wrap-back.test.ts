// Task 6.2.1 (maze-dual-carriageway-and-wraps), criterion 2.18: exploration test for the wrap-back bug.
// A press that nothing at the start junction consumes stays pending after the wrap. When it equals the partner
// end's outward direction, Woody wraps straight back through the portal he just came out of.
// EXPECTED on unfixed code: the "does not re-enter" tests FAIL; the fresh-press test passes.
// **Validates: Requirements 2.18**
import { describe, expect, it } from "vitest";
import { dirVector, type Dir } from "../../../game/sim/events";
import type { WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import { isPortalIncidence, type Incidence } from "../../../planner/maze-index";
import type { Vec } from "../../../planner/types";
import { OUT, ctxOf, empty, gaslamp } from "../../support/portal-walk-support";

const EAST_END = 5757928693;
const WEST_END = 10040852408;
const maze = gaslamp.value;
const ctx = ctxOf(maze);
const link = (maze.portals ?? []).find(
  (l) => (l.from === EAST_END && l.to === WEST_END) || (l.from === WEST_END && l.to === EAST_END),
);
const DIRS: Dir[] = ["up", "down", "left", "right"];
const dirFor = (v: Vec): Dir => DIRS.find((d) => dirVector(d).x === v.x && dirVector(d).y === v.y)!;
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
const toleranceCos = Math.cos((ctx.config.turnToleranceDeg * Math.PI) / 180) - 1e-9;
const real = (id: number): Incidence[] => (ctx.index.incident.get(id) ?? []).filter((i) => !isPortalIncidence(i));

type Case = { name: string; start: number; partner: number; outward: Dir };
function cases(): Case[] {
  if (link === undefined) return [];
  const sideOf = (id: number) => (id === link.from ? link.fromSide : link.toSide);
  const mk = (start: number, partner: number): Case => ({
    name: `${start === EAST_END ? "east to west" : "west to east"} (press ${dirFor(OUT[sideOf(partner)])})`,
    start,
    partner,
    outward: dirFor(OUT[sideOf(partner)]),
  });
  return [mk(EAST_END, WEST_END), mk(WEST_END, EAST_END)];
}

/** Woody on the start stub, d metres from the start junction, heading into it. */
function onStub(start: number, d: number): WoodyState {
  const inc = real(start)[0]!;
  const atStart = inc.end === "start";
  return {
    pos: { kind: "corridor", corridorId: inc.corridorId, distance: atStart ? d : inc.length - d },
    dir: atStart ? -1 : 1,
    heading: { x: -inc.heading.x, y: -inc.heading.y },
    arrivedBy: null,
    trail: [],
  };
}
const stubLength = (start: number): number => real(start)[0]!.length;

/** True when the position is the partner side's start junction side (the way back): start junction or its corridors. */
const backAtStart = (start: number, pos: WoodyState["pos"]): boolean =>
  pos.kind === "junction" ? pos.junctionId === start : real(start).some((i) => i.corridorId === pos.corridorId);

describe("wrap-back: Woody must not re-enter the portal he just came out of (2.18)", () => {
  it("finds the Gaslamp east-west link", () => {
    expect(link).toBeDefined();
  });

  for (const c of cases()) {
    const d = Math.min(1, stubLength(c.start) / 2);
    const e = 0.2;
    const unusedAtStart = !(ctx.index.incident.get(c.start) ?? []).some((i) => dot(dirVector(c.outward), i.heading) >= toleranceCos);

    describe(c.name, () => {
      // The bug needs a press that nothing at the start junction consumes. West to east does not qualify on
      // Gaslamp (the press is consumed at the west junction), so the bug tests are skipped there.
      const bug = it.skipIf(!unusedAtStart);

      bug("same pass: a pending press equal to the partner's outward direction does not wrap back", () => {
        const r = advanceWoody({ woody: onStub(c.start, d), input: c.outward, ...empty(maze) }, ctx, d + e);
        console.log(`[wrap-back] ${c.name} same pass: budget=${d + e} input=${c.outward} -> pos=${JSON.stringify(r.woody.pos)} input=${r.input}`);
        expect(backAtStart(c.start, r.woody.pos)).toBe(false);
      });

      bug("buffered across ticks: press made before the wrap, wrap on the next tick, no wrap back", () => {
        const t1 = advanceWoody({ woody: onStub(c.start, d), input: c.outward, ...empty(maze) }, ctx, d);
        expect(t1.woody.pos).toEqual({ kind: "junction", junctionId: c.start });
        const t2 = advanceWoody({ woody: t1.woody, input: t1.input, ...empty(maze) }, ctx, e);
        console.log(`[wrap-back] ${c.name} two ticks: t1 budget=${d} t2 budget=${e} input=${c.outward} -> pos=${JSON.stringify(t2.woody.pos)} input=${t2.input}`);
        expect(backAtStart(c.start, t2.woody.pos)).toBe(false);
      });

      it("fresh press after arrival does take Woody back through the portal", () => {
        const arrived = advanceWoody({ woody: onStub(c.start, d), input: null, ...empty(maze) }, ctx, d + e).woody;
        expect(backAtStart(c.start, arrived.pos)).toBe(false);
        // Woody has just arrived at the partner junction (as the wrap leaves him, before walking on).
        const partnerInc = (ctx.index.incident.get(c.partner) ?? []).find(isPortalIncidence)!;
        const atPartner: WoodyState = {
          pos: { kind: "junction", junctionId: c.partner },
          dir: 1,
          heading: { x: -partnerInc.heading.x, y: -partnerInc.heading.y },
          arrivedBy: { corridorId: partnerInc.corridorId, end: partnerInc.end },
          trail: [],
        };
        const back = advanceWoody({ woody: atPartner, input: c.outward, ...empty(maze) }, ctx, e);
        expect(backAtStart(c.start, back.woody.pos)).toBe(true);
      });
    });
  }
});
