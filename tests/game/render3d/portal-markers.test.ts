// characters-feel-world task 8.15 (R4): portal markers on the live path (buildScene on the real Gaslamp maze).
// **Validates: Requirement 30**
import type { InstancedMesh } from "three";
import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DETAIL_ALBEDO } from "../../../game/render3d/baked/bake-detail";
import { PORTAL_PAD } from "../../../game/render3d/city/palette";
import { CROSSWALK_CLEARANCE_M } from "../../../game/render3d/city/street-paint";
import { PORTAL_CHEVRONS } from "../../../game/render3d/city/street-detail";
import { DetailClass } from "../../../game/render3d/city/strip";
import { POOL_PEAK_ALPHA } from "../../../game/render3d/ground-discs";
import { PORTAL_GLOW_ALPHA, PORTAL_GLOW_RADIUS_M } from "../../../game/render3d/portal-markers";
import { buildScene, disposeScene } from "../../../game/render3d/scene";
import { countScene } from "../../../game/render3d/scene-stats";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";
import { minQuadDistance } from "../../support/paint-clearance";

describe("portal markers (task 8.15)", () => {
  it(gaslampName("Gaslamp: pad quads, glow instances in order, same draw calls, triangle cost within 72 per link"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const maze = gaslampMaze;
    const city = gaslampCity(maze);
    expect(maze.portals).toHaveLength(3); // old: 1 (generator 1.1.0); markers stay one per portal end, two per link
    const links = maze.portals!.length;
    const h = buildScene(maze, city);
    const bare = buildScene({ ...maze, portals: [] }, city);
    try {
      const d = h.data.streets.detail;
      // Pad: PORTAL_CHEVRONS chevrons x 2 arms = 6 quads = 24 vertices per end; both ends of the one link.
      let padVertices = 0;
      for (const c of d.classes) if (c === DetailClass.PORTAL) padVertices++;
      // Old (1 link): both ends got a pad and portalPadsDropped was 0. New (3 links): the east end 5757928693 sits on a
      // 31 m stub with treats along it, so no bone-free spot exists within the 30 m slide and that one pad is dropped
      // (the designed fallback: "the end then keeps no pad"). Every end still has its glow disc (checked below).
      const dropped = h.data.streets.paint.portalPadsDropped;
      console.log(`PORTAL pads dropped ${dropped} of ${2 * links}`);
      expect(dropped).toBe(1);
      expect(padVertices).toBe((links * 2 - dropped) * PORTAL_CHEVRONS * 2 * 4);
      expect(DETAIL_ALBEDO[DetailClass.PORTAL]).toBe(PORTAL_PAD);
      // The pad is paint: it keeps the bone clearance.
      const padToBone = minQuadDistance(d, DetailClass.PORTAL, h.data.treats);
      console.log(`PORTAL nearest pad paint to a bone ${padToBone.toFixed(2)} m`);
      expect(padToBone).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M);
      expect(bare.data.streets.detail.classes.includes(DetailClass.PORTAL)).toBe(false);

      // Instance order: lamps, portal ends, actors, spotlights.
      const ends = h.data.portalEnds;
      expect(ends).toHaveLength(2 * links);
      // One marker per paired end, adjacent-side links included: six distinct ground points, one per link end.
      expect(new Set(ends.map((e) => `${e.x.toFixed(2)},${e.z.toFixed(2)}`)).size).toBe(2 * links);
      expect(new Set(maze.portals!.flatMap((l) => [l.fromSide, l.toSide])).size).toBeGreaterThan(1);
      const lamps = h.data.lamps.length;
      expect(h.discs.lamps).toBe(lamps);
      expect(h.discs.portals).toBe(ends.length);
      expect(h.discs.base).toBe(lamps + ends.length);
      const mesh = h.scene.getObjectByName("groundDiscs") as InstancedMesh;
      expect(mesh.count).toBe(lamps + ends.length + h.discs.capacity + h.discs.capacity);
      const m = new Matrix4();
      const p = new Vector3();
      const s = new Vector3();
      for (let i = 0; i < ends.length; i++) {
        const index = lamps + i;
        mesh.getMatrixAt(index, m);
        p.setFromMatrixPosition(m);
        s.setFromMatrixScale(m);
        expect(p.x).toBeCloseTo(ends[i]!.x, 3);
        expect(p.z).toBeCloseTo(ends[i]!.z, 3);
        expect(s.x).toBeCloseTo(PORTAL_GLOW_RADIUS_M, 4);
        expect(h.discs.pool.getX(index)).toBe(-2);
        expect(h.discs.pool.getY(index)).toBeCloseTo(PORTAL_GLOW_ALPHA, 6);
      }
      expect(PORTAL_GLOW_ALPHA).toBeLessThanOrEqual(0.35);
      expect(PORTAL_GLOW_ALPHA).toBeLessThan(POOL_PEAK_ALPHA);
      // Lamp pools and actor discs keep their own markers.
      expect(h.discs.pool.getX(0)).toBe(0);
      expect(h.discs.pool.getX(h.discs.base)).toBe(-1);

      // No draw call added; at most 72 triangles per link (24 pad + 48 glow discs).
      const a = countScene(h.scene);
      const b = countScene(bare.scene);
      console.log(`PORTAL calls ${b.drawCalls} -> ${a.drawCalls}, triangles ${b.triangles} -> ${a.triangles}`);
      expect(a.drawCalls).toBe(b.drawCalls);
      expect(a.triangles - b.triangles).toBeGreaterThan(0);
      expect(a.triangles - b.triangles).toBeLessThanOrEqual(72 * links);
    } finally {
      disposeScene(h);
      disposeScene(bare);
    }
  });
});
