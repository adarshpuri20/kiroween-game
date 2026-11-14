// Feature: game-loop, Property 3: Junction turn choice follows the angle rule
// **Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.6, 5.16, 18.2**
import fc from "fast-check";
import { describe, it } from "vitest";
import { chooseOutgoing } from "../../../game/sim/turn";
import { buildMazeIndex, type MazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { referenceTurn } from "../../support/oracles";
import { NUM_RUNS, propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const TOLERANCE_DEG = 60;
const COS_TOLERANCE = Math.cos((TOLERANCE_DEG * Math.PI) / 180);

const unit = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });

// Pressed directions: the four arrows, or any angle (a tenth of a degree grid).
const pressedArb = fc.oneof(
  fc.constant(null),
  fc.constantFrom(0, 90, 180, 270).map(unit),
  fc.integer({ min: 0, max: 3599 }).map((t) => unit(t / 10)),
);
const headingArb = fc.integer({ min: 0, max: 3599 }).map((t) => unit(t / 10));

function checkTurn(
  index: MazeIndex,
  junctionPick: number,
  pressed: { x: number; y: number } | null,
  heading: { x: number; y: number },
  arrivalPick: number | null,
): void {
          const lists = [...index.incident.values()].filter((l) => l.length > 0);
          const list = lists[junctionPick % lists.length]!;
          const arrivedBy =
            arrivalPick === null
              ? null
              : (() => {
                  const a = list[arrivalPick % list.length]!;
                  return { corridorId: a.corridorId, end: a.end };
                })();

          const got = chooseOutgoing(list, pressed, heading, arrivedBy, COS_TOLERANCE);
          // The oracle gets the list in reverse order: its result must not depend on order.
          const ref = referenceTurn([...list].reverse(), pressed, heading, arrivedBy, TOLERANCE_DEG);
          const actual = got && {
            corridorId: got.incidence.corridorId,
            end: got.incidence.end,
            usedPressed: got.usedPressed,
          };
          if (JSON.stringify(actual) !== JSON.stringify(ref)) {
            throw new Error(
              `chooseOutgoing ${JSON.stringify(actual)} != referenceTurn ${JSON.stringify(ref)}; ` +
                `incidences=${JSON.stringify(list.map((i) => [i.corridorId, i.end, i.heading]))}`,
            );
          }
}

describe("Property 3: Junction turn choice follows the angle rule", () => {
  it("chooseOutgoing matches the reference turn at every Junction", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb,
        fc.nat(),
        pressedArb,
        headingArb,
        fc.option(fc.nat(), { nil: null }),
        (maze, junctionPick, pressed, heading, arrivalPick) => {
          checkTurn(buildMazeIndex(maze), junctionPick, pressed, heading, arrivalPick);
        },
      ),
      { ...propConfig("Property 3: Junction turn choice follows the angle rule"), numRuns: NUM_RUNS },
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("chooseOutgoing matches the reference turn on the Gaslamp Maze"), () => {
    const index = buildMazeIndex(gaslampMaze!);
    fc.assert(
      fc.property(fc.nat(), pressedArb, headingArb, fc.option(fc.nat(), { nil: null }), (junctionPick, pressed, heading, arrivalPick) => {
        checkTurn(index, junctionPick, pressed, heading, arrivalPick);
      }),
      { ...propConfig("Property 3: Junction turn choice (Gaslamp)"), numRuns: NUM_RUNS },
    );
  }, 60000);
});
