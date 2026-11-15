// Slab bounding box (split out of scene.ts in visual-gothic-tracking task 6.2 to keep scene.ts short).
import type { SceneData } from "./scene-data";
import type { SlabBox } from "./shadow/shadow-config";

/** Bounding box of the slab outline; the street extent (x east, z = -y) when there is no outline. */
export function slabBoxOf(data: SceneData): SlabBox {
  const o = data.slab.outline;
  if (o.length === 0) {
    const e = data.extent;
    return { minX: e.minX, maxX: e.maxX, minZ: -e.maxY, maxZ: -e.minY };
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of o) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  return { minX, maxX, minZ, maxZ };
}
