// Task 15.3 (F3): no environment mesh vertex lies outside the Slab_Outline grown by the bevel width and the
// Slab_Side width. Parks, plazas and trees are clipped to the slab top; the slab itself is excluded by name.
import { describe, expect, it } from "vitest";
import { validateCity } from "../../../../game/render3d/city/loader";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { DECK_INSET_M } from "../../../../game/render3d/city/slab-mesh";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import type { SceneData } from "../../../../game/render3d/scene-data";
import { loadGaslampMaze } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { syntheticCity } from "../../../support/synthetic-city";

/** The bevel runs DECK_INSET_M inward of the outline; the side wall is vertical (width 0). */
const BEVEL_M = DECK_INSET_M;
const SIDE_M = 0;
const GROW_M = BEVEL_M + SIDE_M;
/** Meshes that are the slab itself. */
const SLAB_MESHES = ["slab"];

function distToRing(p: Point, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return best;
}

const xz = (a: ArrayLike<number>): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i + 2 < a.length; i += 3) out.push([a[i] as number, a[i + 2] as number]);
  return out;
};

/** Every mesh of the scene as scene-space [x, z] vertices, by name. The mist is atmosphere, not geometry. */
function meshes(d: SceneData): Record<string, Point[]> {
  const m: Record<string, Point[]> = {
    slab: xz(d.slab.deck.positions),
    asphalt: xz(d.streets.asphalt.positions),
    sidewalk: xz(d.streets.sidewalk.positions),
    detail: xz(d.streets.detail.positions),
    trees: d.trees.map((t): Point => [t.x, -t.y]),
    lamps: d.lamps.map((l): Point => [l.x, l.z]),
  };
  const c = d.city;
  if (c) {
    m.walls = xz(c.walls.positions);
    m.wallsLow = xz(c.wallsLow.positions);
    m.roofs = xz(c.roofs.positions);
    m.roofDetail = xz(c.roofDetail.positions);
    m.roofsLow = xz(c.roofsLow.positions);
    m.green = c.green.flat();
    m.plaza = c.plaza.flat();
  }
  return m;
}

function offenders(d: SceneData): Record<string, number> {
  const ring = d.slab.outline as Ring;
  const all = meshes(d);
  expect(SLAB_MESHES).toEqual(["slab"]);
  expect(Object.keys(all)).toContain("slab");
  const out: Record<string, number> = {};
  for (const [name, pts] of Object.entries(all)) {
    if (SLAB_MESHES.includes(name)) continue;
    let n = 0;
    for (const p of pts) if (!pointInRing(p, ring) && distToRing(p, ring) > GROW_M) n++;
    if (n > 0) out[name] = n;
  }
  return out;
}

describe("environment meshes stay on the slab (F3)", () => {
  const maze = loadGaslampMaze();
  it.skipIf(!gaslampBuildingsAvailable || !maze)(gaslampBuildingsName("real Gaslamp scene"), () => {
    const city = validateCity(gaslampBuildings!, maze!);
    expect(city).not.toBeNull();
    expect(offenders(buildSceneData(maze!, city))).toEqual({});
  });

  it.skipIf(!maze)("synthetic city on the Gaslamp maze", () => {
    expect(offenders(buildSceneData(maze!, syntheticCity(maze!)))).toEqual({});
  });

  it.skipIf(!maze)("synthetic park and plaza outside the slab are clipped away", () => {
    const base = syntheticCity(maze!);
    const far: Ring = [[-5000, -5000], [-4900, -5000], [-4900, -4900], [-5000, -4900]];
    const city = { ...base, green: [...base.green, far], plaza: [...base.plaza, far] };
    const d = buildSceneData(maze!, city);
    expect(offenders(d)).toEqual({});
  });
});
