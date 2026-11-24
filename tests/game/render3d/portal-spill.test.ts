// maze-dual-carriageway-and-wraps task 6.1 (criterion 2.17): the portal marker's spill into a monster's FC5 ring.
// CPU model at the play camera (scale taken from the High junction dumps: 10 m is 13.3 px across and 10.0 px down):
// a tall monster standing on a junction covers its silhouette (about 24 px wide, 68 px tall, drawn up the screen) plus
// the 12 px FC5 ring, so the ring reaches up to 80 m north of the junction in the plane. Spill = sum of
// (area x relative luminance added by the marker) over the marker footprint that lies inside that box.
// **Validates: Requirements 2.17**
import { describe, expect, it } from "vitest";
import { PORTAL_PAD } from "../../../game/render3d/city/palette";
import { PORTAL_ARM_M, PORTAL_CHEVRONS } from "../../../game/render3d/city/street-detail";
import { PORTAL_GLOW_ALPHA, PORTAL_GLOW_COLOUR, PORTAL_GLOW_RADIUS_M } from "../../../game/render3d/portal-markers";
import { buildSceneData } from "../../../game/render3d/scene-data";
import { toScene } from "../../../game/render3d/world";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";

const PX_PER_M_X = 1.33;
const PX_PER_M_Y = 1.0;
const ASPHALT_LUM = 0.028;
const BOX_HALF_WIDTH_M = (12 + 12) / PX_PER_M_X; // actor half width + ring
const BOX_NORTH_M = (68 + 12) / PX_PER_M_Y; // actor height drawn up the screen + ring
const BOX_SOUTH_M = 12 / PX_PER_M_Y;
/** Share of the pad's 7 m disc covered by paint: 6 quads of 7 m x 1 m. */
const PAD_QUAD_AREA_M2 = PORTAL_CHEVRONS * 2 * PORTAL_ARM_M * 1;
const PAD_COVER = PAD_QUAD_AREA_M2 / (Math.PI * PORTAL_ARM_M ** 2);

/** WCAG relative luminance of "#rrggbb". */
function relLum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number);
}

/** Spill (m2 x luminance) of one marker at (ex, ez) into the box above junction (jx, jz). */
function spill(ex: number, ez: number, jx: number, jz: number, glowR: number, padHex: string): number {
  const glowAdd = PORTAL_GLOW_ALPHA * (relLum(PORTAL_GLOW_COLOUR) - ASPHALT_LUM);
  const padAdd = PAD_COVER * (relLum(padHex) - ASPHALT_LUM);
  const reach = Math.max(glowR, PORTAL_ARM_M);
  const step = 0.5;
  let sum = 0;
  for (let dx = -reach; dx <= reach; dx += step) {
    for (let dz = -reach; dz <= reach; dz += step) {
      const r = Math.hypot(dx, dz);
      const x = ex + dx - jx;
      const z = ez + dz - jz;
      if (Math.abs(x) > BOX_HALF_WIDTH_M || z > BOX_SOUTH_M || z < -BOX_NORTH_M) continue;
      const add = (r <= glowR ? glowAdd : 0) + (r <= PORTAL_ARM_M ? padAdd : 0);
      sum += add * step * step;
    }
  }
  return sum;
}

describe("portal marker spill near junctions (task 6.1)", () => {
  it(gaslampName("Gaslamp: spill per end falls by at least half and stays under the bound"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const maze = gaslampMaze;
    const data = buildSceneData(maze, gaslampCity(maze));
    const ends = (maze.portals ?? []).flatMap((p) => [p.from, p.to]);
    expect(data.portalEnds).toHaveLength(ends.length);
    const junctions = maze.junctions.map((j) => ({ id: j.id, p: toScene(j.x, j.y, 0) }));
    let totalBefore = 0, totalAfter = 0, worstAfter = 0;
    data.portalEnds.forEach((e, i) => {
      for (const j of junctions) {
        if (j.id === ends[i]) continue;
        const before = spill(e.x, e.z, j.p.x, j.p.z, 10, "#c9b6ff");
        const after = spill(e.x, e.z, j.p.x, j.p.z, PORTAL_GLOW_RADIUS_M, PORTAL_PAD);
        expect(after).toBeLessThanOrEqual(before + 1e-9);
        totalBefore += before;
        totalAfter += after;
        worstAfter = Math.max(worstAfter, after);
      }
    });
    console.log(`PORTAL spill total ${totalBefore.toFixed(2)} -> ${totalAfter.toFixed(2)}, worst single ${worstAfter.toFixed(3)}`);
    expect(totalBefore).toBeGreaterThan(0);
    expect(totalAfter).toBeLessThanOrEqual(0.4 * totalBefore);
    // Bound: a marker fully inside the box adds 52.5 m2 x lum at the old values (r 10 m, pad 0.53) and 14.9 now.
    expect(worstAfter).toBeLessThanOrEqual(16);
  });

  it("marker stays visible: at least N = 100 glow px, 50 pad px and pad luminance L = 0.18 (2.9:1 on asphalt)", () => {
    const N_GLOW = 100, N_PAD = 50, L = 0.18;
    expect(Math.PI * PORTAL_GLOW_RADIUS_M ** 2 * PX_PER_M_X * PX_PER_M_Y).toBeGreaterThanOrEqual(N_GLOW);
    expect(PAD_QUAD_AREA_M2 * PX_PER_M_X * PX_PER_M_Y).toBeGreaterThanOrEqual(N_PAD);
    expect(relLum(PORTAL_PAD)).toBeGreaterThanOrEqual(L);
    expect(relLum(PORTAL_PAD)).toBeLessThanOrEqual(0.25);
    expect((relLum(PORTAL_PAD) + 0.05) / (ASPHALT_LUM + 0.05)).toBeGreaterThanOrEqual(2.9);
  });
});
