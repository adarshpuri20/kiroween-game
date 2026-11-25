// characters-feel-world task 3.11 (Requirement 31): the common actor size factor.
// The factor is picked by test: the largest value (to 0.01) at which no actor in any form reaches the 28 m footprint
// cap at the two test viewports on the Gaslamp fit. Forest's decision (2026-11-17) lets it sit below the 1.4 to 1.6
// range of Requirement 31.1 when the street width does not allow more.
// **Validates: Requirements 31.1, 31.2, 31.3, 31.4, 31.6, 31.7**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { actorScreenHeightPx, WOODY_HEIGHT } from "../../../game/render3d/actors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { applyView, buildScene, updateScene } from "../../../game/render3d/scene";
import {
  ACTOR_FOOTPRINT_CAP_M, ACTOR_REFERENCE_HEIGHT_M, ACTOR_SIZE_FACTOR, ACTOR_TARGET_PX, actorScaleFactor, footprintCapScale,
  MAX_ACTOR_SCALE, wantedScale,
} from "../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { mazeExtent } from "../../../game/render/extent";
import { createRound } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

const VIEWPORTS = [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }] as const;
const FORMS = ["active", "frightened", "den"] as const;
const NAMES = ["Wolfy", "Drac", "Mummie", "Franky"];
const N = 24;

// Task 3.23 second pass: every monster is scaled as if it were ACTOR_REFERENCE_HEIGHT_M tall (`scaleH`), so its screen
// height is proportional to its model height: 32 x factor x height / reference px. Woody scales from his own height.
type Case = { name: string; form: string; height: number; scaleH: number; foot: number };
const CASES: Case[] = [
  ...FORMS.map((form) => ({ name: "Woody", form, height: WOODY_HEIGHT, scaleH: WOODY_HEIGHT, foot: WOODY_FOOTPRINT_M })),
  ...NAMES.flatMap((name, slot) =>
    FORMS.map((form) => ({
      name, form, height: HEIGHTS_M[slot]!, scaleH: ACTOR_REFERENCE_HEIGHT_M, foot: FOOTPRINT_M[slot]![form],
    }))),
];
const expectedPx = (c: { height: number; scaleH: number }): number => ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR * (c.height / c.scaleH);
/** Perspective makes the projected height of a shorter model a little under proportional; 3% is the allowed spread. */
const PROPORTION_TOL = 0.03;
const expectProportional = (px: number, c: { height: number; scaleH: number }, who: string): void => {
  const want = expectedPx(c);
  expect(Math.abs(px / want - 1), `${who}: ${px.toFixed(2)} px vs ${want.toFixed(2)}`).toBeLessThanOrEqual(PROPORTION_TOL);
};

function fit(canvas: { width: number; height: number }) {
  const e = mazeExtent(gaslampMaze!);
  const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
  return { e, pose: fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG) };
}

describe("ACTOR_SIZE_FACTOR", () => {
  it("is the pinned common factor and scales the clamp with it", () => {
    expect(ACTOR_SIZE_FACTOR).toBe(1.4);
    expect(MAX_ACTOR_SCALE).toBeCloseTo(4.5 * ACTOR_SIZE_FACTOR, 12);
  });

  it("no frightened or den footprint is wider than its active form, for Woody and the four monsters", () => {
    for (let slot = 0; slot < 4; slot++) {
      expect(FOOTPRINT_M[slot]!.frightened).toBeLessThanOrEqual(FOOTPRINT_M[slot]!.active);
      expect(FOOTPRINT_M[slot]!.den).toBeLessThanOrEqual(FOOTPRINT_M[slot]!.active);
    }
  });

  for (const canvas of VIEWPORTS) {
    it.skipIf(!gaslampAvailable)(gaslampName(`wanted scale x footprint fits the 28 m cap for every actor and form at ${canvas.width}x${canvas.height}`), () => {
      const { e, pose } = fit(canvas);
      const lines: string[] = [];
      let limit = Infinity;
      let binding = "";
      for (const c of CASES) {
        let maxWanted = 0;
        for (let i = 0; i <= N; i++) {
          for (let j = 0; j <= N; j++) {
            const x = e.minX + (i / N) * (e.maxX - e.minX);
            const z = -(e.minY + (j / N) * (e.maxY - e.minY));
            maxWanted = Math.max(maxWanted, wantedScale(pose, canvas, x, z, c.scaleH));
          }
        }
        // The cap never binds: the wanted scale is below the cap scale, so the footprint stays within 28 m.
        expect(footprintCapScale(c.foot), `${c.name} ${c.form}`).toBeGreaterThanOrEqual(maxWanted);
        expect(c.foot * maxWanted, `${c.name} ${c.form}`).toBeLessThanOrEqual(ACTOR_FOOTPRINT_CAP_M);
        const l = (ACTOR_FOOTPRINT_CAP_M / (c.foot * maxWanted)) * ACTOR_SIZE_FACTOR;
        if (l < limit) { limit = l; binding = `${c.name} ${c.form}`; }
        lines.push(`${c.name} ${c.form}: ${c.foot.toFixed(2)} m x ${maxWanted.toFixed(3)} = ${(c.foot * maxWanted).toFixed(2)} m`);
      }
      console.info(`${canvas.width}x${canvas.height}: factor limit about ${limit.toFixed(3)} (${binding})\n${lines.join("\n")}`);
      // The first-order limit (wanted scale taken as proportional to the factor) never drops below the factor.
      expect(limit).toBeGreaterThanOrEqual(ACTOR_SIZE_FACTOR);
    });

    it.skipIf(!gaslampAvailable)(gaslampName(`every actor's screen height is 32 x factor x height / reference px, and none is under 32 px, at ${canvas.width}x${canvas.height}`), () => {
      const { e, pose } = fit(canvas);
      const lines: string[] = [];
      for (const c of CASES.filter((k) => k.form === "active")) {
        for (const [i, j] of [[0, 0], [N, N], [N / 2, N / 2], [0, N], [N, 0]] as const) {
          const x = e.minX + (i / N) * (e.maxX - e.minX);
          const z = -(e.minY + (j / N) * (e.maxY - e.minY));
          const k = actorScaleFactor(pose, canvas, x, z, c.scaleH, c.foot);
          const px = actorScreenHeightPx(pose, canvas, { x, y: 0, z }, c.height * k);
          expectProportional(px, c, c.name);
          expect(px, c.name).toBeGreaterThanOrEqual(ACTOR_TARGET_PX);
          if (i === N / 2 && j === N / 2) lines.push(`${c.name} ${px.toFixed(1)} px`);
        }
      }
      console.info(`SCREEN HEIGHTS ${canvas.width}x${canvas.height} (map centre): ${lines.join(", ")}`);
    });
  }

  it.skipIf(!gaslampAvailable)(gaslampName("live path: buildScene actors carry the scaled size (px = 32 x factor)"), () => {
    const maze = gaslampMaze!;
    const round = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    const base = { ...round, monsters: round.monsters.map((m) => ({ ...m, released: true })) }; // on the street (task 2.5)
    const scene = buildScene(maze);
    const size = { width: 1536, height: 864 };
    const pose = fitCamera(scene.data.extent, size, RENDER3D_MARGIN, TILT_DEG);
    applyView(scene, pose, size);
    updateScene(scene, base, base, 0.5, true, 0);
    const wp = scene.woody.root.position;
    const px = actorScreenHeightPx(pose, size, { x: wp.x, y: 0, z: wp.z }, WOODY_HEIGHT * scene.woody.inner.scale.x);
    expect(px).toBeCloseTo(ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR, 1);
    for (const rig of scene.monsters) {
      const p = rig.root.position;
      const h = HEIGHTS_M[scene.monsters.indexOf(rig)]!;
      const mpx = actorScreenHeightPx(pose, size, { x: p.x, y: 0, z: p.z }, h * rig.inner.scale.y);
      expectProportional(mpx, { height: h, scaleH: ACTOR_REFERENCE_HEIGHT_M }, "monster");
      expect(mpx).toBeGreaterThanOrEqual(ACTOR_TARGET_PX);
    }
  });
});
