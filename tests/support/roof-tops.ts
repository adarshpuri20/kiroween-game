// Test support: roof height lookup over a built city (wall height plus roof rise), through a 16 m grid.
import type { CityData } from "../../game/render3d/city/scene-city";
import { pointInRing } from "../../game/render3d/city/ring";

const CELL = 16;

/** Returns `top(x, z)`: the highest roof top at the Scene_Space point, or -Infinity where there is no building. */
export function roofTopIndex(city: CityData): (x: number, z: number) => number {
  const rings = city.footprintRings;
  const tops = city.footprints.map((f, i) => f.height + (city.roofRises[i] ?? 0));
  const bbox = rings.map((r) => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); }
    return [a, b, c, d] as const;
  });
  const grid = new Map<string, number[]>();
  bbox.forEach((b, i) => {
    for (let cx = Math.floor(b[0] / CELL); cx <= Math.floor(b[1] / CELL); cx++) {
      for (let cz = Math.floor(b[2] / CELL); cz <= Math.floor(b[3] / CELL); cz++) {
        const k = `${cx},${cz}`;
        const list = grid.get(k);
        if (list) list.push(i); else grid.set(k, [i]);
      }
    }
  });
  return (x, z) => {
    let top = -Infinity;
    for (const i of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const b = bbox[i]!;
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
      if (pointInRing([x, z], rings[i]!)) top = Math.max(top, tops[i]!);
    }
    return top;
  };
}
