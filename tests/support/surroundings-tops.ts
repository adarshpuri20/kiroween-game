// Test support: roof height lookup over the surroundings (characters-feel-world task 5.1), read from the built geometry.
import type { BufferGeometry } from "three";

/** Returns `top(x, z)`: the height of the surroundings building at the Scene_Space point, or -Infinity (roads are ignored). */
export function surroundingsTopIndex(g: BufferGeometry | null): (x: number, z: number) => number {
  if (!g) return () => -Infinity;
  const p = g.getAttribute("position");
  const boxes: [number, number, number, number, number][] = [];
  for (let i = 0; i < p.count; ) {
    const top = p.getY(i);
    if (top < 0.5) { i += 4; continue; } // road quad (y 0.03)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = i; k < i + 20; k++) {
      x0 = Math.min(x0, p.getX(k)); x1 = Math.max(x1, p.getX(k));
      z0 = Math.min(z0, p.getZ(k)); z1 = Math.max(z1, p.getZ(k));
    }
    boxes.push([x0, x1, z0, z1, top]);
    i += 20;
  }
  return (x, z) => {
    let t = -Infinity;
    for (const b of boxes) if (x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]) t = Math.max(t, b[4]);
    return t;
  };
}
