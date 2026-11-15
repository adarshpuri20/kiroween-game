/**
 * Footprint clipping against street corridors (visual-city-shape task 7.1, Requirements 3.1 to 3.5).
 * Pure and deterministic: no Three.js, no randomness. Rings are open [x, y] lists in Local_Plane metres.
 * The polygon difference comes from `polygon-clipping`, run per footprint against nearby corridor
 * shapes only (32 m bucket grid), never against a union of every corridor.
 */
import { difference, intersection } from "polygon-clipping";
import type { Maze } from "../../../maze/types";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../streets";
import { MIN_FOOTPRINT_AREA_M2 } from "./loader";
import type { CityInput } from "./loader";
import { orientCounterClockwise, ringArea } from "./ring";
import type { Point, Ring } from "./ring";

/** A Street_Corridor reaches this far (m) from a centreline: half the carriageway plus the sidewalk. */
export const CORRIDOR_REACH_M = STREET_WIDTH / 2 + SIDEWALK_WIDTH; // 14
/** A clipped part smaller than this share of the original footprint is dropped (Requirement 3.2). */
export const MIN_KEPT_SHARE = 0.4;
/** Bucket size (m) for the nearby-corridor lookup. */
export const CLIP_BUCKET_M = 32;

/** 12-gon around a vertex. Circumscribed about the reach circle, so it covers the whole disc. */
const DISC_SIDES = 12;
const DISC_RADIUS = CORRIDOR_REACH_M / Math.cos(Math.PI / DISC_SIDES);

function disc(cx: number, cy: number): Ring {
  const out: Point[] = [];
  for (let i = 0; i < DISC_SIDES; i++) {
    // Offset by half a step so the flat sides (not the corners) face the axes.
    const a = ((i + 0.5) / DISC_SIDES) * 2 * Math.PI;
    out.push([cx + DISC_RADIUS * Math.cos(a), cy + DISC_RADIUS * Math.sin(a)]);
  }
  return out;
}

function rectangle(a: Point, b: Point): Ring | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;
  const nx = (-dy / len) * CORRIDOR_REACH_M;
  const ny = (dx / len) * CORRIDOR_REACH_M;
  return [
    [a[0] + nx, a[1] + ny],
    [a[0] - nx, a[1] - ny],
    [b[0] - nx, b[1] - ny],
    [b[0] + nx, b[1] + ny],
  ];
}

/**
 * One convex polygon per polyline segment (a rectangle `CORRIDOR_REACH_M` each side of the segment)
 * and one 12-gon per distinct polyline vertex and junction, so bends and junctions have no gaps.
 */
export function corridorShapes(maze: Pick<Maze, "corridors" | "junctions">): Ring[] {
  const shapes: Ring[] = [];
  const seen = new Set<string>();
  const addDisc = (x: number, y: number): void => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    shapes.push(disc(x, y));
  };
  for (const corridor of maze.corridors) {
    const pl = corridor.polyline;
    for (let i = 0; i + 1 < pl.length; i++) {
      const rect = rectangle(pl[i] as Point, pl[i + 1] as Point);
      if (rect) shapes.push(rect);
    }
    for (const p of pl) addDisc(p[0], p[1]);
  }
  for (const j of maze.junctions) addDisc(j.x, j.y);
  return shapes;
}

type Bounds = { x0: number; y0: number; x1: number; y1: number };

function boundsOf(ring: Ring): Bounds {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of ring) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

type ShapeIndex = { shapes: readonly Ring[]; buckets: Map<string, number[]> };

function buildIndex(shapes: readonly Ring[]): ShapeIndex {
  const buckets = new Map<string, number[]>();
  shapes.forEach((shape, s) => {
    const b = boundsOf(shape);
    for (let bx = Math.floor(b.x0 / CLIP_BUCKET_M); bx <= Math.floor(b.x1 / CLIP_BUCKET_M); bx++) {
      for (let by = Math.floor(b.y0 / CLIP_BUCKET_M); by <= Math.floor(b.y1 / CLIP_BUCKET_M); by++) {
        const key = `${bx},${by}`;
        const list = buckets.get(key);
        if (list) list.push(s);
        else buckets.set(key, [s]);
      }
    }
  });
  return { shapes, buckets };
}

/** Shapes whose buckets overlap the ring's bounds, in ascending shape order (deterministic). */
function nearbyShapes(index: ShapeIndex, ring: Ring): Ring[] {
  const b = boundsOf(ring);
  const found = new Set<number>();
  for (let bx = Math.floor(b.x0 / CLIP_BUCKET_M); bx <= Math.floor(b.x1 / CLIP_BUCKET_M); bx++) {
    for (let by = Math.floor(b.y0 / CLIP_BUCKET_M); by <= Math.floor(b.y1 / CLIP_BUCKET_M); by++) {
      for (const s of index.buckets.get(`${bx},${by}`) ?? []) found.add(s);
    }
  }
  return [...found].sort((p, q) => p - q).map((s) => index.shapes[s] as Ring);
}

function closed(ring: Ring): [number, number][] {
  const pts = ring.map((p) => [p[0], p[1]] as [number, number]);
  const first = pts[0];
  if (first) pts.push([first[0], first[1]]);
  return pts;
}

/**
 * The part of `ring` outside every `nearby` shape, as zero or more simple counter-clockwise rings.
 * Results with holes are dropped. A failure inside the clipper drops the footprint (returns []).
 */
export function clipToOutsideCorridors(ring: Ring, nearby: readonly Ring[]): Ring[] {
  if (nearby.length === 0) return [orientCounterClockwise(ring)];
  try {
    const result = difference([closed(ring)], ...nearby.map((s) => [closed(s)]));
    const out: Ring[] = [];
    for (const polygon of result) {
      if (polygon.length !== 1) continue;
      const outer = (polygon[0] ?? []).slice(0, -1);
      if (outer.length >= 3) out.push(orientCounterClockwise(outer));
    }
    return out;
  } catch {
    return [];
  }
}

/** The parts of `rings` inside `bound` (outer rings only; the input rings are already hole-free). */
export function clipRingsTo(rings: readonly Ring[], bound: Ring): Ring[] {
  const b = [closed(bound)];
  return rings.flatMap((r) => intersection([closed(r)], b).map((p) => orientCounterClockwise((p[0] ?? []).slice(0, -1))));
}

export type ClippedBuilding = {
  id: number;
  /** 0 for the first kept part of a footprint, then 1, 2, ... when clipping split it. */
  sub: number;
  ring: Ring;
  height: number;
};

export type ClipResult = {
  buildings: ClippedBuilding[];
  green: Ring[];
  plaza: Ring[];
  /** Parts removed for being too small, too much of the original gone, holed, or unclippable. */
  dropped: number;
};

/** Keeps the parts that are big enough, in input order. Returns the kept rings and the drop count. */
function keepParts(original: Ring, parts: readonly Ring[]): { kept: Ring[]; dropped: number } {
  const minArea = Math.max(MIN_FOOTPRINT_AREA_M2, MIN_KEPT_SHARE * ringArea(original));
  const kept = parts.filter((p) => ringArea(p) >= minArea);
  return { kept, dropped: parts.length - kept.length + (parts.length === 0 ? 1 : 0) };
}

/** Clips every building, park and plaza against the corridors of `maze`. Same input, same output. */
export function clipAll(city: CityInput, maze: Pick<Maze, "corridors" | "junctions">): ClipResult {
  const index = buildIndex(corridorShapes(maze));
  let dropped = 0;
  const clip = (ring: Ring): Ring[] => {
    const { kept, dropped: d } = keepParts(ring, clipToOutsideCorridors(ring, nearbyShapes(index, ring)));
    dropped += d;
    return kept;
  };
  const buildings: ClippedBuilding[] = [];
  for (const b of city.buildings) {
    clip(b.ring).forEach((ring, sub) => buildings.push({ id: b.id, sub, ring, height: b.height }));
  }
  const green = city.green.flatMap(clip);
  const plaza = city.plaza.flatMap(clip);
  return { buildings, green, plaza, dropped };
}
