// characters-feel-world task 3.12: scaled actors stay inside the corridor.
// Positions are fractions of the Gaslamp maze extent (as in actor-size-factor.test.ts), at both test viewports.
// Clamp handling: where the wanted scale reaches MAX_ACTOR_SCALE the size target is out of reach by design, so the
// 1.4 x 32 px height check is skipped for that sample (counted and reported); the footprint check always runs.
// **Validates: Requirements 31.1, 31.2, 31.3, 31.4, 31.6, 31.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { actorScreenHeightPx, WOODY_HEIGHT } from "../../../../game/render3d/actors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../../game/render3d/camera";
import { WOODY_FOOTPRINT_M } from "../../../../game/render3d/characters/woody";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../../game/render3d/footprint-table";
import {
  ACTOR_FOOTPRINT_CAP_M, ACTOR_REFERENCE_HEIGHT_M, ACTOR_SIZE_FACTOR, ACTOR_TARGET_PX, actorScaleFactor, MAX_ACTOR_SCALE,
  wantedScale,
} from "../../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../../game/render3d/streets";
import { mazeExtent } from "../../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { propConfig } from "../../../support/prop-config";

const VIEWPORTS = [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }] as const;
const FORMS = ["active", "frightened", "den"] as const;
const NAMES = ["Wolfy", "Drac", "Mummie", "Franky"];

// Task 3.23 second pass: monsters are scaled from one reference height (`scaleH`), so screen height is proportional to
// model height. Woody scales from his own height.
type Case = { name: string; form: string; height: number; scaleH: number; foot: number };
const CASES: Case[] = [
  ...FORMS.map((form) => ({ name: "Woody", form, height: WOODY_HEIGHT, scaleH: WOODY_HEIGHT, foot: WOODY_FOOTPRINT_M })),
  ...NAMES.flatMap((name, slot) =>
    FORMS.map((form) => ({
      name, form, height: HEIGHTS_M[slot]!, scaleH: ACTOR_REFERENCE_HEIGHT_M, foot: FOOTPRINT_M[slot]![form],
    }))),
];

describe("Property 21: scaled actors stay inside the corridor", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("footprint <= 28 m, one common factor, height >= 1.4 x 32 px"), () => {
    const e = mazeExtent(gaslampMaze!);
    const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
    const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
    const poses = VIEWPORTS.map((canvas) => ({ canvas, pose: fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG) }));
    let worstMargin = Infinity;
    let worstWho = "";
    let clamped = 0;
    let checked = 0;
    // Feature: characters-feel-world, Property 21: scaled actors stay inside the corridor
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: poses.length - 1 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (v, fx, fy) => {
          const { canvas, pose } = poses[v]!;
          const x = e.minX + fx * (e.maxX - e.minX);
          const z = -(e.minY + fy * (e.maxY - e.minY));
          for (const c of CASES) {
            const k = actorScaleFactor(pose, canvas, x, z, c.scaleH, c.foot);
            const margin = ACTOR_FOOTPRINT_CAP_M - k * c.foot;
            if (margin < worstMargin) { worstMargin = margin; worstWho = `${c.name} ${c.form} ${canvas.width}x${canvas.height}`; }
            if (margin < -1e-9) return false;
            if (wantedScale(pose, canvas, x, z, c.scaleH) >= MAX_ACTOR_SCALE) { clamped++; continue; }
            checked++;
            const px = actorScreenHeightPx(pose, canvas, { x, y: 0, z }, c.height * k);
            // Proportional to model height: 32 x factor x height / reference px, and never under the gate-C 32 px.
            if (px < ACTOR_TARGET_PX) return false;
            // Perspective leaves the projected height of a shorter model a little under proportional: 3% spread.
            if (Math.abs(px / ((ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR * c.height) / c.scaleH) - 1) > 0.03) return false;
          }
          return true;
        },
      ),
      propConfig("Feature: characters-feel-world, Property 21: scaled actors stay inside the corridor"),
    );
    console.info(`Property 21 worst footprint margin ${worstMargin.toFixed(3)} m (${worstWho}); height checks ${checked}, skipped by MAX_ACTOR_SCALE clamp ${clamped}`);
    expect(checked).toBeGreaterThan(0);
    expect(worstMargin).toBeGreaterThanOrEqual(0);
  });
});
