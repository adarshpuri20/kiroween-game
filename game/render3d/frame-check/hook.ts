// Development-only frame-check hook (task 16.2). Loaded from game/main.ts by a dynamic import()
// behind `import.meta.env.DEV`, so a production build contains none of it.
// Installs `window.__frameCheck = { run, classNames }`. See docs/frame-checks.md.

import { NearestFilter, RGBAFormat, UnsignedByteType, Vector2, WebGLRenderTarget, Color } from "three";
import type { ShaderMaterial } from "three";
import { renderEmitters } from "../pipeline/selective-bloom";
import { CLASS_NAMES } from "./classes";
import { ABLATIONS, renderIdFrame, type Ablation } from "./id-render";
import { detailCounts, measureFrame, type FrameReport } from "./metrics";
import { getFrameCheckTarget } from "./target";
import { liveOwnDiscMasks } from "./own-disc-live";
import { placeActorsOut, restoreActors } from "./actors-out";
import { FADE_MAX_STEP_S, updateFade } from "../scene-fade";
import type { SceneHandle } from "../scene";
import type { Vec3 } from "../world";

export type FrameCheckReport = FrameReport & {
  url: string;
  classNames: readonly string[];
  /** Junction ids used by `actorsOut` (Woody, Wolfy, Drac, Mummie, Franky). */
  actorsOutJunctions?: number[];
};

/** Elements hidden while measuring (the GL canvas stays). */
const HUD_IDS = ["game", "bubble-layer", "panel", "agents-badge", "attribution"];

/** Steps every see-through fade to its target at the placed camera, so reports are reproducible. */
function settleFades(handle: SceneHandle, camera: Vec3): void {
  const f = handle.fade;
  if (!f) return;
  const savedTime = f.lastTimeS;
  let time = savedTime ?? 0;
  for (let i = 0; i < 100; i++) {
    time += FADE_MAX_STEP_S;
    if (!updateFade(f, camera, handle.actors, time, false)) break;
  }
  f.lastTimeS = savedTime;
}

export type RunOptions = {
  ablate?: readonly Ablation[];
  /** Measure with Woody and the four monsters on separated junctions, out of the den (see actors-out.ts). */
  actorsOut?: boolean;
  /** With `actorsOut`: junction ids for [Woody, Wolfy, Drac, Mummie, Franky], instead of the picked ones (the junction scan). */
  junctions?: readonly number[];
};

/** One run per requested ablation, then one with all of them together when more than one is asked for. */
function ablationSets(ablate: readonly Ablation[]): Ablation[][] {
  const valid = ablate.filter((a, i) => ABLATIONS.includes(a) && ablate.indexOf(a) === i);
  const sets = valid.map((a) => [a]);
  if (valid.length > 1) sets.push(valid);
  return sets;
}

function run(options: RunOptions = {}): FrameCheckReport {
  const t = getFrameCheckTarget();
  if (!t) throw new Error("frame-check: no 3D renderer is active (start a round with WebGL on)");
  const { gl, camera, handle } = t;
  const hud = HUD_IDS.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => e !== null);
  const hudSaved = hud.map((e) => e.style.visibility);
  const savedPos = camera.position.clone();
  const savedQuat = camera.quaternion.clone();
  const wall = handle.materials.wall as ShaderMaterial;
  const savedRise = wall.uniforms.uRise!.value as number;
  const savedRoof = handle.roofs?.scale.y ?? 1;
  const savedRoofLow = handle.roofsLow?.scale.y ?? 1;
  const savedRoofDetail = handle.roofDetail?.scale.y ?? 1;
  const emitTarget = (() => {
    const s = gl.getDrawingBufferSize(new Vector2());
    return new WebGLRenderTarget(s.x, s.y, {
      type: UnsignedByteType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, samples: 0,
    });
  })();
  let placed: number[] | null = null;
  try {
    if (options.actorsOut) placed = placeActorsOut(t, options.junctions);
    for (const e of hud) e.style.visibility = "hidden";
    // Intro progress forced to 1: final camera pose, full building height.
    t.place();
    wall.uniforms.uRise!.value = 1;
    if (handle.roofs) handle.roofs.scale.y = 1;
    if (handle.roofsLow) handle.roofsLow.scale.y = 1;
    if (handle.roofDetail) handle.roofDetail.scale.y = 1;

    const w = emitTarget.width;
    const h = emitTarget.height;
    settleFades(handle, camera.position);
    // 1. Colour frame: read the drawing buffer in the same task as the render.
    t.render();
    gl.setRenderTarget(null);
    const rgba = new Uint8Array(w * h * 4);
    gl.getContext().readPixels(0, 0, w, h, gl.getContext().RGBA, gl.getContext().UNSIGNED_BYTE, rgba);
    // 2. ID frame, 3. emitter frame (Bloom_Set before the blur).
    const ids = renderIdFrame(t, w, h);
    renderEmitters(gl, handle.scene, camera, t.swap, emitTarget, new Color());
    const emitters = new Uint8Array(w * h * 4);
    gl.readRenderTargetPixels(emitTarget, 0, 0, w, h, emitters);
    // F4 marking counts come from an ID frame without the lamp pools (task 10.3, H1).
    const report = measureFrame(rgba, ids, emitters, w, h, renderIdFrame(t, w, h, ["pools"]), liveOwnDiscMasks(handle.discs, camera, w, h));
    const sets = ablationSets(options.ablate ?? []);
    if (sets.length > 0) {
      report.f4.ablations = sets.map((set) => ({
        name: set.join("+"),
        ...detailCounts(renderIdFrame(t, w, h, set), w, h),
      }));
    }
    return { ...report, url: window.location.href, classNames: CLASS_NAMES, ...(placed ? { actorsOutJunctions: placed } : {}) };
  } finally {
    if (placed) restoreActors(t);
    emitTarget.dispose();
    hud.forEach((e, i) => { e.style.visibility = hudSaved[i] ?? ""; });
    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    wall.uniforms.uRise!.value = savedRise;
    if (handle.roofs) handle.roofs.scale.y = savedRoof;
    if (handle.roofsLow) handle.roofsLow.scale.y = savedRoofLow;
    if (handle.roofDetail) handle.roofDetail.scale.y = savedRoofDetail;
  }
}

declare global {
  interface Window {
    __frameCheck?: { run: (options?: RunOptions) => FrameCheckReport; classNames: readonly string[] };
  }
}

window.__frameCheck = { run, classNames: CLASS_NAMES };
