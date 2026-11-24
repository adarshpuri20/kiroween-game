// Canonical Maze serialisation: compact JSON, fixed key order, sorted arrays.
// Pure. Never mutates its input.

import type { Maze } from './types';

// Normalise -0 to 0 so the text never depends on the sign of zero.
function n(v: number): number {
  return v === 0 ? 0 : v;
}

// Plain UTF-16 code unit comparison (not locale-aware).
function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function cmpNum(a: number, b: number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function serializeMaze(maze: Maze): string {
  const junctions = [...maze.junctions]
    .sort((a, b) => cmpNum(a.id, b.id))
    .map((j) => ({ id: n(j.id), x: n(j.x), y: n(j.y) }));

  const corridors = [...maze.corridors]
    .sort((a, b) => cmpStr(a.id, b.id))
    .map((c) => ({
      id: c.id,
      from: n(c.from),
      to: n(c.to),
      length: n(c.length),
      polyline: c.polyline.map((p) => [n(p[0]), n(p[1])]),
    }));

  const treats = [...maze.treats]
    .sort((a, b) => cmpStr(a.corridorId, b.corridorId) || cmpNum(a.distance, b.distance))
    .map((t) => ({ corridorId: t.corridorId, distance: n(t.distance) }));

  const powerUps = [...maze.powerUps]
    .sort((a, b) => cmpNum(a.junctionId, b.junctionId))
    .map((p) => ({ junctionId: n(p.junctionId) }));

  const out = {
    generatorVersion: maze.generatorVersion,
    attribution: maze.attribution,
    neighbourhoodId: maze.neighbourhoodId,
    seed: n(maze.seed),
    bbox: {
      south: n(maze.bbox.south),
      west: n(maze.bbox.west),
      north: n(maze.bbox.north),
      east: n(maze.bbox.east),
    },
    origin: { lat: n(maze.origin.lat), lon: n(maze.origin.lon) },
    junctions,
    corridors,
    treats,
    powerUps,
    puppyStart: n(maze.puppyStart),
    den: n(maze.den),
  };

  // `portals` comes after `den` and is written only when non-empty, so a portal-free maze
  // serialises to the pre-1.1.0 bytes.
  const extra: Record<string, unknown> = {};
  if (maze.portals !== undefined && maze.portals.length > 0) {
    extra.portals = [...maze.portals]
      .sort((a, b) => cmpNum(a.from, b.from) || cmpNum(a.to, b.to))
      .map((p) => ({ from: n(p.from), to: n(p.to), fromSide: p.fromSide, toSide: p.toSide }));
  }
  // `endCaps` follows `portals`, also only when non-empty.
  if (maze.endCaps !== undefined && maze.endCaps.length > 0) {
    extra.endCaps = [...maze.endCaps]
      .sort((a, b) => cmpNum(a.junctionId, b.junctionId))
      .map((c) => ({ junctionId: n(c.junctionId), side: c.side }));
  }
  return JSON.stringify({ ...out, ...extra });
}
