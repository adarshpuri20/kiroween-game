// Development-only frame-check hook (task 16.2). Loaded from game/main.ts by a dynamic import()
// behind `import.meta.env.DEV`, so a production build contains none of it.
// Installs `window.__frameCheck = { run, classNames }`. See docs/frame-checks.md.

import { NearestFilter, RGBAFormat, UnsignedByteType, Vector2, WebGLRenderTarget, Color } from "three";
import type { ShaderMaterial } from "three";
import { renderEmitters } from "../pipeline/selective-bloom";
import { CLASS_NAMES } from "./classes";
import { renderIdFrame } from "./id-render";
import { measureFrame, type FrameReport } from "./metrics";
import { getFrameCheckTarget } from "./target";

export type FrameCheckReport = FrameReport & { url: string; classNames: readonly string[] };

/** Elements hidden while measuring (the GL canvas stays). */
const HUD_IDS = ["game", "bubble-layer", "panel", "agents-badge", "attribution"];

function run(): FrameCheckReport {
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
  const emitTarget = (() => {
    const s = gl.getDrawingBufferSize(new Vector2());
    return new WebGLRenderTarget(s.x, s.y, {
      type: UnsignedByteType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, samples: 0,
    });
  })();
  try {
    for (const e of hud) e.style.visibility = "hidden";
    // Intro progress forced to 1: final camera pose, full building height.
    t.place();
    wall.uniforms.uRise!.value = 1;
    if (handle.roofs) handle.roofs.scale.y = 1;
    if (handle.roofsLow) handle.roofsLow.scale.y = 1;

    const w = emitTarget.width;
    const h = emitTarget.height;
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
    return { ...measureFrame(rgba, ids, emitters, w, h), url: window.location.href, classNames: CLASS_NAMES };
  } finally {
    emitTarget.dispose();
    hud.forEach((e, i) => { e.style.visibility = hudSaved[i] ?? ""; });
    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    wall.uniforms.uRise!.value = savedRise;
    if (handle.roofs) handle.roofs.scale.y = savedRoof;
    if (handle.roofsLow) handle.roofsLow.scale.y = savedRoofLow;
  }
}

declare global {
  interface Window {
    __frameCheck?: { run: () => FrameCheckReport; classNames: readonly string[] };
  }
}

window.__frameCheck = { run, classNames: CLASS_NAMES };
