// Feature: render-3d-readability, Property 3 (colours): asphalt, wall and roof contrast.
// Updated in visual-city-shape task 13.1: the environment colours come from the Gaslamp_Palette and are
// checked against Environment_Value_Band_B (walls at least 2 x asphalt, roofs lighter than walls).
// **Validates: Requirements 2.3, 2.4, 3.9, 9.9, 10.1, 10.2, 10.3**
import { describe, expect, it } from "vitest";
import { BAND_B, inRange } from "../../../game/render3d/city/environment-band";
import { ASPHALT, STUCCO } from "../../../game/render3d/city/palette";
import { ASPHALT_3D, ROOF_3D, WALL_3D } from "../../../game/render3d/materials";
import { hexToLinear, lambertRadiance, renderedLuminance, wallOutput } from "../../../game/render3d/pipeline/shading-model";
import { relativeLuminance } from "../../../game/render3d/visibility";

const asphalt = renderedLuminance(lambertRadiance(hexToLinear(ASPHALT_3D)));
const wall = relativeLuminance(wallOutput(hexToLinear(WALL_3D)));
const roof = renderedLuminance(lambertRadiance(hexToLinear(ROOF_3D)));

describe("render3d readability colours", () => {
  it("the 3D colours are the palette colours", () => {
    expect(ASPHALT_3D).toBe(ASPHALT);
    expect(WALL_3D).toBe(STUCCO);
  });

  it("asphalt, walls and roofs render inside Band B", () => {
    expect(inRange(asphalt, BAND_B.asphalt)).toBe(true);
    expect(inRange(wall, BAND_B.wall)).toBe(true);
    expect(inRange(roof, BAND_B.roof)).toBe(true);
  });

  it("walls render at least 2 x the asphalt", () => {
    expect(wall / asphalt).toBeGreaterThanOrEqual(2);
  });

  it("roofs are lighter than walls as rendered (they face the sky)", () => {
    expect(roof).toBeGreaterThan(wall);
  });
});
