// visual-pipeline-characters task 1.1: frozen footprint and height table (snapshot of the pre-redesign numbers).
// INTENTIONAL SNAPSHOT CHANGE (task 7.2 corrections, decision C1 by Forest/Claude): Drac's active footprint is now
// 9.0 m (was 4.78 m); height stays 24 m. His frightened and den footprints and every other number are unchanged.
// FROZEN_MONSTER_ANCHORS in tests/support/test-viewports.ts and ANCHORS below changed with it.
// **Validates: Requirements 16.2, 16.5, 7.9**
import { describe, expect, it } from "vitest";
import { WOODY_FOOTPRINT_M, WOODY_HEIGHT_M } from "../../../game/render3d/characters/woody";
import * as monsterRigs from "../../../game/render3d/monster-rigs";
import { monsterAnchors3d } from "../../../game/render3d/anchors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { FOOTPRINT_M, HEIGHTS_M, scaledFootprintM, scaledHeightM } from "../../../game/render3d/footprint-table";
import { ACTOR_SIZE_FACTOR, MAX_ACTOR_SCALE } from "../../../game/render3d/readability";
import { introProgress } from "../../../game/render3d/intro";
import { MONSTER_HEIGHTS, monsterFootprint } from "../../../game/render3d/monster-rigs";
import { mazeExtent } from "../../../game/render/extent";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, resetPositions, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const FORMS = ["active", "frightened", "den"] as const;
// Frozen numbers, written out here independently of the table module.
// INTENTIONAL CHANGE (task 3.23 second pass, Forest 2026-11-17 21:54): heights were [22, 24, 20, 24], now one per monster.
const HEIGHTS = [18, 30, 25, 20];
const FOOT: number[][] = [
  // INTENTIONAL CHANGE (characters-feel-world 3.11, Forest 2026-11-17): frightened and den no wider than active,
  // active forms slimmed so ACTOR_SIZE_FACTOR fits under the 28 m cap. Old values in footprint-table.ts.
  [8.6, 7.5, 8.4],
  [9.6, 5.354581673306773, 6.119521912350598],
  [8.4, 7.2, 7.9], // task 3.23 second pass: Mummie active 8.4 (was 7.9)
  [9.5, 8.6, 9.1],
];
// The three existing Test_Viewports, then 1536x864 and 1920x1080 as listed by the spec.
const VIEWPORTS = [[1280, 720], [1920, 1080], [1080, 1729], [1536, 864], [1920, 1080]] as const;
const ANCHORS: [number, number][][] = [
  // Task 3.23 second pass: new heights [18, 30, 25, 20] on the 24 m reference scale (same numbers as test-viewports.ts).
  [[674.9926007773954, 318.253421009154], [677.9233564134518, 256.75181250639434], [676.6445592974669, 283.58723973006454], [675.4491923972546, 308.6718923737577]],
  [[1016.5432099369328, 449.5772152956391], [1021.6779150124718, 347.0272331549249], [1019.4292535451748, 391.93734774171105], [1017.3387885173856, 433.6879737488091]],
  [[584.1507767878089, 832.4295786192323], [586.0193627045963, 760.6839420550648], [585.2218965632248, 791.3032009486722], [584.4515980990461, 820.8793382621369]],
  [[811.6034979831195, 370.8998019837629], [815.4079097030531, 293.0566408297622], [813.7448895149969, 327.08417465921946], [812.1945892673216, 358.8053134057334]],
  [[1016.5432099369328, 449.5772152956391], [1021.6779150124718, 347.0272331549249], [1019.4292535451748, 391.93734774171105], [1017.3387885173856, 433.6879737488091]],
];

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const index = buildMazeIndex(maze);
const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
const fresh = createRound(sim, 0);
const playing: GameState = { ...fresh, screen: "playing", resetEpoch: 1 };

describe("frozen footprint and height table", () => {
  it("heights match the frozen numbers", () => {
    expect([...HEIGHTS_M]).toEqual(HEIGHTS);
    expect([...MONSTER_HEIGHTS]).toEqual(HEIGHTS);
  });

  it("footprints match for every monster and form", () => {
    for (let slot = 0; slot < 4; slot++) {
      FORMS.forEach((form, f) => {
        expect(FOOTPRINT_M[slot]![form]).toBe(FOOT[slot]![f]);
        expect(monsterFootprint(slot, form)).toBe(FOOT[slot]![f]);
      });
      expect(monsterFootprint(slot, "frightenedFlash")).toBe(FOOT[slot]![1]);
    }
  });

  it("the part-list footprint derivation is gone: the table is the only source", () => {
    expect("derivedMonsterFootprint" in monsterRigs).toBe(false);
    expect("MONSTER_SCALES" in monsterRigs).toBe(false);
  });

  it("is frozen", () => {
    expect(Object.isFrozen(HEIGHTS_M)).toBe(true);
    expect(Object.isFrozen(FOOTPRINT_M)).toBe(true);
    expect(FOOTPRINT_M.every((r) => Object.isFrozen(r))).toBe(true);
  });

  it("Woody height and footprint", () => {
    expect(WOODY_HEIGHT_M).toBe(20);
    expect(WOODY_FOOTPRINT_M).toBe(7.67); // task 3.11: was 10.18867924528302
  });

  it("no frightened or den footprint is wider than the active form (task 3.11)", () => {
    for (let slot = 0; slot < 4; slot++) {
      expect(FOOTPRINT_M[slot]!.frightened).toBeLessThanOrEqual(FOOTPRINT_M[slot]!.active);
      expect(FOOTPRINT_M[slot]!.den).toBeLessThanOrEqual(FOOTPRINT_M[slot]!.active);
    }
  });

  it("pins the size factor and the scaled exports (task 3.11)", () => {
    expect(ACTOR_SIZE_FACTOR).toBe(1.4);
    expect(MAX_ACTOR_SCALE).toBeCloseTo(4.5 * 1.4, 12);
    for (let slot = 0; slot < 4; slot++) {
      expect(scaledHeightM(slot)).toBeCloseTo(HEIGHTS[slot]! * 1.4, 9);
      FORMS.forEach((form, f) => expect(scaledFootprintM(slot, form)).toBeCloseTo(FOOT[slot]![f]! * 1.4, 9));
    }
  });

  VIEWPORTS.forEach(([width, height], v) => {
    it(`monster anchors at viewport ${v} (${width}x${height})`, () => {
      const canvas = { width, height };
      const pose = fitCamera(mazeExtent(maze), canvas, RENDER3D_MARGIN, TILT_DEG);
      const anchors = monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, playing, playing, 0, false);
      anchors.forEach((a, i) => {
        expect(a).not.toBeNull();
        expect(a!.x).toBeCloseTo(ANCHORS[v]![i]![0], 6);
        expect(a!.y).toBeCloseTo(ANCHORS[v]![i]![1], 6);
      });
    });
  });
});

describe("resetEpoch gates the opening camera move", () => {
  it("a new round (createRound, used by app.ts start and play again) starts at epoch 0 and runs the intro", () => {
    expect(fresh.resetEpoch).toBe(0);
    expect(introProgress(fresh.tick, DEFAULT_CONFIG.tickRate, false)).toBeLessThan(1);
  });

  it("resetPositions increments the epoch, which the renderer treats as 'skip the intro'", () => {
    const after = resetPositions({ ...playing, resetEpoch: 0 }, sim);
    expect(after.resetEpoch).toBe(1);
  });

  it("monster anchors are null at epoch 0 and tick 0, present at epoch 1", () => {
    const canvas = { width: 1280, height: 720 };
    const pose = fitCamera(mazeExtent(maze), canvas, RENDER3D_MARGIN, TILT_DEG);
    const early: GameState = { ...playing, resetEpoch: 0, tick: 0 };
    expect(monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, early, early, 0, false).every((a) => a === null)).toBe(true);
    expect(monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, playing, playing, 0, false).every((a) => a !== null)).toBe(true);
  });
});
