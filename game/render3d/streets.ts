// Street ribbon builder: pure geometry, no Three.js. Output is Scene_Space (x east, y up, z = -y).
// Positions are Float64Array so the centreline stays within 1e-6 m of the polyline at city-scale
// coordinates; scene.ts converts to Float32 when it builds GPU buffers.

export const STREET_WIDTH = 22;
export const SIDEWALK_WIDTH = 3;
export const GLOW_WIDTH = 1.6;

const ASPHALT_Y = 0;
const SIDEWALK_Y = -0.02;
const GLOW_Y = 0.03;
const MAX_MITRE = 2;
const EPS = 1e-9;

export type RibbonGeometry = { positions: Float64Array; indices: Uint32Array };
export type StreetGeometry = { asphalt: RibbonGeometry; sidewalk: RibbonGeometry; glow: RibbonGeometry };
export type CorridorLike = { polyline: readonly (readonly [number, number])[] };

type Pt = { x: number; z: number };

// Scene-plane points with consecutive duplicates removed (zero-length segments skipped).
function scenePoints(polyline: readonly (readonly [number, number])[]): Pt[] {
  const out: Pt[] = [];
  for (const [x, y] of polyline) {
    const last = out[out.length - 1];
    if (last && Math.hypot(x - last.x, -y - last.z) < EPS) continue;
    out.push({ x, z: -y });
  }
  return out;
}

// Appends one strip between lateral offsets `a` < `b` (metres from the centreline).
function appendStrip(pts: Pt[], a: number, b: number, y: number, pos: number[], idx: number[]): void {
  const n = pts.length;
  const base = pos.length / 3;
  // Segment side vectors, s = (-dz, dx) for direction (dx, dz).
  const sx: number[] = [];
  const sz: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i] as Pt;
    const q = pts[i + 1] as Pt;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dz);
    sx.push(-dz / len);
    sz.push(dx / len);
  }
  const SX = (i: number): number => sx[i] as number;
  const SZ = (i: number): number => sz[i] as number;
  for (let i = 0; i < n; i++) {
    const p = pts[i] as Pt;
    let nx: number;
    let nz: number;
    let scale = 1;
    if (i === 0) {
      nx = SX(0);
      nz = SZ(0);
    } else if (i === n - 1) {
      nx = SX(n - 2);
      nz = SZ(n - 2);
    } else {
      const mx = SX(i - 1) + SX(i);
      const mz = SZ(i - 1) + SZ(i);
      const ml = Math.hypot(mx, mz);
      if (ml < EPS) {
        nx = SX(i);
        nz = SZ(i);
      } else {
        nx = mx / ml;
        nz = mz / ml;
        const d = nx * SX(i) + nz * SZ(i);
        scale = d < 1 / MAX_MITRE ? MAX_MITRE : 1 / d;
      }
    }
    pos.push(p.x + nx * a * scale, y, p.z + nz * a * scale);
    pos.push(p.x + nx * b * scale, y, p.z + nz * b * scale);
  }
  for (let i = 0; i < n - 1; i++) {
    const a0 = base + i * 2;
    const b0 = a0 + 1;
    const a1 = a0 + 2;
    const b1 = a0 + 3;
    idx.push(a0, b0, a1, b0, b1, a1);
  }
}

function finish(pos: number[], idx: number[]): RibbonGeometry {
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
}

export function buildStreets(corridors: readonly CorridorLike[]): StreetGeometry {
  const asphaltPos: number[] = [];
  const asphaltIdx: number[] = [];
  const walkPos: number[] = [];
  const walkIdx: number[] = [];
  const glowPos: number[] = [];
  const glowIdx: number[] = [];
  const half = STREET_WIDTH / 2;
  const walkHalf = half + SIDEWALK_WIDTH;
  for (const corridor of corridors) {
    const pts = scenePoints(corridor.polyline);
    if (pts.length < 2) continue;
    appendStrip(pts, -half, half, ASPHALT_Y, asphaltPos, asphaltIdx);
    appendStrip(pts, -walkHalf, walkHalf, SIDEWALK_Y, walkPos, walkIdx);
    appendStrip(pts, -half, -half + GLOW_WIDTH, GLOW_Y, glowPos, glowIdx);
    appendStrip(pts, half - GLOW_WIDTH, half, GLOW_Y, glowPos, glowIdx);
  }
  return {
    asphalt: finish(asphaltPos, asphaltIdx),
    sidewalk: finish(walkPos, walkIdx),
    glow: finish(glowPos, glowIdx),
  };
}
