import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { frankyTarget } from "../../planner/personality-franky";
import { pathLength } from "../../planner/path-length";
import { propConfig } from "../support/prop-config";
import { positionArb, syntheticMazeArb } from "../support/synthetic-maze";

const params = { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 };

function setup(
  mazeIndex: ReturnType<typeof buildMazeIndex>,
  pos: MonsterView["pos"],
  woody: MonsterView["pos"],
  charging: boolean,
  seed: number,
  beatIndex: number,
) {
  const self: MonsterView = { name: "franky", pos, mode: "normal", charging, last: null, released: true };
  const world: WorldSnapshot = {
    neighbourhoodId: "synthetic",
    seed,
    beatIndex,
    woody: { pos: woody, dir: 1, heading: { x: 1, y: 0 } },
    trail: [],
    monsters: [self],
    params,
  };
  return frankyTarget(mazeIndex, self, world);
}

const scenario = syntheticMazeArb.chain((maze) =>
  fc.tuple(
    fc.constant(maze),
    positionArb(maze),
    positionArb(maze),
    positionArb(maze),
    fc.boolean(),
    fc.integer({ min: 0, max: 0xffffff }),
    fc.integer({ min: 0, max: 1000 }),
  ),
);

describe("franky personality properties", () => {
  // monster-agents, Property 8: Wanderer switches by range
  // **Validates: Requirements 5.1, 5.3, 5.6, 5.7**
  it("Property 8: charges by range with hysteresis, otherwise wanders to a reachable Junction", () => {
    fc.assert(
      fc.property(scenario, ([maze, franky, woody, , charging, seed, beat]) => {
        const index = buildMazeIndex(maze);
        const r = setup(index, franky, woody, charging, seed, beat);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const d = pathLength(index, franky, woody);
        if (!d.ok) throw new Error("distance failed");
        const expectCharge = d.value <= 120 || (charging && d.value <= 180);
        expect(r.value.charging).toBe(expectCharge);
        if (expectCharge) {
          expect(r.value.target).toEqual(woody);
          expect(r.value.intentKind).toBe("charging");
        } else {
          expect(r.value.intentKind).toBe("wandering");
          expect(r.value.target.kind).toBe("junction");
          expect(pathLength(index, franky, r.value.target).ok).toBe(true);
          if (r.value.target.kind === "junction") {
            expect(index.junctions.has(r.value.target.junctionId)).toBe(true);
          }
        }
      }),
      propConfig("Property 8"),
    );
  });

  // monster-agents, Property 9: Wander target depends only on seed, Beat and name
  // **Validates: Requirements 5.2, 5.5, 18.1**
  it("Property 9: wander target ignores Woody and changes only with the epoch", () => {
    fc.assert(
      fc.property(scenario, fc.integer({ min: 0, max: 5 }), ([maze, franky, w1, w2, , seed, beat], shift) => {
        const index = buildMazeIndex(maze);
        const far = (w: typeof w1) => {
          const d = pathLength(index, franky, w);
          return d.ok && d.value > 180;
        };
        fc.pre(far(w1) && far(w2));
        const a = setup(index, franky, w1, false, seed, beat);
        const b = setup(index, franky, w2, false, seed, beat);
        expect(a).toEqual(b);
        // Same epoch, other Beat: same target.
        const epochStart = Math.floor(beat / 6) * 6;
        const c = setup(index, franky, w1, false, seed, epochStart + shift);
        expect(c).toEqual(a);
      }),
      propConfig("Property 9"),
    );
  });
});
