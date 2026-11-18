// Planar distance (x, z) from points to the painted quads of one detail class. Used by the P1 clearance tests.
import { quadsOfClass, type DetailQuads } from "../../game/render3d/frame-check/project-detail";

export type Planar = { x: number; z: number };

function segDist(p: Planar, a: Planar, b: Planar): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

/** Smallest distance from any point to the edge of any quad of `cls` (a point inside a quad is distance 0). Infinity with no quads. */
export function minQuadDistance(d: DetailQuads, cls: number, points: readonly Planar[]): number {
  let best = Infinity;
  for (const q of quadsOfClass(d, cls)) {
    const xs = q.map((v) => v.x);
    const zs = q.map((v) => v.z);
    const x0 = Math.min(...xs) - best;
    const x1 = Math.max(...xs) + best;
    const z0 = Math.min(...zs) - best;
    const z1 = Math.max(...zs) + best;
    for (const p of points) {
      if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
      let inside = false;
      for (let i = 0, j = 3; i < 4; j = i++) {
        const a = q[i]!;
        const b = q[j]!;
        if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
      }
      if (inside) return 0;
      for (let i = 0; i < 4; i++) best = Math.min(best, segDist(p, q[i]!, q[(i + 1) % 4]!));
    }
  }
  return best;
}
