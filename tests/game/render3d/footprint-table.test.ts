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
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { introProgress } from "../../../game/render3d/intro";
import { MONSTER_HEIGHTS, monsterFootprint } from "../../../game/render3d/monster-rigs";
import { mazeExtent } from "../../../game/render/extent";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, resetPositions, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const FORMS = ["active", "frightened", "den"] as const;
// Frozen numbers, written out here independently of the table module.
const HEIGHTS = [22, 24, 20, 24];
const FOOT: number[][] = [
  [8.855345911949687, 13.836477987421386, 12.452830188679247],
  [10.5, 5.354581673306773, 6.119521912350598],
  [11.764705882352942, 14.11764705882353, 12.352941176470589],
  [11.098265895953757, 11.098265895953757, 11.098265895953757],
];
// The three existing Test_Viewports, then 1536x864 and 1920x1080 as listed by the spec.
const VIEWPORTS = [[1280, 720], [1920, 1080], [1080, 1729], [1536, 864], [1920, 1080]] as const;
const ANCHORS: [number, number][][] = [
  [[675.9178569758842, 298.83701392828885], [676.3990797690954, 288.73860262897534], [675.4491923972546, 308.6718923737577], [676.3990797690954, 288.73860262897534]],
  [[1018.1570746196568, 417.3452191135587], [1018.9990545008776, 400.52925392923595], [1017.3387885173856, 433.6879737488091], [1018.9990545008776, 400.52925392923595]],
  [[584.7565468243392, 809.1706230144033], [585.0657084956374, 797.3001488182434], [584.4515980990461, 820.8793382621369], [585.0657084956374, 797.3001488182434]],
  [[812.801926510914, 346.3784115853854], [813.426188819076, 333.60520115655464], [812.1945892673216, 358.8053134057334], [813.426188819076, 333.60520115655464]],
  [[1018.1570746196568, 417.3452191135587], [1018.9990545008776, 400.52925392923595], [1017.3387885173856, 433.6879737488091], [1018.9990545008776, 400.52925392923595]],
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
    expect(WOODY_FOOTPRINT_M).toBeCloseTo(10.18867924528302, 9);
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
