// Small pure helpers for app.ts, split out to keep that file under the size limit.
import { badgeView, type BadgeSource, type BadgeView } from "./agents/badge-model";
import type { BuildingsFile } from "../maze/buildings-file";
import type { SoundAdapter } from "./audio/sound-adapter";
import type { FrameStats, GameLoopOptions } from "./loop/game-loop";
import type { GameState, SimContext } from "./sim/state";
import type { Renderer } from "./render/renderer";
import type { ReduceMotion } from "./settings/reduce-motion";
import type { StageEntry } from "./stages";
import type { DocumentLike } from "./ui/shell";

export type McpWarm = { get(): boolean; subscribe(cb: () => void): () => void };

/** Builds the badge sync used by app.ts: reads the URL flag, the warm flag and the round's plan sources. */
export function makeSyncBadge(
  deps: { mcpUrlSet?: boolean; agents?: { client: unknown } | undefined; mcpWarm?: McpWarm | undefined },
  getShell: () => { setBadge(view: BadgeView): void } | null,
  getCoordinator: () => { lastSources(): readonly (BadgeSource | null)[] } | null,
): () => void {
  const urlSet = deps.mcpUrlSet ?? Boolean(deps.agents?.client);
  return () =>
    getShell()?.setBadge(
      badgeView({ urlSet, sources: getCoordinator()?.lastSources() ?? [], warm: deps.mcpWarm?.get() ?? false }),
    );
}

/** Re-syncs the badge when the warm store changes. Returns unsubscribe (a no-op without a store). */
export function bindWarmBadge(warm: McpWarm | undefined, sync: () => void): () => void {
  return warm ? warm.subscribe(sync) : () => undefined;
}

export type DevAidsGetter = () => import("./dev/dev-aids").DevAids | null;

/**
 * Loop options for the round: the audio tap plus the dev-only aids (task 6.4). The getter is undefined in production,
 * and then this adds nothing but the audio tap. Never changes the sim; `afterTick` is set only for `?debug=calm`.
 */
export function devLoopOptions(
  getAids: DevAidsGetter | undefined,
  audio: SoundAdapter | undefined,
  ctx: SimContext,
  initial: GameState,
): Pick<GameLoopOptions, "onTick" | "afterTick"> {
  const aids = getAids?.() ?? null;
  aids?.reset(ctx, initial);
  const hold = aids?.afterTick() ?? null;
  return {
    onTick: (p, n, e) => {
      audio?.onTick(p, n, e, ctx.index);
      getAids?.()?.onTick(p, n);
    },
    ...(hold ? { afterTick: hold } : {}),
  };
}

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
    const renderer = getRenderer() as { stats?: unknown; quality?: unknown };
    const info = renderer.stats;
    const s = typeof info === "function" ? (info as () => unknown)() : info;
    const r = s as { drawCalls?: unknown; triangles?: unknown } | null | undefined;
    if (r && typeof r.drawCalls === "number" && typeof r.triangles === "number") {
      const tier = typeof renderer.quality === "string" ? { tier: renderer.quality } : {};
      sink({ ...stats, renderer: { drawCalls: r.drawCalls, triangles: r.triangles, ...tier } });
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

/** The entry's names text, or "" when absent or the loader throws. */
export function safeNamesText(entry: StageEntry): string {
  try {
    return entry.loadNamesText?.() ?? "";
  } catch {
    return "";
  }
}

/**
 * Applies Reduce_Motion to the root class and the settings checkbox, and keeps them in sync.
 * `onChange` runs after each change (the app uses it to re-evaluate the idle loop). Returns unsubscribe.
 */
export function bindReduceMotion(doc: DocumentLike, reduceMotion: ReduceMotion, onChange: () => void): () => void {
  const applyRootClass = (on: boolean): void => {
    doc.documentElement?.classList.toggle("reduce-motion", on);
  };
  applyRootClass(reduceMotion.get());
  const checkbox = doc.getElementById("reduce-motion");
  if (checkbox) {
    checkbox.checked = reduceMotion.get();
    checkbox.addEventListener("change", () => {
      reduceMotion.set(checkbox.checked === true);
    });
  }
  return reduceMotion.subscribe((on) => {
    applyRootClass(on);
    if (checkbox && checkbox.checked !== on) checkbox.checked = on;
    onChange();
  });
}

/**
 * Loads a Stage's Buildings_File, then calls `next(city)`; `city` is null when there is no loader or
 * the load fails. Without a loader `next` runs synchronously, so the start path stays synchronous.
 * Any synchronous throw inside `next` calls `onError` instead of propagating as an unhandled rejection.
 */
export function loadCityThen(
  load: ((shortName: string) => Promise<BuildingsFile | null>) | undefined,
  shortName: string,
  next: (city: BuildingsFile | null) => void,
  onError?: () => void,
): void {
  const safeNext = (city: BuildingsFile | null): void => {
    try { next(city); } catch { onError?.(); }
  };
  if (!load) return safeNext(null);
  load(shortName).then(safeNext, () => safeNext(null));
}

/** Runs `fn` after the next two frames, so a panel change is on screen first; at once without a scheduler. */
export function afterPaint(sched: { request(cb: () => void): unknown } | undefined, fn: () => void): void {
  if (!sched) return fn();
  sched.request(() => { sched.request(fn); });
}
