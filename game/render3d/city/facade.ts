/**
 * Wall geometry at three facade levels (visual-city-shape task 8.2, Requirements 4.1, 4.4, 4.6 to 4.8, 5.1, 5.6).
 * Pure and deterministic: no Three.js, no randomness (colour jitter comes from hash32).
 * Input rings are Local_Plane metres; output is Scene_Space (x east, y up, z = -y).
 * One merged buffer holds every building's walls; vertex colour is the palette colour times a
 * top-to-bottom gradient (darker at the base, lighter at the roof). No photographic texture.
 */
import { hash32 } from "../prng";
import { hexToLinear } from "../pipeline/shading-model";
import { BUILDING_COLOURS } from "./palette";
import { cleanRing, planTop, prepareRing } from "./facade-ring";
import type { PreparedRing, TopPlan } from "./facade-ring";
import { signedArea } from "./ring";
import type { Point, Ring } from "./ring";
import type { SegmentInfo } from "./windows";

export type FacadeLevel = 0 | 1 | 2;
export type Rgb = readonly [number, number, number];
export type BuildingInput = {
  readonly id: number;
  readonly sub: number;
  readonly ring: Ring;
  readonly height: number;
};

/** Triangle limit per Wall_Segment (Requirement 4.4). */
export const MAX_SEGMENT_TRIANGLES = 12;
const COLOUR_SALT = 0x434f4c52;
const JITTER = 0.06;
const TRIM_M = 0.9;
const CORNICE_M = 0.4;
const EDGE_BAND_M = 0.2;

export type WallBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  /** u = metres along the wall from its start, v = height in metres. */
  uvs: Float32Array;
  /** Linear RGB, palette colour times gradient. */
  colors: Float32Array;
  indices: Uint32Array;
  /** Triangles drawn for each wall segment (chamfer included), buildings and edges in input order. */
  segmentTriangles: Uint8Array;
  /** One entry per emitted edge (chamfer edges have length 0, so they get no windows). Index = `vertexSegment` value. */
  windowSegments: SegmentInfo[];
  /** For each vertex, the index of its entry in `windowSegments`. */
  vertexSegment: Uint32Array;
  /** Building index (position in the input list) per vertex; indexes the fade table. */
  bid: Float32Array;
  /** Wall height of the vertex's building (m) per vertex; the fade shader finds the wall top with it. */
  topY: Float32Array;
};

/** Linear palette colour of a building: wall colour from `hash32(seed, id) % 3`, jitter of at most +-6%. */
export function buildingBaseColour(seed: number, id: number): Rgb {
  const pick = BUILDING_COLOURS[hash32(seed, id) % BUILDING_COLOURS.length] as string;
  const j = 1 + ((hash32(hash32(seed ^ COLOUR_SALT, id), 1) / 4294967296) * 2 - 1) * JITTER;
  const [r, g, b] = hexToLinear(pick);
  return [r * j, g * j, b * j];
}

/** Growable vertex store shared by the wall builder. */
class Store {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  /** Window segment of each vertex, and the segment list itself. */
  vseg: number[] = [];
  segs: SegmentInfo[] = [];
  current = 0;
  /** Building index and wall height of the building being emitted. */
  bid: number[] = [];
  topY: number[] = [];
  curBid = 0;
  curTop = 0;

  vertex(p: Point, y: number, n: readonly [number, number, number], u: number, c: Rgb, f: number): number {
    const i = this.pos.length / 3;
    this.vseg.push(this.current);
    this.bid.push(this.curBid);
    this.topY.push(this.curTop);
    this.pos.push(p[0], y, -p[1]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, y);
    this.col.push(Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f));
    return i;
  }
}

type Row = {
  y: number;
  s: Point;
  e: Point;
  /** Colour factor at this row. */
  f: number;
};

/** Normal in Scene_Space from a Local_Plane outward normal, tilted up by `lift` (metres per `run` metre). */
function sceneNormal(n: Point, run: number, lift: number): [number, number, number] {
  const h = Math.hypot(run, lift);
  return h === 0 ? [n[0], 0, -n[1]] : [(n[0] * run) / h, lift / h, (-n[1] * run) / h];
}

function quad(
  st: Store,
  lo: Row,
  hi: Row,
  nLo: readonly [Point, Point],
  nHi: readonly [Point, Point],
  run: number,
  lift: number,
  len: number,
  base: Rgb,
): void {
  const a = st.vertex(lo.s, lo.y, sceneNormal(nLo[0], 1, 0), 0, base, lo.f);
  const b = st.vertex(lo.e, lo.y, sceneNormal(nLo[1], 1, 0), len, base, lo.f);
  const c = st.vertex(hi.e, hi.y, sceneNormal(nHi[1], run, lift), len, base, hi.f);
  const d = st.vertex(hi.s, hi.y, sceneNormal(nHi[0], run, lift), 0, base, hi.f);
  st.idx.push(a, b, c, a, c, d);
}

function wallRows(level: FacadeLevel, h: number, s: Point, e: Point, ts: Point, te: Point): Row[] {
  const g = (y: number): number => 0.7 + 0.25 * (y / h);
  if (level === 2) {
    return [
      { y: 0, s, e, f: 0.65 },
      { y: h, s: ts, e: te, f: 1 },
    ];
  }
  const trim = Math.min(TRIM_M, 0.25 * h);
  if (level === 1) {
    return [
      { y: 0, s, e, f: 0.5 },
      { y: trim, s, e, f: 0.58 },
      { y: trim, s, e, f: g(trim) },
      { y: h, s, e, f: 1.1 },
    ];
  }
  const band = Math.min(EDGE_BAND_M, 0.05 * h);
  const cornice = Math.min(CORNICE_M, 0.1 * h);
  const y3 = h - band;
  const y2 = y3 - cornice;
  return [
    { y: 0, s, e, f: 0.5 },
    { y: trim, s, e, f: 0.58 },
    { y: trim, s, e, f: g(trim) },
    { y: y2, s, e, f: g(y2) },
    { y: y2, s, e, f: g(y2) * 1.08 },
    { y: y3, s, e, f: g(y3) * 1.08 },
    { y: y3, s, e, f: 1.1 },
    { y: h, s: ts, e: te, f: 1.15 },
  ];
}

function emitBuilding(
  st: Store,
  pr: PreparedRing,
  top: TopPlan,
  level: FacadeLevel,
  h: number,
  base: Rgb,
  info: { id: number; area: number },
): number[] {
  const m = pr.points.length;
  const tris = new Array<number>(pr.segments).fill(0);
  pr.edges.forEach((edge, k) => {
    st.current = st.segs.length;
    st.segs.push({
      buildingId: info.id,
      length: edge.kind === "chamfer" && level !== 2 ? 0 : edge.length,
      height: h,
      area: info.area,
    });
    const s = pr.points[k] as Point;
    const e = pr.points[(k + 1) % m] as Point;
    const before = st.idx.length;
    if (edge.kind === "chamfer" || level === 2) {
      const rows = wallRows(2, h, s, e, s, e);
      quad(st, rows[0] as Row, rows[1] as Row, [edge.nStart, edge.nEnd], [edge.nStart, edge.nEnd], 1, 0, edge.length, base);
    } else {
      const ts = top.outer[k] as Point;
      const te = top.outer[(k + 1) % m] as Point;
      const rows = wallRows(level, h, s, e, ts, te);
      const n: [Point, Point] = [edge.nStart, edge.nEnd];
      // Rows come in pairs: (0,1) trim, (2,3) wall, then cornice and slanted band at level 0.
      for (let r = 0; r + 1 < rows.length; r += 2) {
        const lo = rows[r] as Row;
        const hi = rows[r + 1] as Row;
        const slanted = level === 0 && r === rows.length - 2 && top.bandInset > 0;
        const run = slanted ? Math.max(0.001, hi.y - lo.y) : 1;
        const lift = slanted ? top.bandInset : 0;
        quad(st, lo, hi, n, n, run, lift, edge.length, base);
      }
    }
    tris[edge.seg] = (tris[edge.seg] as number) + (st.idx.length - before) / 3;
  });
  return tris;
}

/**
 * All wall segments of `buildings` in one merged buffer set at the given facade level.
 * Level 0: trim base, wall, cornice and slanted roof-edge band (up to 10 triangles per segment).
 * Level 1: trim base and wall (up to 6). Level 2: one quad per segment (2). Rings that are too small are skipped.
 */
export function buildWalls(buildings: readonly BuildingInput[], seed: number, level: FacadeLevel): WallBuffers {
  const st = new Store();
  const segTris: number[] = [];
  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi] as BuildingInput;
    const ring = cleanRing(b.ring);
    if (ring.length < 3 || signedArea(ring) < 1e-3 || !(b.height > 0)) continue;
    st.curBid = bi;
    st.curTop = b.height;
    const pr = prepareRing(ring, level !== 2);
    const top = planTop(pr, level);
    const area = signedArea(ring);
    segTris.push(...emitBuilding(st, pr, top, level, b.height, buildingBaseColour(seed, b.id), { id: b.id, area }));
  }
  return {
    positions: Float32Array.from(st.pos),
    normals: Float32Array.from(st.nor),
    uvs: Float32Array.from(st.uv),
    colors: Float32Array.from(st.col),
    indices: Uint32Array.from(st.idx),
    segmentTriangles: Uint8Array.from(segTris),
    windowSegments: st.segs,
    vertexSegment: Uint32Array.from(st.vseg),
    bid: Float32Array.from(st.bid),
    topY: Float32Array.from(st.topY),
  };
}

/** The AO and bloom-occluder walls: always the level 2 shape, two triangles per segment. */
export function buildWallsLow(buildings: readonly BuildingInput[], seed: number): WallBuffers {
  return buildWalls(buildings, seed, 2);
}
