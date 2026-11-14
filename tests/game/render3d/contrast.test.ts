// Feature: render-3d-readability, Property 3 (colours): asphalt, wall, roof and edge-glow contrast.
// Updated in visual-pipeline-characters task 2.4: environment colours are albedo values that must
// render inside the Environment_Value_Band, so the old 4.5:1 asphalt-to-wall contrast no longer applies.
// **Validates: Requirements 2.3, 2.4, 3.9, 9.9**
import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "../../../game/render/palette";
import { ASPHALT_3D, EDGE_GLOW_3D, ROOF_3D, WALL_3D } from "../../../game/render3d/materials";

describe("render3d readability colours", () => {
  it("walls are lighter than the asphalt (hex #c0b0dc against #9a88b8)", () => {
    expect(WALL_3D).toBe("#c0b0dc");
    expect(ASPHALT_3D).toBe("#9a88b8");
    expect(contrastRatio(ASPHALT_3D, WALL_3D)).toBeGreaterThanOrEqual(1.3);
    expect(relativeLuminance(WALL_3D)).toBeGreaterThan(relativeLuminance(ASPHALT_3D));
  });

  it("roofs are darker than walls", () => {
    expect(ROOF_3D).toBe("#988cb4");
    expect(relativeLuminance(ROOF_3D)).toBeLessThan(relativeLuminance(WALL_3D));
  });

  it("edge glow is at least 1.5x as luminous as the old #8e5fd1", () => {
    expect(relativeLuminance(EDGE_GLOW_3D)).toBeGreaterThanOrEqual(1.5 * relativeLuminance("#8e5fd1"));
  });
});
