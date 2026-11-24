// Page side of the scan's `--dump-tick` (task 15.10, part A). Development-only; loaded by scripts/scan-fc5 through
// `/render3d/frame-check/ring-dump-live.ts`, never by game code. It captures the frames of one frame-check run, projects the
// ground lights with the camera that drew them, and returns the dump JSON plus optional PNG crops (as data URLs).
import { Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import { DISC_Y, POOL_PEAK_ALPHA } from "../ground-discs";
import type { GroundDiscs } from "../ground-discs";
import { ACTOR_CLASSES, CLASS_ID } from "./classes";
import type { CapturedFrames } from "./hook";
import { luminanceFrame } from "./metrics";
import { circleAt } from "./own-disc-live";
import { poolVisibleRadius } from "./own-disc-mask";
import { actorName } from "./ring-sources";
import { buildRingDump, cropBox, idColour, projectEllipse, type Box, type DumpLight, type RingDump } from "./ring-dump";

const V = new Vector3();

/** Every actor disc and spotlight pool, plus every lamp pool, projected with `camera` (y down in the result). */
export function dumpLights(discs: GroundDiscs, camera: PerspectiveCamera, w: number, h: number, actors = ACTOR_CLASSES.length): DumpLight[] {
  camera.updateMatrixWorld(true);
  const project = (x: number, y: number, z: number): [number, number] | null => {
    V.set(x, y, z).project(camera);
    if (V.z > 1 || V.z < -1) return null;
    return [(V.x * 0.5 + 0.5) * w, (V.y * 0.5 + 0.5) * h];
  };
  const out: DumpLight[] = [];
  const add = (kind: DumpLight["kind"], actor: string | null, index: number, radiusOf: (r: number) => number): void => {
    const c = circleAt(discs, index);
    const r = radiusOf(c.r);
    out.push({ kind, actor, index, centreM: { x: c.x, z: c.z }, radiusM: r, screen: projectEllipse(c.x, c.z, r, DISC_Y, project, h) });
  };
  for (let k = 0; k < actors; k++) {
    const name = actorName(ACTOR_CLASSES[k]!);
    add("disc", name, discs.base + k, (r) => r);
    const at = discs.base + discs.capacity + k;
    const inner = discs.pool.getX(at), intensity = discs.pool.getY(at);
    add("pool", name, at, (r) => poolVisibleRadius({ x: 0, z: 0, r, inner, intensity }, POOL_PEAK_ALPHA));
  }
  for (let i = 0; i < discs.lamps; i++) {
    const inner = discs.pool.getX(i), intensity = discs.pool.getY(i);
    add("lamp", null, i, (r) => poolVisibleRadius({ x: 0, z: 0, r, inner, intensity }, POOL_PEAK_ALPHA));
  }
  return out;
}

function png(canvas: HTMLCanvasElement, pixel: (x: number, y: number) => [number, number, number], box: Box): string {
  canvas.width = box.maxX - box.minX + 1;
  canvas.height = box.maxY - box.minY + 1;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let y = box.minY; y <= box.maxY; y++) {
    for (let x = box.minX; x <= box.maxX; x++) {
      const [r, g, b] = pixel(x, y);
      const o = ((y - box.minY) * canvas.width + (x - box.minX)) * 4;
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

export type DumpResult = { json: RingDump; colourPng?: string; idPng?: string; tick: number };

/** Draws sample `index` of the built scenario `name` and dumps `monster` (1..4). `wantPng` adds the colour and ID crops. */
export function dumpSample(
  scenario: { run: (i: number) => unknown; ticks: number[] }, index: number, monster: number, tier: string, scenarioName: string, wantPng: boolean,
): DumpResult {
  let frames: CapturedFrames | null = null;
  window.__frameCheckCapture = (f) => { frames = f; };
  let rows: { phase: string; tick: number }[];
  try { rows = scenario.run(index) as { phase: string; tick: number }[]; } finally { delete window.__frameCheckCapture; }
  const f = frames as CapturedFrames | null;
  if (!f) throw new Error("dump: the frame check captured no frame");
  const { rgba, ids, width: w, height: h, masks, camera, handle } = f;
  const actor = ACTOR_CLASSES[monster]!;
  const json = buildRingDump({
    actor, ids, lum: luminanceFrame(rgba, w * h), width: w, height: h, masks,
    lights: dumpLights(handle.discs, camera, w, h),
    meta: { tick: scenario.ticks[index]!, tier, scenario: scenarioName, phase: rows[0]?.phase ?? "unknown" },
  });
  const result: DumpResult = { json, tick: scenario.ticks[index]! };
  if (wantPng && json.ringBox) {
    const crop = cropBox(json.ringBox, 8, w, h);
    const canvas = document.createElement("canvas");
    // Pixel buffers are bottom-up: screen y maps to row h - 1 - y.
    result.colourPng = png(canvas, (x, y) => { const i = ((h - 1 - y) * w + x) * 4; return [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!]; }, crop);
    result.idPng = png(canvas, (x, y) => idColour(ids[(h - 1 - y) * w + x] ?? CLASS_ID.other), crop);
  }
  return result;
}

/** The sample whose tick is nearest to `tick` (the first one on a tie). -1 for an empty list. */
export function nearestSample(ticks: readonly number[], tick: number): number {
  let best = -1;
  ticks.forEach((t, i) => { if (best < 0 || Math.abs(t - tick) < Math.abs(ticks[best]! - tick)) best = i; });
  return best;
}
