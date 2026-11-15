// Feature: visual-gothic-tracking, Property 18: Spotlight pool is visible
// For any Test_Viewport and Actor position, the screen area of the pool outside the disc is at least
// minDetailPixels (200 px at 1920x1080, scaled by canvas area, as in frame-check/metrics.ts).
// **Validates: Requirements 8.6, 8.8, 8.10, 8.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { mazeExtent } from "../../../game/render/extent";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { F4_MIN_DETAIL_PIXELS_1080, F4_REFERENCE_AREA } from "../../../game/render3d/frame-check/thresholds";
import { FOOTPRINT_M, HEIGHTS_M } from "../../../game/render3d/footprint-table";
import { WOODY_FOOTPRINT_M, WOODY_HEIGHT_M } from "../../../game/render3d/characters/woody";
import { actorScaleFactor, DISC_MAX_M, discDiameter, SLAB_MARGIN_M } from "../../../game/render3d/readability";
import { spotlightFor } from "../../../game/render3d/spotlight-model";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { TEST_VIEWPORTS } from "../../support/test-viewports";

const FORMS = ["active", "frightened", "den"] as const;

/** Screen area in px^2 of one square metre of ground at (x, z): the Jacobian of the ground-to-canvas map. */
function pxPerSquareMetre(pose: Parameters<typeof projectToCanvas>[0], c: { width: number; height: number }, x: number, z: number): number {
  const o = projectToCanvas(pose, c, { x, y: 0, z });
  const a = projectToCanvas(pose, c, { x: x + 1, y: 0, z });
  const b = projectToCanvas(pose, c, { x, y: 0, z: z + 1 });
  if (!o || !a || !b) return 0;
  return Math.abs((a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x));
}

describe("Feature: visual-gothic-tracking, Property 18", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("Property 18: the pool outside the disc reaches minDetailPixels at every Test_Viewport"), () => {
    const e = mazeExtent(gaslampMaze!);
    const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
    const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
    // Every street position is inside the slab by at least the Slab_Margin.
    const slabDistance = (): number => SLAB_MARGIN_M;
    let worst = Infinity;
    for (const canvas of TEST_VIEWPORTS) {
      const pose = fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG);
      const minDetail = Math.max(1, Math.round((F4_MIN_DETAIL_PIXELS_1080 * canvas.width * canvas.height) / F4_REFERENCE_AREA));
      fc.assert(
        fc.property(
          fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }),
          fc.integer({ min: 0, max: 4 }), fc.constantFrom(...FORMS),
          (u, v, who, form) => {
            const x = e.minX + u * (e.maxX - e.minX);
            const z = -(e.minY + v * (e.maxY - e.minY));
            const height = who === 0 ? WOODY_HEIGHT_M : HEIGHTS_M[who - 1]!;
            const foot = who === 0 ? WOODY_FOOTPRINT_M : FOOTPRINT_M[who - 1]![form];
            const k = actorScaleFactor(pose, canvas, x, z, height, foot);
            const d = Math.min(discDiameter(foot, k), DISC_MAX_M);
            const s = spotlightFor(
              { actor: "drac", form: "active", den: form === "den", x, z, discDiameter: d, tick: 0, reduceMotion: true }, slabDistance,
            );
            const ringM2 = (Math.PI / 4) * Math.max(0, s.diameter * s.diameter - d * d);
            const px = ringM2 * pxPerSquareMetre(pose, canvas, x, z);
            worst = Math.min(worst, px);
            expect(
              px,
              `actor ${who} ${form} at (${x.toFixed(1)}, ${z.toFixed(1)}): disc ${d.toFixed(2)} m, pool ${s.diameter.toFixed(2)} m, k ${k.toFixed(3)}, ${pxPerSquareMetre(pose, canvas, x, z).toFixed(3)} px/m2, need ${minDetail}`,
            ).toBeGreaterThanOrEqual(minDetail);
            return true;
          },
        ),
        propConfig(`Property 18 at ${canvas.width}x${canvas.height}`),
      );
    }
    expect(worst).toBeGreaterThan(0);
  });
});
