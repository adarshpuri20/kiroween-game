// Selective_Bloom pass (design.md, "Selective_Bloom"; Requirements 4.1 to 4.6).
// Renders only the BLOOM and OCCLUDER layers (occluders black) into a half-float target,
// blurs it with an UnrealBloomPass (threshold 0), then adds it onto the read buffer.
// Everything changed for the bloom render is restored in `finally`, also when render throws.
//
// BLOOM_STRENGTH and BLOOM_RADIUS: the design names the constants but gives no numbers;
// these are starting values for task 6.x to tune against the eye and disc colour (Req 4.4).

import {
  AdditiveBlending,
  Color,
  HalfFloatType,
  RGBAFormat,
  ShaderMaterial,
  UniformsUtils,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { CopyShader } from "three/examples/jsm/shaders/CopyShader.js";
import { BLOOM, OCCLUDER } from "./layers";
import type { MaterialSwap } from "./material-swap";

export const BLOOM_STRENGTH = 0.45;
export const BLOOM_RADIUS = 0.4;
export const BLOOM_THRESHOLD = 0;

export type SelectiveBloomOptions = {
  scene: Scene;
  camera: PerspectiveCamera;
  size: Vector2;
  scale: 1 | 0.5;
  swap: MaterialSwap;
};

/** CPU model of the additive blend onto a display-referred pixel, clamped to `ceiling`. */
export function additiveBlendClamped(base: number, add: number, ceiling = 1): number {
  return Math.min(ceiling, base + add);
}

// Same vertex shader and uniforms as CopyShader; alpha forced to 1 so the additive blend
// (SRC_ALPHA, ONE) adds the full colour whatever alpha the emitters left in the target.
const BLEND_FRAGMENT = /* glsl */ `
  uniform float opacity;
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    vec4 texel = texture2D( tDiffuse, vUv );
    gl_FragColor = vec4( opacity * texel.rgb, 1.0 );
  }`;

/**
 * Renders the Bloom_Set (layers BLOOM | OCCLUDER, occluders black, no fog or background) into
 * `target`, then restores every renderer, scene and camera setting it changed. Also used by the
 * development-only frame-check hook to read the emitter frame before the blur.
 */
export function renderEmitters(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  swap: MaterialSwap,
  target: WebGLRenderTarget,
  clearColour: Color,
): void {
  const savedMask = camera.layers.mask;
  const savedBackground = scene.background;
  const savedFog = scene.fog;
  const savedTarget = renderer.getRenderTarget();
  const savedAutoClear = renderer.autoClear;
  const savedAlpha = renderer.getClearAlpha();
  renderer.getClearColor(clearColour);
  const savedR = clearColour.r;
  const savedG = clearColour.g;
  const savedB = clearColour.b;

  try {
    camera.layers.mask = BLOOM | OCCLUDER;
    swap.apply();
    scene.background = null;
    scene.fog = null;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
  } finally {
    swap.restore();
    scene.background = savedBackground;
    scene.fog = savedFog;
    camera.layers.mask = savedMask;
    renderer.setClearColor(clearColour.setRGB(savedR, savedG, savedB), savedAlpha);
    renderer.setRenderTarget(savedTarget);
    renderer.autoClear = savedAutoClear;
  }
}

export class SelectiveBloomPass extends Pass {
  readonly bloomTarget: WebGLRenderTarget;
  readonly bloom: UnrealBloomPass;
  readonly blendMaterial: ShaderMaterial;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  private readonly swap: MaterialSwap;
  private readonly scale: 1 | 0.5;
  private readonly quad: FullScreenQuad;
  private readonly clearColour = new Color();

  constructor(opts: SelectiveBloomOptions) {
    super();
    this.scene = opts.scene;
    this.camera = opts.camera;
    this.swap = opts.swap;
    this.scale = opts.scale;
    this.needsSwap = false;
    const w = Math.max(1, Math.round(opts.size.x * opts.scale));
    const h = Math.max(1, Math.round(opts.size.y * opts.scale));
    this.bloomTarget = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      format: RGBAFormat,
      samples: 0,
    });
    this.bloom = new UnrealBloomPass(new Vector2(w, h), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
    this.blendMaterial = new ShaderMaterial({
      uniforms: UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: BLEND_FRAGMENT,
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.blendMaterial.uniforms.tDiffuse!.value = this.bloomTarget.texture;
    this.quad = new FullScreenQuad(this.blendMaterial);
  }

  render(renderer: WebGLRenderer, _writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    const savedTarget = renderer.getRenderTarget();
    const savedAutoClear = renderer.autoClear;
    renderEmitters(renderer, this.scene, this.camera, this.swap, this.bloomTarget, this.clearColour);

    // Blur inside the bloom target (UnrealBloomPass blends its result back into its read buffer).
    this.bloom.render(renderer, this.bloomTarget, this.bloomTarget, 0, false);

    // Additive blend onto the read buffer; the composer does not swap after this pass.
    renderer.autoClear = false;
    try {
      renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
      this.quad.render(renderer);
    } finally {
      renderer.setRenderTarget(savedTarget);
      renderer.autoClear = savedAutoClear;
    }
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width * this.scale));
    const h = Math.max(1, Math.round(height * this.scale));
    this.bloomTarget.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  dispose(): void {
    this.bloomTarget.dispose();
    this.bloom.dispose();
    this.blendMaterial.dispose();
    this.quad.dispose();
    this.swap.dispose();
  }
}
