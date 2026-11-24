// Dev-only Gait_Viewer (task 15.8.1, Requirements 38.28 to 38.36): the browser edge. main.ts loads this module by a
// dynamic import() behind `import.meta.env.DEV`, so a production build contains none of it.
// Open `/?debug=gait&actor=<woody|wolfy|drac|mummie|franky>` on the dev server. See controls.ts for the flags and keys.
import { ACESFilmicToneMapping, PerspectiveCamera, SRGBColorSpace, WebGLRenderer } from "three";
import { bufferRatio, FOV_DEG } from "../camera";
import { loadFaceAtlas } from "../characters/faces/face-atlas";
import { FACE_URLS } from "../characters/faces/face-assets";
import { setFaceAtlas } from "../characters/faces/face-quads";
import { setActorTier } from "../characters/tier-boost";
import { installDevLook } from "../dev-look";
import { MaterialSwap } from "../pipeline/material-swap";
import { createPipeline, type PipelineHandle } from "../pipeline/pipeline";
import { parseQualityOverride } from "../quality/quality-override";
import {
  applyKey, GAIT_VIEWER_MARKER, GAIT_VIEWER_TITLE, HELP_LINE, parseOptions, statusLine, type ViewerOptions,
} from "./controls";
import { buildViewerScene, placeViewerCamera, stepViewer } from "./viewer-scene";

const OVERLAY_STYLE =
  "position:fixed;left:0;right:0;padding:6px 10px;font:14px/1.3 system-ui,sans-serif;color:#f4f0ff;" +
  "background:rgba(11,4,32,0.78);z-index:2147483001;pointer-events:none;";

function mountOverlay(doc: Document): { root: HTMLDivElement; canvas: HTMLCanvasElement; status: HTMLDivElement } {
  const root = doc.createElement("div");
  root.id = GAIT_VIEWER_MARKER;
  root.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:#0e0620;";
  const canvas = doc.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
  const status = doc.createElement("div");
  status.style.cssText = `${OVERLAY_STYLE}top:0;`;
  const help = doc.createElement("div");
  help.textContent = HELP_LINE;
  help.style.cssText = `${OVERLAY_STYLE}bottom:0;`;
  root.append(canvas, status, help);
  doc.body.append(root);
  return { root, canvas, status };
}

/** Starts the viewer from `location.search`. Never throws: without WebGL it prints one line instead. */
export function startGaitViewer(search: string): void {
  const doc = document;
  doc.title = GAIT_VIEWER_TITLE;
  const { root, canvas, status } = mountOverlay(doc);
  let options: ViewerOptions = parseOptions(search);
  let gl: WebGLRenderer;
  try {
    gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    status.textContent = `${GAIT_VIEWER_TITLE}: WebGL is not available in this browser.`;
    return;
  }
  gl.autoClear = false;
  gl.toneMapping = ACESFilmicToneMapping;
  gl.outputColorSpace = SRGBColorSpace;
  const v = buildViewerScene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 1, 4000);
  const swap = new MaterialSwap([], { uBloomOnly: { value: 0 } });
  const tier = parseQualityOverride(search) ?? "high";
  // The tier boost reads the monsters' outline materials and the face material, as in the game.
  const tierTarget = {
    monsters: v.rigs.slice(1),
    faces: v.faces,
  };
  installDevLook(search); // `?look=old|new` (task 15.10); the viewer is dev-only, so a static import is fine
  setActorTier(tierTarget, tier);
  let pipeline: PipelineHandle | null = null;
  let size = { width: 1, height: 1 };

  void loadFaceAtlas(FACE_URLS).then((atlas) => setFaceAtlas(v.faces, atlas), () => {});

  const resize = (): void => {
    const dpr = window.devicePixelRatio || 1;
    size = { width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) };
    gl.setPixelRatio(bufferRatio(dpr));
    gl.setSize(size.width, size.height, false);
    v.viewportCss.set(size.width, size.height);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    pipeline?.resize(size.width, size.height, dpr);
  };
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    options = applyKey(options, e.key);
  });

  let last = -1;
  const frame = (nowMs: number): void => {
    const dt = last < 0 ? 0 : (nowMs - last) / 1000;
    last = nowMs;
    stepViewer(v, dt, options);
    placeViewerCamera(v, camera, size, options);
    if (!pipeline) {
      pipeline = createPipeline({ renderer: gl, scene: v.scene, camera, tier, swap, warn: () => {} });
      pipeline.resize(size.width, size.height, window.devicePixelRatio || 1);
    }
    gl.clear();
    pipeline.render();
    status.textContent = statusLine(options, v.phase);
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
  void root;
}
