// Task 15.4 (F4): kerbs, lane dashes and crosswalk stripes must be visible at play zoom.
//
// THIS IS A CPU MODEL. It projects the street geometry with the fitted camera and compares the rendered
// luminance of the palette colours (shading-model.ts). It does not look at rendered pixels. The true
// rendered-frame measurement is done by the frame checks in task 16 and by Claude in the browser, and that
// measurement is the gate for F4.
// **Validates: Requirements 9.8, 11.1, 14.1, 18.2**
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { validateCity } from "../../../../game/render3d/city/loader";
import { ASPHALT, KERB_STONE, MARKING } from "../../../../game/render3d/city/palette";
import { KERB_INNER_M, KERB_OUTER_M } from "../../../../game/render3d/city/street-corners";
import { CROSSWALK_STRIPE_WIDTH_M, DASH_LENGTH_M } from "../../../../game/render3d/city/street-paint";
import { MAIN } from "../../../../game/render3d/pipeline/layers";
import { hexToLinear, lambertRadiance, renderedLuminance } from "../../../../game/render3d/pipeline/shading-model";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { loadGaslampMaze } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable } from "../../../support/gaslamp-buildings";
import { syntheticCity } from "../../../support/synthetic-city";

/**
 * Minimum sizes in CSS pixels, measured at the worst (farthest, most foreshortened) street vertex.
 * At play zoom the scale is only about 0.9 to 1.3 px per metre (the whole slab fits the frame), so the
 * minimums are small and the worst vertex is the far, foreshortened one. Justification: a feature under
 * 1 px is not drawn, and one at about 1.2 px survives anti-aliasing as a continuous line. A kerb is a
 * continuous edge line, so 1.2 px reads (a kerb has a lit top and a darker face, which adds to it). A dash is a short isolated shape, so it needs 5 px along its
 * length. A crosswalk stripe repeats six times across the road, so 1.3 px stripes read as a barcode.
 * Most of the street is nearer than the worst vertex, so typical sizes are larger.
 */
const thresholds = {
  kerbWidthPx: 1.2,
  dashLengthPx: 5,
  crosswalkStripePx: 1.3,
  /** Requirement 9.8 frame-check floor for the kerb over the asphalt. */
  kerbOverAsphalt: 1.3,
  /** Paint over asphalt: markings and crosswalk stripes are painted brighter than the kerb on purpose. */
  markingOverAsphalt: 2.5,
};

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1536, height: 864 },
] as const;

const upLum = (hex: string): number => renderedLuminance(lambertRadiance(hexToLinear(hex)));

describe("street detail colours (CPU model of the rendered value)", () => {
  it("the kerb is at least 1.3 x the asphalt", () => {
    expect(upLum(KERB_STONE) / upLum(ASPHALT)).toBeGreaterThanOrEqual(thresholds.kerbOverAsphalt);
  });

  it("markings and crosswalk stripes have at least the stated contrast to the asphalt", () => {
    expect(upLum(MARKING) / upLum(ASPHALT)).toBeGreaterThanOrEqual(thresholds.markingOverAsphalt);
  });
});

describe("street detail size at play zoom (CPU model)", () => {
  const maze = loadGaslampMaze();
  it.skipIf(!maze)("kerb width, dash length and crosswalk stripe width meet the minimums at both viewports", () => {
    const city = gaslampBuildingsAvailable ? validateCity(gaslampBuildings!, maze!) : syntheticCity(maze!);
    const data = buildSceneData(maze!, city);
    const pos = data.streets.detail.positions;
    for (const v of VIEWPORTS) {
      const pose = fitCameraToPoints(data.framePoints, v, slabFitMargins(v), TILT_DEG);
      // Smallest pixels per metre over every detail vertex, along the world x axis and the world z axis.
      let minPxPerM = Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const p = { x: pos[i] as number, y: pos[i + 1] as number, z: pos[i + 2] as number };
        const a = projectToCanvas(pose, v, p);
        if (!a) continue;
        for (const d of [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }]) {
          const b = projectToCanvas(pose, v, { x: p.x + d.x, y: p.y, z: p.z + d.z });
          if (b) minPxPerM = Math.min(minPxPerM, Math.hypot(b.x - a.x, b.y - a.y));
        }
      }
      const at = `${v.width}x${v.height}: ${minPxPerM.toFixed(2)} px per m`;
      expect((KERB_OUTER_M - KERB_INNER_M) * minPxPerM, `kerb width at ${at}`).toBeGreaterThanOrEqual(thresholds.kerbWidthPx);
      expect(DASH_LENGTH_M * minPxPerM, `dash length at ${at}`).toBeGreaterThanOrEqual(thresholds.dashLengthPx);
      expect(CROSSWALK_STRIPE_WIDTH_M * minPxPerM, `stripe width at ${at}`).toBeGreaterThanOrEqual(thresholds.crosswalkStripePx);
    }
  });
});

describe("street detail stays out of the Bloom_Set", () => {
  it("the streetDetail mesh is on the MAIN layer only", async () => {
    const { buildScene } = await import("../../../../game/render3d/scene");
    const maze = loadGaslampMaze();
    if (!maze) return;
    const handle = buildScene(maze, null);
    let found = false;
    handle.scene.traverse((o) => {
      if (o.name === "streetDetail") {
        found = true;
        expect(o.layers.mask).toBe(MAIN);
      }
    });
    expect(found).toBe(true);
  });
});
