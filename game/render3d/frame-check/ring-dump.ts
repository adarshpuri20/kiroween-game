// Ring dump for one FC5 sample (characters-feel-world task 15.10, part A). Development-only, pure: no three.js, no DOM.
// Answers "what is the light beside Woody?": it lists every pixel of an actor's FC5 ring region with its ID class, its
// luminance and which actor's disc or pool mask covers it, plus a summary by class and by source, each actor's projected
// body bounds and every ground light (disc, spotlight pool, nearby lamp pool) in screen pixels. It changes no FC5 value:
// the counted set is the very `ringPixels` the check uses.
// Coordinates: `x` runs right, `y` runs DOWN from the top of the frame (the ID frame buffer itself is bottom-up).
import { ACTOR_CLASSES, CLASS_ID, CLASS_NAMES, ringExcluded } from "./classes";
import type { ActorClass, ClassName } from "./classes";
import type { OwnDiscMask } from "./own-disc-mask";
import { actorName, ringPixels, ringRegion } from "./ring-sources";
import { FC5_RING_PX } from "./thresholds";

export type Box = { minX: number; maxX: number; minY: number; maxY: number };
/** A projected ground circle in screen pixels (y down). `rx` follows the metre x axis, `ry` the metre z axis. */
export type ScreenEllipse = { cx: number; cy: number; rx: number; ry: number };
export type Project = (x: number, y: number, z: number) => readonly [number, number] | null;

export type DumpLight = {
  kind: "disc" | "pool" | "lamp" | "portal" | "pad";
  /** "woody", "wolfy", ...; null for a lamp pool. */
  actor: string | null;
  /** Instance index in the ground-disc mesh. */
  index: number;
  centreM: { x: number; z: number };
  /** Metres. For a pool: the visible radius (alpha above the cut), 0 when nothing is visible. */
  radiusM: number;
  /** Null when the circle is hidden or leaves the view. */
  screen: ScreenEllipse | null;
};

export type RingDumpInput = {
  actor: ClassName;
  ids: ArrayLike<number>;
  /** Luminance of the colour frame as drawn (`luminanceFrame`). */
  lum: ArrayLike<number>;
  width: number;
  height: number;
  /** One mask per actor in ACTOR_CLASSES order. */
  masks: readonly (OwnDiscMask | null | undefined)[];
  lights: readonly DumpLight[];
  meta: { tick: number; tier: string; scenario: string; phase: string };
};

export const DUMP_COLUMNS = ["x", "y", "id", "lum", "mask", "counted"] as const;
/** How many of the brightest counted pixels the summary lists. */
export const BRIGHTEST_COUNT = 30;

export type SourceRow = { source: string; pixels: number; meanLum: number };
export type ClassRow = { class: string; pixels: number; meanLum: number; counted: number; countedMeanLum: number };

export type RingDump = {
  actor: string;
  meta: RingDumpInput["meta"] & { width: number; height: number; ringPx: number; coordinates: string };
  classNames: readonly string[];
  /** Index into `actors` of the mask code stored per pixel: -1 none, 0..4 the actor whose disc or pool covers it. */
  actors: readonly string[];
  columns: readonly string[];
  /** One row per ring-region pixel (the actor's own pixels included): x, y, id, lum, mask, counted (1 or 0). */
  pixels: number[][];
  summary: {
    regionPixels: number;
    ringPixels: number;
    ringMean: number;
    byClass: ClassRow[];
    /** Partition of the region: "counted", "excluded:<class>", "ownMask", "otherMask:<actor>". */
    bySource: SourceRow[];
    /** Counted pixels inside no mask, not excluded by class, brightest first: where the unexplained light is. */
    brightestCounted: { x: number; y: number; id: number; cls: string; lum: number; mask: number }[];
  };
  actorBounds: Record<string, (Box & { pixels: number }) | null>;
  lights: DumpLight[];
  ringBox: Box | null;
};

/** Screen bounds of each actor class' pixels (y down). Null for an actor with no pixel. */
export function actorBounds(ids: ArrayLike<number>, w: number, h: number): Record<string, (Box & { pixels: number }) | null> {
  const out: Record<string, (Box & { pixels: number }) | null> = {};
  for (const c of ACTOR_CLASSES) {
    const id = CLASS_ID[c];
    let minX = w, maxX = -1, minY = h, maxY = -1, n = 0;
    for (let row = 0; row < h; row++) {
      for (let x = 0; x < w; x++) {
        if (ids[row * w + x] !== id) continue;
        n++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        const y = h - 1 - row;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    out[actorName(c as ActorClass)] = n > 0 ? { minX, maxX, minY, maxY, pixels: n } : null;
  }
  return out;
}

/** Projects a ground circle (centre x, z, radius r at height y) to a screen ellipse, y down. Null when any needed point is not visible or r <= 0. */
export function projectEllipse(x: number, z: number, r: number, y: number, project: Project, height: number): ScreenEllipse | null {
  if (!(r > 0)) return null;
  const c = project(x, y, z), px = project(x + r, y, z), pz = project(x, y, z + r);
  if (!c || !px || !pz) return null;
  return { cx: c[0], cy: height - c[1], rx: Math.hypot(px[0] - c[0], px[1] - c[1]), ry: Math.hypot(pz[0] - c[0], pz[1] - c[1]) };
}

/** Axis-aligned bounds of an ellipse (a safe over-estimate when the ellipse is rotated). */
export function ellipseBox(e: ScreenEllipse): Box {
  const r = Math.max(e.rx, e.ry);
  return { minX: e.cx - r, maxX: e.cx + r, minY: e.cy - r, maxY: e.cy + r };
}

export const boxesTouch = (a: Box, b: Box): boolean => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

/** The box to crop for a PNG: `box` grown by `margin`, clamped to the frame. */
export function cropBox(box: Box, margin: number, w: number, h: number): Box {
  return {
    minX: Math.max(0, Math.floor(box.minX - margin)), maxX: Math.min(w - 1, Math.ceil(box.maxX + margin)),
    minY: Math.max(0, Math.floor(box.minY - margin)), maxY: Math.min(h - 1, Math.ceil(box.maxY + margin)),
  };
}

/** A fixed, distinct colour per class id for the ID crop (golden-angle hue, no random). Returns [r, g, b]. */
export function idColour(id: number): [number, number, number] {
  if (id === CLASS_ID.sky) return [0, 0, 0];
  const hue = ((id * 137.508) % 360) / 60;
  const x = 1 - Math.abs((hue % 2) - 1);
  const [r, g, b] = [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.floor(hue) % 6]!;
  const v = id % 2 === 0 ? 255 : 190;
  return [Math.round(r! * v), Math.round(g! * v), Math.round(b! * v)];
}

const mean = (sum: number, n: number): number => (n > 0 ? sum / n : 0);

export function buildRingDump(input: RingDumpInput): RingDump {
  const { actor, ids, lum, width: w, height: h, masks, meta } = input;
  const self = ACTOR_CLASSES.indexOf(actor as ActorClass);
  const region = ringRegion(actor, ids, w, h);
  const counted = new Set<number>(ringPixels(actor, ids, w, h, masks));
  const excluded = new Set<number>(ringExcluded(actor as ActorClass).map((c) => CLASS_ID[c]));
  const maskOf = (i: number): number => {
    const px = (i % w) + 0.5, row = Math.floor(i / w) + 0.5;
    if (masks[self]?.contains(px, row)) return self;
    for (let j = 0; j < masks.length; j++) if (j !== self && masks[j]?.contains(px, row)) return j;
    return -1;
  };

  const pixels: number[][] = [];
  const cls = CLASS_NAMES.map(() => ({ n: 0, sum: 0, cn: 0, csum: 0 }));
  const src = new Map<string, { n: number; sum: number }>();
  const bright: RingDump["summary"]["brightestCounted"] = [];
  let box: Box | null = null;
  for (const i of region) {
    const x = i % w, y = h - 1 - Math.floor(i / w), id = ids[i]!, l = lum[i]!, m = maskOf(i), isCounted = counted.has(i);
    pixels.push([x, y, id, Math.round(l * 10000) / 10000, m, isCounted ? 1 : 0]);
    box = box ? { minX: Math.min(box.minX, x), maxX: Math.max(box.maxX, x), minY: Math.min(box.minY, y), maxY: Math.max(box.maxY, y) } : { minX: x, maxX: x, minY: y, maxY: y };
    const c = cls[id];
    if (c) { c.n++; c.sum += l; if (isCounted) { c.cn++; c.csum += l; } }
    const key = isCounted ? "counted" : excluded.has(id) ? `excluded:${CLASS_NAMES[id]}` : m === self ? "ownMask" : m < 0 ? "unknown" : `otherMask:${actorName(ACTOR_CLASSES[m]!)}`;
    const s = src.get(key) ?? { n: 0, sum: 0 };
    s.n++; s.sum += l;
    src.set(key, s);
    if (isCounted) bright.push({ x, y, id, cls: CLASS_NAMES[id] ?? "?", lum: l, mask: m });
  }
  bright.sort((a, b) => b.lum - a.lum || a.y - b.y || a.x - b.x);
  const total = [...counted].reduce((s, i) => s + lum[i]!, 0);
  const lights = box ? input.lights.filter((l) => l.kind !== "lamp" || (l.screen !== null && boxesTouch(ellipseBox(l.screen), box!))) : [...input.lights];

  return {
    actor: actorName(actor as ActorClass),
    meta: { ...meta, width: w, height: h, ringPx: FC5_RING_PX, coordinates: "x right, y down from the top of the frame; lum is WCAG relative luminance of the drawn colour" },
    classNames: CLASS_NAMES,
    actors: ACTOR_CLASSES.map((c) => actorName(c)),
    columns: DUMP_COLUMNS,
    pixels,
    summary: {
      regionPixels: region.length,
      ringPixels: counted.size,
      ringMean: mean(total, counted.size),
      byClass: cls.map((c, id) => ({ class: CLASS_NAMES[id]!, pixels: c.n, meanLum: mean(c.sum, c.n), counted: c.cn, countedMeanLum: mean(c.csum, c.cn) }))
        .filter((r) => r.pixels > 0).sort((a, b) => b.pixels - a.pixels || a.class.localeCompare(b.class)),
      bySource: [...src].map(([source, s]) => ({ source, pixels: s.n, meanLum: mean(s.sum, s.n) })).sort((a, b) => b.pixels - a.pixels || a.source.localeCompare(b.source)),
      brightestCounted: bright.slice(0, BRIGHTEST_COUNT),
    },
    actorBounds: actorBounds(ids, w, h),
    lights,
    ringBox: box,
  };
}
