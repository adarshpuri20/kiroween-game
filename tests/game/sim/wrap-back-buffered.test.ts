// Task 6.2.2 follow-up (maze-dual-carriageway-and-wraps), criterion 2.18: the play-test wrap-back.
// Woody heads west into 10040862974 with Up buffered, wraps west-to-north, runs south and must not U-turn
// at junction 49426598 on the stale press. Reproduces the play-test timing: Up is pressed on the approach.
// **Validates: Requirements 2.18, 3.11**
import { describe, expect, it } from "vitest";
import type { Dir } from "../../../game/sim/events";
import type { WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import { isPortalIncidence } from "../../../planner/maze-index";
import { ctxOf, empty, gaslamp } from "../../support/portal-walk-support";

const WEST = 10040862974;
const NORTH = 3843174826;
const NEXT_JUNCTION = 49426598;
const APPROACH = "49112938-10040862974-4341585200";
const STEP = 0.2; // metres per tick, small enough that no junction is skipped over

const maze = gaslamp.value;
const ctx = ctxOf(maze);
const realIds = (id: number): Set<string> =>
  new Set((ctx.index.incident.get(id) ?? []).filter((i) => !isPortalIncidence(i)).map((i) => i.corridorId));

describe("wrap-back: a press buffered before the wrap does not survive it (play-test, 2.18)", () => {
  it("W->N wrap with Up held: no second wrap, Woody passes 49426598 going south", () => {
    const approach = ctx.index.corridors.get(APPROACH);
    expect(approach).toBeDefined();
    const length = approach!.corridor.length;
    const west = (ctx.index.incident.get(WEST) ?? []).find((i) => i.corridorId === APPROACH && !isPortalIncidence(i))!;
    const atStart = west.end === "start";
    // 1.4 m from the west end, heading west into it (as in the play-test), Up already buffered.
    let woody: WoodyState = {
      pos: { kind: "corridor", corridorId: APPROACH, distance: atStart ? 1.4 : length - 1.4 },
      dir: atStart ? -1 : 1,
      heading: { x: -west.heading.x, y: -west.heading.y },
      arrivedBy: null,
      trail: [],
    };
    let input: Dir | null = "up";
    const start = empty(maze);
    let treatsEaten: readonly boolean[] = start.treatsEaten;
    let powerUpsTaken: readonly boolean[] = start.powerUpsTaken;

    const westSet = realIds(WEST);
    const northSet = realIds(NORTH);
    const nextSet = realIds(NEXT_JUNCTION);
    let wrapped = false;
    let metresSinceWrap = 0;
    let passedNext = false;
    let backOnWestSide = false;
    let lastPos = woody.pos;

    for (let tick = 0; tick < 2000 && metresSinceWrap < 250; tick++) {
      const r = advanceWoody({ woody, input, treatsEaten, powerUpsTaken }, ctx, STEP);
      woody = r.woody;
      input = r.input; // no new press: the buffered Up is only carried over
      treatsEaten = r.treatsEaten;
      powerUpsTaken = r.powerUpsTaken;
      const p = woody.pos;
      const onWest = p.kind === "junction" ? p.junctionId === WEST : westSet.has(p.corridorId);
      const onNorth = p.kind === "junction" ? p.junctionId === NORTH : northSet.has(p.corridorId);
      if (!wrapped && onNorth) wrapped = true;
      if (wrapped) {
        metresSinceWrap += r.travelled;
        if (onWest) backOnWestSide = true;
        // Past the next junction: on a corridor of 49426598 that is not the one he came down.
        if (p.kind === "corridor" && nextSet.has(p.corridorId) && !northSet.has(p.corridorId)) passedNext = true;
        if (p.kind === "junction" && p.junctionId === NEXT_JUNCTION) passedNext = true;
      }
      lastPos = p;
    }

    expect(wrapped).toBe(true); // the first wrap W->N happened
    expect(passedNext).toBe(true); // he reached and went through 49426598
    expect(backOnWestSide).toBe(false); // no second wrap, no U-turn back north
    expect(lastPos).toBeDefined();
  });
});
