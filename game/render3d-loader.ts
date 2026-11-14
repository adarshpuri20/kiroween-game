// The only dynamic import of the Renderer_3D chunk. Nothing else may import render3d/ statically
// or dynamically, so Three.js stays out of the entry bundle.
type Render3dModule = typeof import("./render3d/index");

let cached: Promise<Render3dModule> | null = null;

/** Loads the lazy chunk once. A rejected import clears the cache so a later round can retry. */
export function load3d(): Promise<Render3dModule> {
  if (cached === null) {
    const pending = import("./render3d/index");
    cached = pending;
    pending.catch(() => {
      if (cached === pending) cached = null;
    });
  }
  return cached;
}
