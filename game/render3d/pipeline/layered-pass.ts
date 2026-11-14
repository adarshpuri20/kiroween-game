// Wraps a pass so the camera layer mask is set for the pass and restored afterwards,
// also when the pass throws. The wrapper closure is built once; render() allocates nothing.

export interface MaskedCamera {
  layers: { mask: number };
}

export interface RenderablePass {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  render: (...args: any[]) => void;
}

/**
 * Replaces `pass.render` with a version that runs under `mask` and restores the
 * previous camera mask in `finally`. Returns the same pass object.
 */
export function layeredPass<T extends RenderablePass>(
  pass: T,
  camera: MaskedCamera,
  mask: number,
): T {
  const inner = pass.render;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pass.render = function layeredRender(this: unknown, ...args: any[]): void {
    const saved = camera.layers.mask;
    camera.layers.mask = mask;
    try {
      inner.apply(pass, args);
    } finally {
      camera.layers.mask = saved;
    }
  };
  return pass;
}
