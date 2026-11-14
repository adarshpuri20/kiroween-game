// Feature: render-3d-readability, Property 3 (colours): asphalt, wall, roof and edge-glow contrast.
// **Validates: Requirements 2.3, 2.4, 3.9, 9.9**
import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "../../../game/render/palette";
import { ASPHALT_3D, EDGE_GLOW_3D, ROOF_3D, WALL_3D } from "../../../game/render3d/materials";

describe("render3d readability colours", () => {
  it("asphalt reads at least 4.5:1 against walls and roofs", () => {
    expect(contrastRatio(ASPHALT_3D, WALL_3D)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ASPHALT_3D, ROOF_3D)).toBeGreaterThanOrEqual(4.5);
  });

  it("roofs are darker than walls", () => {
    expect(relativeLuminance(ROOF_3D)).toBeLessThan(relativeLuminance(WALL_3D));
  });

  it("edge glow is at least 1.5x as luminous as the old #8e5fd1", () => {
    expect(relativeLuminance(EDGE_GLOW_3D)).toBeGreaterThanOrEqual(1.5 * relativeLuminance("#8e5fd1"));
  });
});
