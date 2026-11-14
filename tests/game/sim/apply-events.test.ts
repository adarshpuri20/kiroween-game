import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import type { InputEvent } from "../../../game/sim/events";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

function handMaze(): Maze {
  return {
    generatorVersion: "test",
    attribution: "© OpenStreetMap contributors",
    neighbourhoodId: "test-hood",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0.5, lon: 0.5 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 40, y: 0 },
      { id: 3, x: 40, y: 40 },
    ],
    corridors: [
      { id: "a", from: 1, to: 2, length: 40, polyline: [[0, 0], [40, 0]] },
      { id: "b", from: 2, to: 3, length: 40, polyline: [[40, 0], [40, 40]] },
    ],
    treats: [{ corridorId: "a", distance: 12 }],
    powerUps: [{ junctionId: 3 }],
    puppyStart: 1,
    den: 3,
  };
}

function makeCtx(): SimContext {
  const maze = handMaze();
  return { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
}

/** Woody on Corridor "a" at distance 20, travelling towards +x. */
function onCorridor(ctx: SimContext, screen: GameState["screen"] = "playing"): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen,
    woody: {
      pos: { kind: "corridor", corridorId: "a", distance: 20 },
      dir: 1,
      heading: { x: 1, y: 0 },
      arrivedBy: { corridorId: "a", end: "start" },
      trail: [],
    },
  };
}

const press = (dir: "up" | "down" | "left" | "right"): InputEvent => ({ type: "dir", dir });

describe("applyEvents: direction presses", () => {
  const ctx = makeCtx();

  it("reverses on the same Corridor and distance without storing the press", () => {
    const s = applyEvents(onCorridor(ctx), ctx, [press("left")]);
    expect(s.woody.pos).toEqual({ kind: "corridor", corridorId: "a", distance: 20 });
    expect(s.woody.dir).toBe(-1);
    expect(s.woody.heading).toEqual({ x: -1, y: 0 });
    expect(s.input).toBeNull();
  });

  it("keeps a non-opposite press in the buffer and does not turn", () => {
    const s = applyEvents(onCorridor(ctx), ctx, [press("up")]);
    expect(s.woody.dir).toBe(1);
    expect(s.input).toBe("up");
  });

  it("a newer press replaces the older one", () => {
    const s = applyEvents(onCorridor(ctx), ctx, [press("up"), press("down")]);
    expect(s.input).toBe("down");
  });

  it("buffers a press while stopped at a Junction", () => {
    const stopped = { ...createRound(ctx, 0), screen: "playing" as const };
    expect(applyEvents(stopped, ctx, [press("right")]).input).toBe("right");
  });

  it("buffers the latest press during the countdown and freezes positions", () => {
    const start = createRound(ctx, 0);
    const s = applyEvents(start, ctx, [press("up"), press("right")]);
    expect(s.input).toBe("right");
    expect(s.screen).toBe("countdown");
    expect(s.woody).toEqual(start.woody);
    expect(s.tick).toBe(start.tick);
  });
});

describe("applyEvents: pause, blur, play again", () => {
  const ctx = makeCtx();

  it("pause pauses and resumes the exact state", () => {
    const playing = onCorridor(ctx);
    const paused = applyEvents(playing, ctx, [{ type: "pause" }]);
    expect(paused.screen).toBe("paused");
    expect({ ...paused, screen: "playing" }).toEqual(playing);
    expect(applyEvents(paused, ctx, [{ type: "pause" }])).toEqual(playing);
  });

  it("blur pauses only while playing", () => {
    expect(applyEvents(onCorridor(ctx), ctx, [{ type: "blur" }]).screen).toBe("paused");
    for (const screen of ["countdown", "paused", "stageCleared", "gameOver"] as const) {
      const s = onCorridor(ctx, screen);
      expect(applyEvents(s, ctx, [{ type: "blur" }]).screen).toBe(screen);
    }
  });

  it("blur does not resume a paused game", () => {
    const paused = onCorridor(ctx, "paused");
    expect(applyEvents(paused, ctx, [{ type: "blur" }]).screen).toBe("paused");
  });

  it("playAgain on game over starts a new round keeping the live high score", () => {
    const over: GameState = { ...onCorridor(ctx, "gameOver"), score: 90, highScore: 90, lives: 0 };
    const s = applyEvents(over, ctx, [{ type: "playAgain" }]);
    expect(s).toEqual(createRound(ctx, 90));
  });

  it("ignores playAgain and pause on other Screens", () => {
    const playing = onCorridor(ctx);
    expect(applyEvents(playing, ctx, [{ type: "playAgain" }])).toEqual(playing);
    const over = onCorridor(ctx, "gameOver");
    expect(applyEvents(over, ctx, [{ type: "pause" }])).toEqual(over);
  });
});

describe("applyEvents: ignored events", () => {
  const ctx = makeCtx();

  it("ignores every event on stageCleared", () => {
    const cleared = onCorridor(ctx, "stageCleared");
    const events: InputEvent[] = [press("left"), press("up"), { type: "pause" }, { type: "playAgain" }];
    expect(applyEvents(cleared, ctx, events)).toEqual(cleared);
  });

  it("ignores direction presses while paused and on game over", () => {
    for (const screen of ["paused", "gameOver"] as const) {
      const s = onCorridor(ctx, screen);
      expect(applyEvents(s, ctx, [press("left")])).toEqual(s);
    }
  });

  it("does not mutate the input state or the events", () => {
    const state = onCorridor(ctx);
    const frozen = JSON.stringify(state);
    const events: readonly InputEvent[] = Object.freeze([
      Object.freeze(press("left")),
      Object.freeze(press("up")),
      Object.freeze({ type: "pause" } as const),
    ]);
    applyEvents(state, ctx, events);
    expect(JSON.stringify(state)).toBe(frozen);
  });
});
