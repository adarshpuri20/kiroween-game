import type { Bbox } from "./types";

/** Earth radius in metres used by the Local_Plane projection. */
export const EARTH_RADIUS_M = 6371008.8;

/** Rounds to 0.01 m and normalises -0 to 0. */
export function round2(v: number): number {
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
}

/** Rounds to 0.001 m and normalises -0 to 0. */
export function round3(v: number): number {
  const r = Math.round(v * 1000) / 1000;
  return r === 0 ? 0 : r;
}

/** Converts metres to integer millimetres (normalises -0 to 0). */
export function toMm(metres: number): number {
  const r = Math.round(metres * 1000);
  return r === 0 ? 0 : r;
}

export type Projection = {
  /** Bbox centre. */
  origin: { lat: number; lon: number };
  /** Local_Plane position in metres, rounded with `round2`. */
  project(lat: number, lon: number): { x: number; y: number };
  /** Inverse of the unrounded projection, for test support. Returns degrees. */
  unproject(x: number, y: number): { lat: number; lon: number };
};

/** Equirectangular projection around the Bbox centre (design.md, Local_Plane projection). */
export function makeProjection(bbox: Bbox): Projection {
  const lat0 = (bbox.south + bbox.north) / 2;
  const lon0 = (bbox.west + bbox.east) / 2;
  const cosLat0 = Math.cos((lat0 * Math.PI) / 180);
  return {
    origin: { lat: lat0, lon: lon0 },
    project(lat: number, lon: number) {
      const x = EARTH_RADIUS_M * (lon - lon0) * (Math.PI / 180) * cosLat0;
      const y = EARTH_RADIUS_M * (lat - lat0) * (Math.PI / 180);
      return { x: round2(x), y: round2(y) };
    },
    unproject(x: number, y: number) {
      const lat = lat0 + (y / EARTH_RADIUS_M) * (180 / Math.PI);
      const lon = lon0 + (x / (EARTH_RADIUS_M * cosLat0)) * (180 / Math.PI);
      return { lat, lon };
    },
  };
}
