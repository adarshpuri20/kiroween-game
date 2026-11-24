// Street geometry builder: pure, no Three.js. Output is Scene_Space (x east, y up, z = -y).
// Positions are Float64Array so the centreline stays within 1e-6 m of the polyline at city-scale
// coordinates; scene.ts converts to Float32 when it builds GPU buffers.
//
// Asphalt is one flat ribbon. Kerbs, sidewalks, junction corners, dead-end caps, lane markings and
// crosswalks come from city/street-detail.ts. The strip primitive lives in city/strip.ts and is
// re-exported here (`appendSlopedStrip` generalises the old `appendStrip` with a start and end height).
import { buildStreetParts, type PaintStats } from "./city/street-detail";
import {
  appendSlopedStrip, arcLengths, finish, scenePoints, STREET_WIDTH, SIDEWALK_WIDTH, type Buf, type RibbonGeometry,
} from "./city/strip";

export { appendSlopedStrip, STREET_WIDTH, SIDEWALK_WIDTH };
export type { RibbonGeometry };

const ASPHALT_Y = 0;

/** Kerbs, markings and crosswalks: positions, indices and one DetailClass id per vertex. */
export type DetailGeometry = RibbonGeometry & { classes: Uint8Array };
export type StreetGeometry = {
  asphalt: RibbonGeometry; sidewalk: RibbonGeometry; detail: DetailGeometry;
  /** Crosswalks moved off the bone row and crosswalks dropped for want of a bone-free window. */
  paint: PaintStats;
};
/** `from` and `to` are Junction ids; with both, junction trim, corners and dead-end caps apply. `id` and `length` place treats. */
export type CorridorLike = {
  id?: string;
  length?: number;
  polyline: readonly (readonly [number, number])[];
  from?: number;
  to?: number;
};
export type TreatLike = { corridorId: string; distance: number };

function toDetail(b: Buf): DetailGeometry {
  return { ...finish(b.pos, b.idx), classes: Uint8Array.from(b.cls) };
}

/** Bone positions per corridor id, as arc lengths along the full polyline (distance x polylineLength / length), ascending. */
function treatArcsById(corridors: readonly CorridorLike[], treats: readonly TreatLike[]): Map<string, number[]> {
  const byId = new Map<string, CorridorLike>();
  for (const c of corridors) if (c.id !== undefined) byId.set(c.id, c);
  const out = new Map<string, number[]>();
  for (const t of treats) {
    const c = byId.get(t.corridorId);
    if (!c || !(c.length !== undefined && c.length > 0)) continue;
    const pts = scenePoints(c.polyline);
    const cum = arcLengths(pts);
    const scale = (cum[cum.length - 1] as number) / c.length;
    const list = out.get(t.corridorId) ?? [];
    list.push(t.distance * scale);
    out.set(t.corridorId, list);
  }
  for (const list of out.values()) list.sort((a, b) => a - b);
  return out;
}

/** `powerUps`: power-up centres on the Local_Plane ([x, y]); lane paint and crosswalks keep clear of them and of `treats`. */
export function buildStreets(
  corridors: readonly CorridorLike[], treats: readonly TreatLike[] = [], powerUps: readonly (readonly [number, number])[] = [],
  portalJunctions: readonly number[] = [], endCapJunctions: readonly number[] = [],
): StreetGeometry {
  const asphaltPos: number[] = [];
  const asphaltIdx: number[] = [];
  const half = STREET_WIDTH / 2;
  const arcs = treatArcsById(corridors, treats);
  const items = corridors.map((c) => {
    const pts = scenePoints(c.polyline);
    const treatArcs = c.id !== undefined ? arcs.get(c.id) : undefined;
    const base = c.from !== undefined && c.to !== undefined ? { pts, from: c.from, to: c.to } : { pts };
    return treatArcs ? { ...base, treatArcs } : base;
  });
  for (const item of items) {
    if (item.pts.length < 2) continue;
    appendSlopedStrip(item.pts, -half, half, ASPHALT_Y, ASPHALT_Y, asphaltPos, asphaltIdx);
  }
  const parts = buildStreetParts(items, scenePoints(powerUps), new Set(portalJunctions), new Set(endCapJunctions));
  return {
    asphalt: finish(asphaltPos, asphaltIdx),
    sidewalk: finish(parts.walk.pos, parts.walk.idx),
    detail: toDetail(parts.detail),
    paint: parts.stats,
  };
}
