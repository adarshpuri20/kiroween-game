// Small pure helpers for app.ts, split out to keep that file under the size limit.
import type { FrameStats } from "./loop/game-loop";
import type { Renderer } from "./render/renderer";

/** Controls that handle Enter or Space themselves. */
const SELF_HANDLING_TAGS: ReadonlySet<string> = new Set(["BUTTON", "SELECT", "A", "INPUT", "TEXTAREA"]);

export function targetHandlesKey(target: unknown): boolean {
  const tag = (target as { tagName?: unknown } | null | undefined)?.tagName;
  return typeof tag === "string" && SELF_HANDLING_TAGS.has(tag.toUpperCase());
}

/** Adds draw-call and triangle counts to the meter stats when the renderer exposes `stats`. */
export function withRendererStats(
  sink: (stats: FrameStats) => void,
  getRenderer: () => Renderer | undefined,
): (stats: FrameStats) => void {
  return (stats) => {
    const info = (getRenderer() as { stats?: unknown }).stats;
    const s = typeof info === "function" ? (info as () => unknown)() : info;
    const r = s as { drawCalls?: unknown; triangles?: unknown } | null | undefined;
    if (r && typeof r.drawCalls === "number" && typeof r.triangles === "number") {
      sink({ ...stats, renderer: { drawCalls: r.drawCalls, triangles: r.triangles } });
    } else {
      sink(stats);
    }
  };
}

/** Only Renderer_3D owns GPU resources, so only it has `dispose`. */
export function disposeOf(renderer: Renderer): (() => void) | null {
  const d = (renderer as { dispose?: unknown }).dispose;
  return typeof d === "function" ? () => (d as () => void).call(renderer) : null;
}

export function isThenable(value: unknown): value is Promise<Renderer> {
  return typeof (value as { then?: unknown } | null)?.then === "function";
}
