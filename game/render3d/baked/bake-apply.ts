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
import type { Vec3 } from "../visibility";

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

/** Footprint rectangles from the merged roof buffer (4 vertices per rectangle). */
export function footprintRects(roofs: SceneData["buildings"]["roofs"]): Rect[] {
  const out: Rect[] = [];
  const p = roofs.positions;
  for (let k = 0; k + 11 < p.length; k += 12) {
    const xa = p[k] as number;
    const xb = p[k + 3] as number;
    const za = p[k + 2] as number;
    const zb = p[k + 8] as number;
    out.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb) });
  }
  return out;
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

export function createBakeField(data: SceneData): BakeField {
  const lamps: Pt2[] = data.lamps.map((l) => ({ x: l.x, z: l.z }));
  const rects = footprintRects(data.buildings.roofs);
  const lampCells = cellIndex(lamps.map((l) => ({ x0: l.x, x1: l.x, z0: l.z, z1: l.z })), BAKE.POOL_RADIUS_M);
  const rectCells = cellIndex(rects, BAKE.AO_RADIUS_M);
  return {
    zones: { lamps, rects },
    distToFootprint(x, z) {
      let best = Infinity;
      for (const i of rectCells.at(x, z)) {
        const r = rects[i] as Rect;
        best = Math.min(best, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)));
      }
      return best;
    },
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
  const r = subdivideForBake(pos.array, idx.array, BAKE.CELL_M, { lamps: field.zones.lamps, rects: [] });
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
  walls: BufferGeometry;
  roofs: BufferGeometry;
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
  writeColours(input.walls, "wall", albedo.wall, field);
  writeColours(input.roofs, "roof", albedo.roof, field);
  const extraTriangles = triangles(ground) + triangles(sidewalk) + triangles(asphalt) - before;
  return { ground, sidewalk, asphalt, extraTriangles };
}

/** Lamp post AO: the base is darker. The geometry is shared by every post, so there is no pool term. */
export function bakeLampPost(geometry: BufferGeometry, hex: string = ENV_ALBEDO.lampPost): void {
  const field = createBakeField({ lamps: [], buildings: { roofs: { positions: new Float32Array(0) } } } as unknown as SceneData);
  writeColours(geometry, "post", hex, field);
}
