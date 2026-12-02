// Screen compass (2026-12-01): Forest's Soho recording showed Up turning Woody round on a diagonal street, and the
// angle rule left some streets with no arrow at all (Venice and Barcelona about 15%). The compass hands every street
// at a Junction its own arrow, as the street looks on screen, and only the arrow nearest straight back reverses.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { TILT_DEG } from "../../../game/render3d/camera";
import { applyEvents } from "../../../game/sim/apply-events";
import { ARROWS, ASSIGN_MAX_DEG, assignArrows, nearestArrows, toScreen, type Arrow } from "../../../game/sim/compass";
import { dirVector } from "../../../game/sim/events";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { chooseOutgoing } from "../../../game/sim/turn";
import { headingAt } from "../../../planner/geometry";
import { buildMazeIndex, type Incidence } from "../../../planner/maze-index";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const SCALE = DEFAULT_CONFIG.compassNorthScale!;
const COS60 = Math.cos(Math.PI / 3);
const rad = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
const inc = (corridorId: string, end: "start" | "end", deg: number): Incidence =>
  ({ corridorId, end, other: 2, length: 10, lengthMm: 10000, heading: rad(deg) });
const angleDeg = (a: Arrow, v: { x: number; y: number }) => {
  const d = dirVector(a);
  return (Math.acos(Math.max(-1, Math.min(1, d.x * v.x + d.y * v.y))) * 180) / Math.PI;
};

/** Woody mid-way along corridor 0 of a small maze with the given heading. */
function midStreet(heading: { x: number; y: number }) {
  const maze = fc.sample(syntheticMazeArb, { numRuns: 1, seed: 7 })[0]!;
  const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
  const corridor = maze.corridors[0]!;
  const state: GameState = {
    ...createRound(ctx, 0), screen: "playing", input: null,
    woody: { pos: { kind: "corridor", corridorId: corridor.id, distance: corridor.length / 2 }, dir: 1, heading, arrivedBy: null, trail: [] },
  };
  return { ctx, state };
}

describe("screen compass", () => {
  it("north-south scale is cos of the camera tilt, so the compass matches what the camera shows", () => {
    expect(SCALE).toBeCloseTo(Math.cos((TILT_DEG * Math.PI) / 180), 12);
  });

  it("toScreen shortens north-south and keeps unit length; east-west is unchanged", () => {
    expect(toScreen(rad(0), SCALE)).toEqual({ x: 1, y: 0 });
    const s = toScreen(rad(45), SCALE);
    expect(Math.hypot(s.x, s.y)).toBeCloseTo(1, 12);
    expect((Math.atan2(s.y, s.x) * 180) / Math.PI).toBeLessThan(45); // a 45 degree street looks flatter
  });

  it("the recorded case: running down-right on a diagonal street, Up waits for the corner and Left turns round", () => {
    const { ctx, state } = midStreet(rad(-35));
    const up = applyEvents(state, ctx, [{ type: "dir", dir: "up" }]);
    expect(up.woody.dir).toBe(1);
    expect(up.input).toBe("up");
    const left = applyEvents(state, ctx, [{ type: "dir", dir: "left" }]);
    expect(left.woody.dir).toBe(-1);
    expect(left.input).toBeNull();
  });

  it("at a Junction every street gets its own arrow, and back is the arrow nearest straight back", () => {
    // Arrived travelling down-right; back points up-left. Streets: up-ish (80), right-ish (-10), down-ish (-100).
    const list = [inc("a", "end", 145), inc("b", "start", 80), inc("c", "start", -10), inc("d", "start", -100)];
    const m = assignArrows(list, { corridorId: "a", end: "end" }, SCALE, COS60);
    expect(m.get("left")?.corridorId).toBe("a");
    expect(m.get("up")?.corridorId).toBe("b");
    expect(m.get("right")?.corridorId).toBe("c");
    expect(m.get("down")?.corridorId).toBe("d");
  });

  it("a fork the old rule could not split: two streets 25 degrees either side of up both get an arrow", () => {
    const list = [inc("a", "end", -90), inc("b", "start", 65), inc("c", "start", 115)];
    const m = assignArrows(list, { corridorId: "a", end: "end" }, SCALE, COS60);
    const takers = new Set([...m.entries()].filter(([, s]) => s.corridorId !== "a").map(([, s]) => s.corridorId));
    expect(takers).toEqual(new Set(["b", "c"]));
    expect(m.get("up")?.corridorId).toBe("b"); // a tie between the two halves of the fork: first street wins
    expect(m.get("left")?.corridorId).toBe("c");
  });

  it("chooseOutgoing follows the assignment; an arrow with no street stays buffered", () => {
    const list = [inc("a", "end", 145), inc("c", "start", -35)];
    const arrived = { corridorId: "a", end: "end" as const };
    const right = chooseOutgoing(list, dirVector("right"), rad(-35), arrived, COS60, SCALE);
    expect(right).toMatchObject({ usedPressed: true, incidence: { corridorId: "c" } });
    const left = chooseOutgoing(list, dirVector("left"), rad(-35), arrived, COS60, SCALE);
    expect(left).toMatchObject({ usedPressed: true, incidence: { corridorId: "a" } });
    const up = chooseOutgoing(list, dirVector("up"), rad(-35), arrived, COS60, SCALE);
    expect(up).toMatchObject({ usedPressed: false, incidence: { corridorId: "c" } });
  });

  const junctionArb = fc
    .array(fc.integer({ min: 0, max: 3599 }), { minLength: 1, maxLength: 6 })
    .chain((degs) => fc.tuple(fc.constant(degs), fc.option(fc.nat({ max: degs.length - 1 }), { nil: null })));

  it("property: every street's own arrow is within 90 degrees, back only on the nearest arrows, as many streets covered as possible, and left-over arrows keep the old angle rule", () => {
    fc.assert(
      fc.property(junctionArb, ([degs, backPick]) => {
        const list = degs.map((d, i) => inc(`c${i}`, "start", d / 10));
        const arrivedBy = backPick === null ? null : { corridorId: `c${backPick}`, end: "start" as const };
        const m = assignArrows(list, arrivedBy, SCALE, COS60);
        const back = backPick === null ? undefined : list[backPick];
        const byStreet = new Map<Incidence, Arrow[]>();
        for (const [a, s] of m) byStreet.set(s, [...(byStreet.get(s) ?? []), a]);
        for (const [s, arrows] of byStreet) {
          if (s === back) expect(new Set(arrows)).toEqual(new Set(nearestArrows(toScreen(s.heading, SCALE))));
          else for (const a of arrows) expect(angleDeg(a, toScreen(s.heading, SCALE))).toBeLessThanOrEqual(ASSIGN_MAX_DEG + 1e-6);
        }
        if (back !== undefined) expect(byStreet.has(back)).toBe(true);
        // Coverage: no arrow outside back could have been moved to an uncovered street it reaches within 90 degrees
        // while its own street keeps another arrow (else the search missed a pairing that covers more).
        const uncovered = list.filter((s) => s !== back && !byStreet.has(s));
        for (const a of ARROWS) {
          const s0 = m.get(a);
          if (s0 === back && back !== undefined) continue;
          const shared = s0 === undefined || (byStreet.get(s0)?.length ?? 0) > 1;
          if (!shared) continue;
          for (const s of uncovered) expect(angleDeg(a, toScreen(s.heading, SCALE))).toBeGreaterThan(ASSIGN_MAX_DEG - 1e-6);
        }
        // Left-over rule: any arrow within 60 degrees of some non-back street is never left without a street.
        for (const a of ARROWS) {
          if (m.has(a)) continue;
          for (const s of list) if (s !== back) expect(angleDeg(a, toScreen(s.heading, SCALE))).toBeGreaterThan(60 - 1e-6);
        }
        // Same input, same answer.
        expect([...assignArrows(list, arrivedBy, SCALE, COS60)]).toEqual([...m]);
      }),
      propConfig("screen compass assignment"),
    );
  });

  it("property: mid-street, exactly the arrows nearest straight back (on screen) reverse Woody", () => {
    fc.assert(
      fc.property(syntheticMazeArb, fc.nat(), fc.double({ min: 0.01, max: 0.99, noNaN: true }), fc.constantFrom<1 | -1>(1, -1), (maze, ci, frac, dir) => {
        const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
        const corridor = maze.corridors[ci % maze.corridors.length]!;
        const distance = corridor.length * frac;
        const heading = headingAt(ctx.index.corridors.get(corridor.id)!.corridor, distance, dir);
        const before: GameState = {
          ...createRound(ctx, 0), screen: "playing", input: null,
          woody: { pos: { kind: "corridor", corridorId: corridor.id, distance }, dir, heading, arrivedBy: null, trail: [] },
        };
        const backArrows = nearestArrows(toScreen({ x: -heading.x, y: -heading.y }, SCALE));
        expect(backArrows.length).toBeGreaterThanOrEqual(1);
        for (const a of ARROWS) {
          const after = applyEvents(before, ctx, [{ type: "dir", dir: a }]);
          expect(after.woody.dir !== dir).toBe(backArrows.includes(a));
          expect(after.woody.pos).toEqual(before.woody.pos);
        }
      }),
      propConfig("screen compass reversal"),
    );
  });
});
