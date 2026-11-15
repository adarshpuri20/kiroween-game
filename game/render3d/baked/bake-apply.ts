// Baked_Lighting at scene build (Requirement 21). Writes the linear `color` attribute of the
// ground, sidewalk, asphalt, wall, roof and lamp post geometries. Adds no mesh and no draw call.
// Runs once; nothing here is called per frame. Deterministic: a fixed 8 m grid, fixed order, no
// Math.random. Never throws: a geometry without positions is left as it is; with no lamps only AO
// is baked, with no buildings only pool light.
//
// Bake time on the Gaslamp Stage (target 150 ms or less): measured by
// tests/game/render3d/baked/bake-apply.test.ts, result recorded in the report of task 2.5.
import { BufferAttribute, BufferGeometry } from "three";
import {
  ASPHALT_3D,
  LAMP_POST_3D,
  NIGHT_GROUND_COLOUR,
  ROOF_3D,
  SIDEWALK_3D,
  WALL_3D,
} from "../materials";
import { hexToLinear } from "../pipeline/shading-model";
import type { SceneData } from "../scene-data";
import { aoFactorGround, aoFactorWall, bakeVertexColour, BAKE } from "./bake-lighting";
import { subdivideForBake, type BakeZones, type Pt2, type Rect } from "./env-geometry";
// Rect stays for the cell index below.
import type { Vec3 } from "../visibility";
import { distanceToSegment, pointInRing, type Ring } from "../city/ring";

const GRID_M = 8;

export const ENV_ALBEDO = {
  ground: NIGHT_GROUND_COLOUR,
  sidewalk: SIDEWALK_3D,
  asphalt: ASPHALT_3D,
  wall: WALL_3D,
  roof: ROOF_3D,
  lampPost: LAMP_POST_3D,
} as const;

export type BakeField = {
  zones: BakeZones;
  /** Metres to the nearest building footprint; Infinity beyond AO_RADIUS_M. */
  distToFootprint(x: number, z: number): number;
  /** Metres to the nearest lamp; Infinity beyond POOL_RADIUS_M. */
  distToLamp(x: number, z: number): number;
};

function ringBox(ring: Ring): Rect {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [x, z] of ring) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return { x0, z0, x1, z1 };
}

type Cells = { at(x: number, z: number): readonly number[] };

// Items are listed in every cell their box (grown by `reach`) touches, so one cell lookup is enough.
function cellIndex(boxes: readonly Rect[], reach: number): Cells {
  const map = new Map<number, number[]>();
  const K = 1 << 20;
  const key = (c: number, r: number): number => (r + K / 2) * K + (c + K / 2);
  boxes.forEach((b, i) => {
    const c1 = Math.floor((b.x1 + reach) / GRID_M);
    const r1 = Math.floor((b.z1 + reach) / GRID_M);
    for (let r = Math.floor((b.z0 - reach) / GRID_M); r <= r1; r++) {
      for (let c = Math.floor((b.x0 - reach) / GRID_M); c <= c1; c++) {
        const k = key(c, r);
        const list = map.get(k);
        if (list) list.push(i);
        else map.set(k, [i]);
      }
    }
  });
  return { at: (x, z) => map.get(key(Math.floor(x / GRID_M), Math.floor(z / GRID_M))) ?? [] };
}

/**
 * Metres to the nearest footprint polygon: 0 inside (or on the boundary), else the distance to the
 * nearest edge. Infinity beyond AO_RADIUS_M of every ring. Uses the 8 m bucket grid.
 */
export function createFootprintDistance(rings: readonly Ring[]): (x: number, z: number) => number {
  const cells = cellIndex(rings.map(ringBox), BAKE.AO_RADIUS_M);
  return (x, z) => {
    const p: [number, number] = [x, z];
    let best = Infinity;
    for (const i of cells.at(x, z)) {
      const ring = rings[i] as Ring;
      if (pointInRing(p, ring)) return 0;
      for (let k = 0; k < ring.length; k++) {
        best = Math.min(best, distanceToSegment(p, ring[k] as [number, number], ring[(k + 1) % ring.length] as [number, number]));
      }
    }
    return best;
  };
}

export function createBakeField(data: Pick<SceneData, "lamps"> & { city?: { footprintRings: readonly Ring[] } | null }): BakeField {
  const lamps: Pt2[] = data.lamps.map((l) => ({ x: l.x, z: l.z }));
  const lampCells = cellIndex(lamps.map((l) => ({ x0: l.x, x1: l.x, z0: l.z, z1: l.z })), BAKE.POOL_RADIUS_M);
  const distToFootprint = createFootprintDistance(data.city?.footprintRings ?? []);
  return {
    zones: { lamps },
    distToFootprint,
    distToLamp(x, z) {
      let best = Infinity;
      for (const i of lampCells.at(x, z)) {
        const l = lamps[i] as Pt2;
        best = Math.min(best, Math.hypot(l.x - x, l.z - z));
      }
      return best;
    },
  };
}

type Kind = "ground" | "wall" | "roof" | "post";

/** Writes the linear `color` attribute (itemSize 3). Positions must be in world metres (y up). */
function writeColours(g: BufferGeometry, kind: Kind, hex: string, field: BakeField): void {
  const pos = g.getAttribute("position");
  if (!pos) return;
  // City walls and roofs arrive with palette colours and a height gradient (city/facade.ts): keep them.
  if ((kind === "wall" || kind === "roof") && g.getAttribute("color")) return;
  const albedo: Vec3 = hexToLinear(hex);
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let ao = 1;
    let lamp = Infinity;
    if (kind === "ground") {
      ao = aoFactorGround(field.distToFootprint(x, z));
      lamp = field.distToLamp(x, z);
    } else if (kind === "wall" || kind === "post") {
      ao = aoFactorWall(y);
    }
    const c = bakeVertexColour(albedo, ao, lamp);
    out[i * 3] = c[0];
    out[i * 3 + 1] = c[1];
    out[i * 3 + 2] = c[2];
  }
  g.setAttribute("color", new BufferAttribute(out, 3));
}

function triangles(g: BufferGeometry): number {
  const idx = g.getIndex();
  const pos = g.getAttribute("position");
  return Math.floor((idx ? idx.count : pos ? pos.count : 0) / 3);
}

/**
 * Splits long edges inside the lamp zones, then recomputes normals. Returns a new geometry.
 * Footprint zones are not refined: the street ribbons already carry a vertex on each side of the
 * sidewalk, so AO ramps across it, and the ground is hidden under streets and buildings.
 */
function refine(g: BufferGeometry, field: BakeField): BufferGeometry {
  const pos = g.getAttribute("position");
  const idx = g.getIndex();
  if (!pos || !idx || field.zones.lamps.length === 0) return g;
  const r = subdivideForBake(pos.array, idx.array, BAKE.CELL_M, { lamps: field.zones.lamps });
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(r.positions, 3));
  out.setIndex(new BufferAttribute(r.indices, 1));
  out.computeVertexNormals();
  g.dispose();
  return out;
}

export type BakeInput = {
  /** Ground in WORLD coordinates (the caller maps it back to its mesh transform). */
  ground: BufferGeometry;
  sidewalk: BufferGeometry;
  asphalt: BufferGeometry;
  walls?: BufferGeometry;
  roofs?: BufferGeometry;
};
export type BakeResult = {
  ground: BufferGeometry;
  sidewalk: BufferGeometry;
  asphalt: BufferGeometry;
  /** Triangles added by subdivision over the three refined meshes. */
  extraTriangles: number;
};

/** Bakes AO and lamp light into the environment geometries. Walls and roofs are written in place. */
export function bakeEnvironment(data: SceneData, input: BakeInput, albedo = ENV_ALBEDO): BakeResult {
  const field = createBakeField(data);
  const before = triangles(input.ground) + triangles(input.sidewalk) + triangles(input.asphalt);
  const ground = input.ground;
  const sidewalk = refine(input.sidewalk, field);
  const asphalt = refine(input.asphalt, field);
  writeColours(ground, "ground", albedo.ground, field);
  writeColours(sidewalk, "ground", albedo.sidewalk, field);
  writeColours(asphalt, "ground", albedo.asphalt, field);
  if (input.walls) writeColours(input.walls, "wall", albedo.wall, field);
  if (input.roofs) writeColours(input.roofs, "roof", albedo.roof, field);
  const extraTriangles = triangles(ground) + triangles(sidewalk) + triangles(asphalt) - before;
  return { ground, sidewalk, asphalt, extraTriangles };
}

/** Lamp post AO: the base is darker. The geometry is shared by every post, so there is no pool term. */
export function bakeLampPost(geometry: BufferGeometry, hex: string = ENV_ALBEDO.lampPost): void {
  const field = createBakeField({ lamps: [] });
  writeColours(geometry, "post", hex, field);
}
