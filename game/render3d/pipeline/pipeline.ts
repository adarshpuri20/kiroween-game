// Pipeline builder (design.md, "The Pipeline per tier" and "Ambient occlusion";
// Requirements 1.1 to 1.3, 1.5, 1.6, 2.1, 2.2, 2.5, 5.1 to 5.3).
//
// Builds an EffectComposer from `passList(tier)`. Low renders directly with no composer.
//
// GTAO parameters (Task 2.3):
//   radius = 3 m (cap 4 m, Requirement 5.2)      blendIntensity = 0.85
//   distanceExponent = 1.0   falloff of the occlusion with distance inside the radius. 1 is
//                            linear, so the darkening fades out evenly before the 3 m edge.
//   thickness        = 2.0   assumed thickness of occluders. Thin lamp posts and actor bodies
//                            would otherwise cast a dark halo on the asphalt behind them.
//   scale            = 1.0   no extra contrast: the bake already carries the static AO and the
//                            Environment_Value_Band (0.01 to 0.12) must stay intact.
// These are analytical starting values chosen against the band and the 3 m radius. They are
// not yet checked on a GPU. The visual check (AO banding, halos, Actor_Disc colour at 2 m)
// is a manual check recorded by Claude, and may change them.

import { HalfFloatType, RGBAFormat, WebGLRenderTarget } from "three";
import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { Vector2 } from "three";
import type { DirectionalLight } from "three";
import { applyShadowTier, markShadowDirty } from "../shadow/shadow-rig";
import { SHADOW_MAX_HEIGHT_M, shadowConfig, type SlabBox } from "../shadow/shadow-config";
import { COMPOSER_MSAA_SAMPLES, bufferRatio, passList, tierConfig } from "../quality/pass-list";
import type { PassName } from "../quality/pass-list";
import type { QualityTier } from "../quality/tier-selector";
import { AO } from "./layers";
import { layeredPass } from "./layered-pass";
import type { MaterialSwap } from "./material-swap";
import { SelectiveBloomPass } from "./selective-bloom";
import { GradeOutputPass } from "./grade-pass";

/** Grade strength at High and Medium. Low has no grade. */
export const GRADE_STRENGTH = 1;

export const GTAO_RADIUS = 3;
export const GTAO_MAX_RADIUS = 4;
export const GTAO_BLEND_INTENSITY = 0.85;
export const GTAO_DISTANCE_EXPONENT = 1;
export const GTAO_THICKNESS = 2;
export const GTAO_SCALE = 1;
/** Consecutive failed frames before the low tier is requested (design.md, Error Handling). */
export const MAX_CONSECUTIVE_FAILURES = 3;

/** Builders for each pass. Tests replace them with stubs; the defaults build the real passes. */
export type PassFactories = {
  render: (scene: Scene, camera: PerspectiveCamera) => Pass;
  gtao: (scene: Scene, camera: PerspectiveCamera, w: number, h: number) => Pass;
  bloom: (scale: 1 | 0.5) => Pass;
  output: () => Pass;
};

export type PipelineOptions = {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  tier: QualityTier;
  swap: MaterialSwap;
  /** Called once when 3 frames in a row fail. The owner then builds a low pipeline. */
  onRequestLow?: () => void;
  /**
   * Receives the single warning on a construction failure. The caller passes `console.warn`
   * (tests/source-scan.test.ts forbids a direct `console.` call in /game outside main.ts).
   */
  warn?: (message: string, error: unknown) => void;
  factories?: Partial<PassFactories>;
  /**
   * The key light and slab box. When present, the pipeline applies the tier's shadow configuration and
   * requests one shadow-map draw per frame at High and Medium. When absent, shadows stay off.
   */
  shadow?: { light: DirectionalLight; slab: SlabBox };
};

/** Applies the shadow configuration for `tier` (flags only). Without a shadow option shadows are off. */
function applyShadows(o: PipelineOptions, tier: QualityTier): void {
  if (!o.shadow) {
    o.renderer.shadowMap.enabled = false;
    return;
  }
  applyShadowTier(o.renderer, o.shadow.light, shadowConfig(o.shadow.slab, SHADOW_MAX_HEIGHT_M, tier));
}

export interface PipelineHandle {
  /** Tier actually in use. "low" when construction failed. */
  readonly tier: QualityTier;
  /** True when a higher tier was requested but construction failed. */
  readonly fellBack: boolean;
  readonly composer: EffectComposer | null;
  readonly passes: readonly Pass[];
  readonly passNames: readonly PassName[];
  readonly consecutiveFailures: number;
  /** True when the grade pass draws the vignette itself, so the caller must not draw the vignette quad. */
  readonly vignetteFolded?: boolean;
  render(deltaTime?: number): void;
  /** `dpr` is the raw device pixel ratio; the buffer ratio is `bufferRatio(dpr)`. */
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  dispose(): void;
}

function defaultFactories(o: PipelineOptions): PassFactories {
  return {
    render: (scene, camera) => new RenderPass(scene, camera),
    gtao: (scene, camera, w, h) => {
      const pass = new GTAOPass(scene, camera, w, h);
      pass.updateGtaoMaterial({
        radius: GTAO_RADIUS,
        distanceExponent: GTAO_DISTANCE_EXPONENT,
        thickness: GTAO_THICKNESS,
        scale: GTAO_SCALE,
      });
      pass.blendIntensity = GTAO_BLEND_INTENSITY;
      return layeredPass(pass, camera, AO);
    },
    bloom: (scale) =>
      new SelectiveBloomPass({
        scene: o.scene,
        camera: o.camera,
        size: o.renderer.getSize(new Vector2()),
        scale,
        swap: o.swap,
      }),
    output: () => new GradeOutputPass(GRADE_STRENGTH, o.warn),
  };
}

function lowHandle(o: PipelineOptions, fellBack: boolean): PipelineHandle {
  try {
    applyShadows(o, "low");
  } catch {
    o.renderer.shadowMap.enabled = false;
  }
  return {
    tier: "low",
    fellBack,
    composer: null,
    passes: [],
    passNames: [],
    consecutiveFailures: 0,
    render: () => o.renderer.render(o.scene, o.camera),
    resize: () => {}, // the renderer owner sizes the canvas directly in low
    dispose: () => {},
  };
}

function buildPass(name: PassName, f: PassFactories, o: PipelineOptions, w: number, h: number): Pass {
  switch (name) {
    case "render":
      return f.render(o.scene, o.camera);
    case "gtao":
      return f.gtao(o.scene, o.camera, w, h);
    case "bloom":
      return f.bloom(tierConfig(o.tier).bloomScale === 0.5 ? 0.5 : 1);
    case "output":
      return f.output();
  }
}

/** Build the pipeline for a tier. Never throws: a failure warns once and returns a low handle. */
export function createPipeline(opts: PipelineOptions): PipelineHandle {
  if (opts.tier === "low") return lowHandle(opts, false);
  const built: Pass[] = [];
  let target: WebGLRenderTarget | null = null;
  let composer: EffectComposer | null = null;
  try {
    if (!opts.renderer.capabilities.isWebGL2) throw new Error("WebGL2 is not available");
    applyShadows(opts, opts.tier); // a throw here (allocation failure) falls back to low below
    const factories: PassFactories = { ...defaultFactories(opts), ...opts.factories };
    const size = opts.renderer.getSize(new Vector2());
    const ratio = opts.renderer.getPixelRatio();
    target = new WebGLRenderTarget(size.x * ratio, size.y * ratio, {
      type: HalfFloatType,
      format: RGBAFormat,
      samples: COMPOSER_MSAA_SAMPLES, // hardware MSAA replaces SMAA (WebGL2 is checked above)
    });
    composer = new EffectComposer(opts.renderer, target);
    const names = passList(opts.tier);
    for (const name of names) {
      const pass = buildPass(name, factories, opts, size.x * ratio, size.y * ratio);
      built.push(pass);
      composer.addPass(pass);
    }
    return wrap(opts, composer, built, names);
  } catch (err) {
    for (const pass of built) safeDispose(pass);
    try {
      composer?.dispose();
      if (!composer) target?.dispose();
    } catch {
      /* nothing more to free */
    }
    opts.warn?.("Pipeline construction failed, using the low tier:", err);
    return lowHandle(opts, true);
  }
}

function safeDispose(pass: Pass): void {
  try {
    pass.dispose();
  } catch {
    /* ignore a pass that cannot dispose */
  }
}

function wrap(
  o: PipelineOptions,
  composer: EffectComposer,
  passes: readonly Pass[],
  names: readonly PassName[],
): PipelineHandle {
  let failures = 0;
  let requested = false;
  let disposed = false;
  let shadowDrawn = false;
  return {
    tier: o.tier,
    fellBack: false,
    composer,
    passes,
    passNames: names,
    get consecutiveFailures() {
      return failures;
    },
    get vignetteFolded() {
      return passes.some((p) => p instanceof GradeOutputPass && p.active);
    },
    render(deltaTime?: number) {
      if (disposed) return;
      try {
        if (o.shadow) markShadowDirty(o.renderer); // once per frame; the first scene render draws the map
        composer.render(deltaTime);
        failures = 0;
        shadowDrawn = true;
      } catch (err) {
        failures++;
        o.renderer.setRenderTarget(null);
        if (o.shadow && !shadowDrawn && !requested) {
          // First-draw failure with shadows on: fall back to the low handle with one warning.
          requested = true;
          o.warn?.("Shadow map first draw failed, using the low tier:", err);
          o.onRequestLow?.();
          return;
        }
        if (failures >= MAX_CONSECUTIVE_FAILURES && !requested) {
          requested = true;
          o.onRequestLow?.();
        }
      }
    },
    resize(cssWidth, cssHeight, dpr) {
      if (disposed) return;
      composer.setPixelRatio(bufferRatio(dpr));
      composer.setSize(cssWidth, cssHeight);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const pass of passes) safeDispose(pass);
      composer.dispose();
    },
  };
}
