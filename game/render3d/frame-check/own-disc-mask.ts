// Geometric own-disc mask for FC5 (characters-feel-world task 13.1, design.md F5.1, Requirement 36.1 to 36.3).
// The FC5 ring leaves out the actor's own ground disc and own spotlight pool. The ID frame does that by class, but a
// contact blob drawn over the disc turns those pixels into class `other` (`contactBlobs` is not in id-render.ts BY_NAME),
// so the class rule misses them. This mask finds them by position instead, whatever was drawn on top: it projects the
// disc circle and the visible part of the pool to the screen and tests a pixel against both outlines.
// One mask per actor. It never touches another actor's ring, and the blob class stays `other` elsewhere.
// Pure (no three.js, no DOM): the live projection is in own-disc-live.ts. Development-only.

/** Pool alpha below this is dropped by the ID frame's alpha test (id-render.ts `idDiscMaterial`). */
export const POOL_ALPHA_CUT = 0.01;
/** Points on each projected outline. */
const OUTLINE_POINTS = 48;

/** A ground circle: centre (x, z) and radius in metres. */
export type Circle = { x: number; z: number; r: number };
/** A spotlight pool: the circle of its mesh, the clear inner fraction and the intensity (ground-discs.ts `pool` attribute). */
export type PoolCircle = Circle & { inner: number; intensity: number };
/** Projects a scene point to ID-frame pixel coordinates (x right, row up from the bottom), or null when not visible. */
export type Project = (x: number, y: number, z: number) => readonly [number, number] | null;

export type OwnDiscMask = {
  /** The disc, in metres (radius 0 when the actor is hidden). */
  disc: Circle;
  /** Radius in metres of the visible part of the pool (alpha above the cut), 0 when there is none. */
  poolRadius: number;
  /** True when pixel position (px, row) lies inside the projected disc or the projected visible pool. */
  contains: (px: number, row: number) => boolean;
};

/** Outer radius of the pool part that passes the alpha test: `inner + (1 - inner) * tMax` of the pool radius, 0 if none. */
export function poolVisibleRadius(pool: PoolCircle | null, peakAlpha: number): number {
  if (!pool || pool.r <= 0 || pool.intensity <= 0) return 0;
  const tMax = 1 - Math.sqrt(POOL_ALPHA_CUT / (peakAlpha * pool.intensity));
  if (!(tMax > 0)) return 0;
  return pool.r * (pool.inner + (1 - pool.inner) * tMax);
}

function outline(c: Circle, y: number, project: Project): [number, number][] | null {
  if (c.r <= 0) return null;
  const pts: [number, number][] = [];
  for (let i = 0; i < OUTLINE_POINTS; i++) {
    const a = (i / OUTLINE_POINTS) * Math.PI * 2;
    const p = project(c.x + Math.cos(a) * c.r, y, c.z + Math.sin(a) * c.r);
    if (!p) return null; // an outline that leaves the view cannot be tested safely: the class rule alone applies
    pts.push([p[0], p[1]]);
  }
  return pts;
}

/** Even-odd point-in-polygon test. */
function inside(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * Mask of one actor's disc and pool. `y` is the disc height, `peakAlpha` the pool peak alpha, `project` the same camera
 * projection that placed the ID frame. A hidden disc (radius 0) gives a mask that contains nothing.
 */
export function ownDiscMask(disc: Circle, pool: PoolCircle | null, y: number, peakAlpha: number, project: Project): OwnDiscMask {
  const poolRadius = poolVisibleRadius(pool, peakAlpha);
  const discPoly = outline(disc, y, project);
  const poolPoly = pool && poolRadius > 0 ? outline({ x: pool.x, z: pool.z, r: poolRadius }, y, project) : null;
  return {
    disc,
    poolRadius,
    contains: (px, row) => (discPoly !== null && inside(discPoly, px, row)) || (poolPoly !== null && inside(poolPoly, px, row)),
  };
}
