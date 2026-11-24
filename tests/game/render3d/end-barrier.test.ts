// maze-dual-carriageway-and-wraps task 3.11.1 (criterion 2.16): an End_Cap barrier on the live path (buildScene).
// Gaslamp has no End_Cap, so a synthetic cross maze with caps stands in. **Validates: Requirements 2.16**
import { describe, expect, it } from "vitest";
import {
  BARRIER_INSET_M, BARRIER_POSTS, BARRIER_POST_H, BARRIER_SPAN_M, BARRIER_THICK_M, BOX_TRIANGLES,
} from "../../../game/render3d/city/end-barrier";
import { DetailClass } from "../../../game/render3d/city/strip";
import { buildScene, disposeScene } from "../../../game/render3d/scene";
import { countScene } from "../../../game/render3d/scene-stats";
import type { Maze } from "../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";
import { crossWithBothAxes } from "../../support/portal-mazes";
import { fromGraph } from "../../support/portal-walk-support";

const CROSS = crossWithBothAxes();
const CAPS = [
  { junctionId: 22, side: "south" as const },
  { junctionId: 23, side: "north" as const },
  { junctionId: 24, side: "north" as const },
];
const withCaps: Maze = {
  ...fromGraph(CROSS.graph, [{ from: 20, to: 21, fromSide: "west", toSide: "east" }]),
  endCaps: CAPS,
};
const withoutCaps: Maze = { ...withCaps, endCaps: [] };

function barrierVertices(h: ReturnType<typeof buildScene>): { x: number; y: number; z: number }[] {
  const d = h.data.streets.detail;
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < d.classes.length; i++) {
    if (d.classes[i] === DetailClass.BARRIER) {
      out.push({ x: d.positions[i * 3]!, y: d.positions[i * 3 + 1]!, z: d.positions[i * 3 + 2]! });
    }
  }
  return out;
}

describe("End_Cap barrier (task 3.11.1)", () => {
  it("draws one fence per cap, across the street end, perpendicular to the last segment, with no new draw call", () => {
    const a = buildScene(withCaps);
    const b = buildScene(withoutCaps);
    try {
      expect(barrierVertices(b)).toHaveLength(0);
      const verts = barrierVertices(a);
      const perCap = (1 + BARRIER_POSTS) * 20; // one rail and the posts, 5 quads of 4 vertices each
      expect(verts).toHaveLength(CAPS.length * perCap);
      const byId = new Map(withCaps.junctions.map((j) => [j.id, j]));
      for (const cap of CAPS) {
        const e = byId.get(cap.junctionId)!;
        const c = withCaps.corridors.find((k) => k.from === cap.junctionId || k.to === cap.junctionId)!;
        const o = byId.get(c.from === cap.junctionId ? c.to : c.from)!;
        // Scene_Space: x east, z = -y. Street direction runs from the next vertex to the end.
        const len = Math.hypot(e.x - o.x, e.y - o.y);
        const tx = (e.x - o.x) / len;
        const tz = -(e.y - o.y) / len;
        const mine = verts.filter((v) => Math.hypot(v.x - e.x, v.z + e.y) < 20);
        expect(mine).toHaveLength(perCap);
        let dMin = Infinity, dMax = -Infinity, lMin = Infinity, lMax = -Infinity, yMax = 0;
        for (const v of mine) {
          const dx = v.x - e.x;
          const dz = v.z + e.y;
          const along = dx * tx + dz * tz; // along the street, outward positive
          const lateral = -dx * tz + dz * tx; // perpendicular to the street
          dMin = Math.min(dMin, along); dMax = Math.max(dMax, along);
          lMin = Math.min(lMin, lateral); lMax = Math.max(lMax, lateral);
          yMax = Math.max(yMax, v.y);
        }
        // Long axis perpendicular to the street: full street width across, under a metre along it, just inside the end.
        expect(lMin).toBeCloseTo(-BARRIER_SPAN_M / 2, 3);
        expect(lMax).toBeCloseTo(BARRIER_SPAN_M / 2, 3);
        expect(dMin).toBeCloseTo(-BARRIER_INSET_M - BARRIER_THICK_M / 2, 3);
        expect(dMax).toBeCloseTo(-BARRIER_INSET_M + BARRIER_THICK_M / 2, 3);
        expect(yMax).toBeCloseTo(BARRIER_POST_H, 6);
      }
      const ca = countScene(a.scene);
      const cb = countScene(b.scene);
      console.log(`BARRIER calls ${cb.drawCalls} -> ${ca.drawCalls}, triangles ${cb.triangles} -> ${ca.triangles}`);
      expect(ca.drawCalls).toBe(cb.drawCalls);
      expect(ca.triangles - cb.triangles).toBe(CAPS.length * (1 + BARRIER_POSTS) * BOX_TRIANGLES);
    } finally {
      disposeScene(a);
      disposeScene(b);
    }
  });

  it(gaslampName("Gaslamp has no End_Cap, so the barrier code adds nothing to its scene"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const maze = gaslampMaze;
    expect(maze.endCaps ?? []).toHaveLength(0);
    const city = gaslampCity(maze);
    const h = buildScene(maze, city);
    const bare = buildScene({ ...maze, endCaps: [] }, city);
    try {
      expect(barrierVertices(h)).toHaveLength(0);
      const a = countScene(h.scene);
      const b = countScene(bare.scene);
      expect(a).toEqual(b);
    } finally {
      disposeScene(h);
      disposeScene(bare);
    }
  });
});
