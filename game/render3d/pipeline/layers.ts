// Layer bits for the render pipeline (design.md, "Layers"). One camera, five masks.
// Pure helpers: no allocation in the hot path, no Three.js imports needed.

export const LAYER_MAIN_INDEX = 0;
export const LAYER_AO_INDEX = 1;
export const LAYER_BLOOM_INDEX = 2;
export const LAYER_OCCLUDER_INDEX = 3;
export const LAYER_PROXY_INDEX = 4;

/** Everything the player sees, except the pickup proxies. */
export const MAIN = 1 << LAYER_MAIN_INDEX;
/** Geometry drawn by the GTAO normal and depth render. */
export const AO = 1 << LAYER_AO_INDEX;
/** Bloom_Set emitters. */
export const BLOOM = 1 << LAYER_BLOOM_INDEX;
/** Walls and roofs, drawn black in the bloom render. */
export const OCCLUDER = 1 << LAYER_OCCLUDER_INDEX;
/** Reserved tag for pickup proxies (they also carry AO and BLOOM). */
export const PROXY = 1 << LAYER_PROXY_INDEX;

export const ALL_LAYER_BITS = MAIN | AO | BLOOM | OCCLUDER | PROXY;

/** The minimal object shape the helpers need (satisfied by THREE.Object3D). */
export interface LayeredObject {
  layers: { mask: number };
  children: readonly LayeredObject[];
}

/**
 * Replace the layer mask of `object` and every descendant with exactly `mask`.
 * Iterative (explicit stack) so deep groups cannot overflow the call stack.
 */
export function setLayers(object: LayeredObject, mask: number): void {
  const stack: LayeredObject[] = [object];
  while (stack.length > 0) {
    const current = stack.pop() as LayeredObject;
    current.layers.mask = mask;
    const kids = current.children;
    for (let i = 0; i < kids.length; i++) stack.push(kids[i]!);
  }
}

/**
 * Layer audit helper (reused by later tasks): collects every object under `root`
 * (inclusive) whose mask does not satisfy `predicate`. Empty result means the audit passes.
 */
export function auditLayers(
  root: LayeredObject,
  predicate: (mask: number, object: LayeredObject) => boolean,
): LayeredObject[] {
  const bad: LayeredObject[] = [];
  const stack: LayeredObject[] = [root];
  while (stack.length > 0) {
    const current = stack.pop() as LayeredObject;
    if (!predicate(current.layers.mask, current)) bad.push(current);
    const kids = current.children;
    for (let i = 0; i < kids.length; i++) stack.push(kids[i]!);
  }
  return bad;
}

/** True when every bit of `bits` is set in `mask`. */
export function hasAll(mask: number, bits: number): boolean {
  return (mask & bits) === bits;
}

/** True when no bit of `bits` is set in `mask`. */
export function hasNone(mask: number, bits: number): boolean {
  return (mask & bits) === 0;
}
