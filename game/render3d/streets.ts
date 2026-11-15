// Street geometry builder: pure, no Three.js. Output is Scene_Space (x east, y up, z = -y).
// Positions are Float64Array so the centreline stays within 1e-6 m of the polyline at city-scale
// coordinates; scene.ts converts to Float32 when it builds GPU buffers.
//
// Asphalt is one flat ribbon. Kerbs, sidewalks, junction corners, dead-end caps, lane markings and
// crosswalks come from city/street-detail.ts. The strip primitive lives in city/strip.ts and is
// re-exported here (`appendSlopedStrip` generalises the old `appendStrip` with a start and end height).
import { buildStreetParts } from "./city/street-detail";
import {
  appendSlopedStrip, finish, scenePoints, STREET_WIDTH, SIDEWALK_WIDTH, type Buf, type RibbonGeometry,
} from "./city/strip";

export { appendSlopedStrip, STREET_WIDTH, SIDEWALK_WIDTH };
export type { RibbonGeometry };

const ASPHALT_Y = 0;

/** Kerbs, markings and crosswalks: positions, indices and one DetailClass id per vertex. */
export type DetailGeometry = RibbonGeometry & { classes: Uint8Array };
export type StreetGeometry = { asphalt: RibbonGeometry; sidewalk: RibbonGeometry; detail: DetailGeometry };
/** `from` and `to` are Junction ids; with both, junction trim, corners and dead-end caps apply. */
export type CorridorLike = {
  polyline: readonly (readonly [number, number])[];
  from?: number;
  to?: number;
};

function toDetail(b: Buf): DetailGeometry {
  return { ...finish(b.pos, b.idx), classes: Uint8Array.from(b.cls) };
}

export function buildStreets(corridors: readonly CorridorLike[]): StreetGeometry {
  const asphaltPos: number[] = [];
  const asphaltIdx: number[] = [];
  const half = STREET_WIDTH / 2;
  const items = corridors.map((c) => {
    const pts = scenePoints(c.polyline);
    return c.from !== undefined && c.to !== undefined ? { pts, from: c.from, to: c.to } : { pts };
  });
  for (const item of items) {
    if (item.pts.length < 2) continue;
    appendSlopedStrip(item.pts, -half, half, ASPHALT_Y, ASPHALT_Y, asphaltPos, asphaltIdx);
  }
  const parts = buildStreetParts(items);
  return {
    asphalt: finish(asphaltPos, asphaltIdx),
    sidewalk: finish(parts.walk.pos, parts.walk.idx),
    detail: toDetail(parts.detail),
  };
}
