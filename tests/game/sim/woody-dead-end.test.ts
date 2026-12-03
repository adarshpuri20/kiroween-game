// Dead ends in Woody's view (claude-work-review task 3.3, Requirement 4): any arrow turns Woody round at a junction
// whose only street is the one he came by; screen mode is unchanged.
// **Validates: Requirements 4.1, 4.2, 4.3**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { Dir } from "../../../game/sim/events";
import type { SimContext, WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

const ARROWS: Dir[] = ["up", "down", "left", "right"];
const rad = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });

/** Junction 0 is a Dead_End at the end of corridor "a" (from 1); Woody arrives heading `h`. */
function deadEnd(h: number): Maze {
  const back = rad(h + 180);
  const p: [number, number] = [10 * back.x, 10 * back.y];
  return {
    generatorVersion: "t", attribution: "t", neighbourhoodId: "t", seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
    junctions: [{ id: 0, x: 0, y: 0 }, { id: 1, x: p[0], y: p[1] }],
    corridors: [{ id: "a", from: 1, to: 0, length: 10, polyline: [p, [0, 0]] }],
    treats: [], powerUps: [], puppyStart: 1, den: 1,
  };
}

const ctxOf = (maze: Maze, steering: "woody" | "screen"): SimContext => ({
  maze, index: buildMazeIndex(maze), config: { ...DEFAULT_CONFIG, steering },
});

const atDeadEnd = (h: number): WoodyState => ({
  pos: { kind: "junction", junctionId: 0 }, dir: 1, heading: rad(h),
  arrivedBy: { corridorId: "a", end: "end" }, trail: [],
});

const step = (maze: Maze, steering: "woody" | "screen", woody: WoodyState, press: Dir | null) =>
  advanceWoody({ woody, input: press, treatsEaten: [], powerUpsTaken: [] }, ctxOf(maze, steering), 1);

describe("Dead_End in Woody's view", () => {
  for (const h of [0, 37, 90, 180, 233, 300]) {
    for (const press of ARROWS) {
      it(`heading ${h}°, ${press} turns Woody round and is used`, () => {
        const maze = deadEnd(h);
        const r = step(maze, "woody", atDeadEnd(h), press);
        expect(r.woody.pos.kind).toBe("corridor");
        if (r.woody.pos.kind === "corridor") expect(r.woody.pos.corridorId).toBe("a");
        expect(r.input).toBeNull();
      });
    }
  }

  it("with no press, Woody stays stopped", () => {
    const maze = deadEnd(90);
    const r = step(maze, "woody", atDeadEnd(90), null);
    expect(r.woody.pos.kind).toBe("junction");
  });

  it("screen mode is unchanged: only the arrow nearest straight back on screen turns him round", () => {
    const maze = deadEnd(90); // arrived heading up the screen, so the way back is down
    const moved = ARROWS.filter((press) => step(maze, "screen", atDeadEnd(90), press).woody.pos.kind === "corridor");
    expect(moved).toEqual(["down"]);
  });
});

describe("round start on a Dead_End (finding R-31)", () => {
  for (const press of ARROWS) {
    it(`standing still at the start, ${press} sets Woody off along the only street`, () => {
      const maze = deadEnd(90);
      const still: WoodyState = { ...atDeadEnd(90), heading: { x: 0, y: 0 }, arrivedBy: null };
      const r = step(maze, "woody", still, press);
      expect(r.woody.pos.kind).toBe("corridor");
    });
  }
});

describe("Soho start junction 25502540 is a Dead_End", () => {
  it("has exactly one street, so the rule applies there", () => {
    const i = STAGE_LIST.findIndex((s) => s.displayName.startsWith("Soho"));
    const r = resolveStage(STAGE_REGISTRY[i]!);
    if (!r.ok) throw new Error(r.error.message);
    const b = buildStageMaze(r.value.preset);
    if (!b.ok) throw new Error(b.error.message);
    const index = buildMazeIndex(b.value);
    expect(index.incident.get(25502540)?.length).toBe(1);
  });
});
