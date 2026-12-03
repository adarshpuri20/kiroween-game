// Junction rule in Woody's view (steering-and-home task 2.3): turns follow Woody's own sides.
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { dirVector, type Dir } from "../../../game/sim/events";
import type { SimContext, WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { lineWithPortal } from "../../support/portal-line-maze";

const rad = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
const ctxOf = (maze: Maze, steering: "woody" | "screen"): SimContext => ({
  maze,
  index: buildMazeIndex(maze),
  config: { ...DEFAULT_CONFIG, steering },
});
const none = (maze: Maze) => ({
  treatsEaten: maze.treats.map(() => false),
  powerUpsTaken: maze.powerUps.map(() => false),
});

/** Centre junction 0; stem "a" arrives heading `h`; "b" leaves to Woody's left, "c" to his right. */
function tJunction(h: number): Maze {
  const at = (deg: number): [number, number] => [10 * rad(deg).x, 10 * rad(deg).y];
  const stem = at(h + 180);
  const left = at(h + 90);
  const right = at(h - 90);
  const corridor = (id: string, from: number, to: number, p: [number, number], q: [number, number]) =>
    ({ id, from, to, length: 10, polyline: [p, q] as [number, number][] });
  return {
    generatorVersion: "t", attribution: "t", neighbourhoodId: "t", seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 0, x: 0, y: 0 }, { id: 1, x: stem[0], y: stem[1] },
      { id: 2, x: left[0], y: left[1] }, { id: 3, x: right[0], y: right[1] },
    ],
    corridors: [
      corridor("a", 1, 0, stem, [0, 0]),
      corridor("b", 0, 2, [0, 0], left),
      corridor("c", 0, 3, [0, 0], right),
    ],
    treats: [], powerUps: [], puppyStart: 1, den: 1,
  };
}

const arrivedAt = (h: number): WoodyState => ({
  pos: { kind: "junction", junctionId: 0 },
  dir: 1,
  heading: rad(h),
  arrivedBy: { corridorId: "a", end: "end" },
  trail: [],
});

const leaves = (maze: Maze, steering: "woody" | "screen", woody: WoodyState, press: Dir | null): string | null => {
  const r = advanceWoody({ woody, input: press, ...none(maze) }, ctxOf(maze, steering), 1);
  return r.woody.pos.kind === "corridor" ? r.woody.pos.corridorId : null;
};

describe("Woody's view at a T-junction", () => {
  it.each([0, 90, 180, 270])("approach heading %i deg: Left takes his left street, Right his right", (h) => {
    const maze = tJunction(h);
    expect(leaves(maze, "woody", arrivedAt(h), "left")).toBe("b");
    expect(leaves(maze, "woody", arrivedAt(h), "right")).toBe("c");
  });

  it("round start (heading zero) uses the screen compass, exactly as in screen mode", () => {
    const maze = tJunction(0);
    const start: WoodyState = { pos: { kind: "junction", junctionId: 0 }, dir: 1, heading: { x: 0, y: 0 }, arrivedBy: null, trail: [] };
    for (const press of ["up", "down", "left", "right"] as const) {
      expect(leaves(maze, "woody", start, press)).toBe(leaves(maze, "screen", start, press));
    }
  });

  it("screen mode still reads the arrows as screen directions", () => {
    const maze = tJunction(270); // Woody heading south: his left is east (b), but the screen Left is west (c)
    expect(leaves(maze, "woody", arrivedAt(270), "left")).toBe("b");
    expect(leaves(maze, "screen", arrivedAt(270), "left")).toBe("c");
  });
});

describe("Woody's view at a wrap", () => {
  it("keeps a buffered press that the screen drop rule would remove", () => {
    const maze = lineWithPortal(true);
    const ctx = ctxOf(maze, "woody");
    const woody: WoodyState = {
      pos: { kind: "corridor", corridorId: "A", distance: 1 },
      dir: -1,
      heading: { x: -1, y: 0 },
      arrivedBy: null,
      trail: [],
    };
    // 1 m to junction 1, wrap to 4 (east side), then 0.5 m along C. "right" is Woody's north: no street.
    const r = advanceWoody({ woody, input: "right", ...none(maze) }, ctx, 1.5);
    expect(r.woody.pos).toMatchObject({ kind: "corridor", corridorId: "C" });
    expect(r.input).toBe("right");
    expect(dirVector("right")).toEqual({ x: 1, y: 0 });
  });
});
