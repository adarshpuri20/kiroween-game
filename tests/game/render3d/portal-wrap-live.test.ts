// characters-feel-world task 8.16 (R4): the wrap effect on the live path (buildScene on the real Gaslamp maze, the real
// sim stepping Woody through the real portal). **Validates: Requirement 30**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { PORTAL_GLOW_ALPHA } from "../../../game/render3d/portal-markers";
import { SCALE_IN_FROM } from "../../../game/render/wrap-model";
import { buildScene, disposeScene, updateScene, type SceneHandle } from "../../../game/render3d/scene";
import { normaliseAngle } from "../../../game/render3d/smooth-motion";
import { createRound, type GameState } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";

const OUT = { north: { x: 0, y: 1 }, east: { x: 1, y: 0 }, south: { x: 0, y: -1 }, west: { x: -1, y: 0 } } as const;
const RATE = DEFAULT_CONFIG.tickRate;
const ALPHAS = [0, 0.25, 0.5, 0.75, 1];

/** Round at the start of the portal's `from` end with Woody heading out of the map, ready to wrap on the next tick. */
function setup(h: SceneHandle) {
  const maze = gaslampMaze!;
  const ctx = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
  const link = maze.portals![0]!;
  const round = createRound(ctx, 0);
  const start: GameState = {
    ...round, screen: "playing", timers: { ...round.timers, countdown: 0, grace: 0 },
    woody: { ...round.woody, pos: { kind: "junction", junctionId: link.from }, heading: OUT[link.fromSide], arrivedBy: null },
  };
  const exit = h.data.portalEnds[0]!;
  const entry = h.data.portalEnds[1]!;
  return { ctx, start, exit, entry };
}

const dist = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
const glow = (h: SceneHandle, end: number) => h.discs.pool.getY(h.discs.lamps + end);

describe("wrap effect on the live scene", () => {
  it.skipIf(!gaslampMaze)(gaslampName("Woody wraps: no streak, entry and exit flash then settle, scale-in, no spin"), () => {
    const maze = gaslampMaze!;
    const h = buildScene(maze, gaslampCity(maze));
    try {
      const { ctx, start, exit, entry } = setup(h);
      expect(dist(exit, entry)).toBeGreaterThan(100);
      updateScene(h, start, start, 0, false, start.tick);
      expect(dist(h.woody.root.position, exit)).toBeLessThan(5);
      expect(glow(h, 0)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);

      const wrapped = step(start, ctx, []).state;
      let peak = 0;
      for (const alpha of ALPHAS) {
        updateScene(h, start, wrapped, alpha, false, wrapped.tick);
        const p = h.woody.root.position;
        // never between the two portals: always at the entry end
        expect(dist(p, entry)).toBeLessThan(20);
        expect(dist(p, exit)).toBeGreaterThan(100);
        // glow on both ends: above idle at the event, never above 0.35
        expect(glow(h, 1)).toBeGreaterThan(PORTAL_GLOW_ALPHA);
        expect(glow(h, 0)).toBeGreaterThan(PORTAL_GLOW_ALPHA);
        peak = Math.max(peak, glow(h, 1));
        expect(peak).toBeLessThanOrEqual(0.35 + 1e-9);
        // facing snaps with the position (no spin) and the blob/silhouette read the same scale
        expect(h.motion[0]!.yaw).toBeCloseTo(normaliseAngle(h.facing.woody), 9);
      }
      updateScene(h, start, wrapped, 0, false, wrapped.tick);
      expect(glow(h, 1)).toBeCloseTo(0.35, 6);
      expect(h.woody.inner.scale.x).toBeCloseTo(SCALE_IN_FROM, 6); // no view fitted: base scale is 1

      // Keep stepping: scale back to 1 after 0.15 s, glow back to idle after 0.35 s, Woody never streaks.
      let prev = wrapped;
      let cur = wrapped;
      let scaleAt10 = 0;
      for (let i = 1; i <= 26; i++) {
        prev = cur;
        cur = step(prev, ctx, []).state;
        updateScene(h, prev, cur, 0, false, cur.tick);
        expect(dist(h.woody.root.position, exit)).toBeGreaterThan(100);
        if (i === 10) scaleAt10 = h.woody.inner.scale.x;
      }
      expect(scaleAt10).toBeCloseTo(1, 6);
      expect(glow(h, 0)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
      expect(glow(h, 1)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
      expect(RATE * 0.35).toBeLessThan(26);
      // tension and catch logic read graph positions: finite, in range, unaffected by the jump
      expect(h.tension.tension).toBeGreaterThanOrEqual(0);
      expect(h.tension.tension).toBeLessThanOrEqual(1);
    } finally {
      disposeScene(h);
    }
  });

  it.skipIf(!gaslampMaze)(gaslampName("Reduce_Motion: instant wrap, no flash, no scale-in"), () => {
    const maze = gaslampMaze!;
    const h = buildScene(maze, gaslampCity(maze));
    try {
      const { ctx, start, exit, entry } = setup(h);
      updateScene(h, start, start, 0, true, start.tick);
      const wrapped = step(start, ctx, []).state;
      for (const alpha of ALPHAS) {
        updateScene(h, start, wrapped, alpha, true, wrapped.tick);
        expect(dist(h.woody.root.position, entry)).toBeLessThan(20);
        expect(dist(h.woody.root.position, exit)).toBeGreaterThan(100);
        expect(glow(h, 0)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
        expect(glow(h, 1)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
        expect(h.woody.inner.scale.x).toBeCloseTo(1, 6);
      }
    } finally {
      disposeScene(h);
    }
  });

  it.skipIf(!gaslampMaze)(gaslampName("a wrap on the death beat or a reset starts no effect"), () => {
    const maze = gaslampMaze!;
    const h = buildScene(maze, gaslampCity(maze));
    try {
      const { ctx, start, entry } = setup(h);
      updateScene(h, start, start, 0, false, start.tick);
      const wrapped = step(start, ctx, []).state;
      const held: GameState = { ...wrapped, screen: "deathBeat" };
      updateScene(h, start, held, 0, false, held.tick);
      expect(glow(h, 1)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
      expect(h.woody.inner.scale.x).toBeLessThanOrEqual(1);
      expect(h.woody.inner.scale.x).toBeGreaterThan(SCALE_IN_FROM + 0.05); // not the scale-in (the beat's own squash only)
      const reset: GameState = { ...wrapped, resetEpoch: start.resetEpoch + 1 };
      updateScene(h, start, reset, 0, false, reset.tick);
      expect(glow(h, 1)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
      expect(dist(h.woody.root.position, entry)).toBeLessThan(20);
    } finally {
      disposeScene(h);
    }
  });
});
