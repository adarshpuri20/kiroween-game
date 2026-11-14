// Shared stubs for the pipeline tests: a renderer without WebGL and recording passes.
import { PerspectiveCamera, Scene } from "three";
import type { WebGLRenderer } from "three";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { PassFactories, PipelineOptions } from "../../../../game/render3d/pipeline/pipeline";
import { MaterialSwap } from "../../../../game/render3d/pipeline/material-swap";

export class StubPass extends Pass {
  sizes: Array<[number, number]> = [];
  disposed = 0;
  renders = 0;
  throwOnRender = false;
  constructor(readonly label: string) {
    super();
  }
  setSize(w: number, h: number): void {
    this.sizes.push([w, h]);
  }
  render(): void {
    this.renders++;
    if (this.throwOnRender) throw new Error(`${this.label} failed`);
  }
  dispose(): void {
    this.disposed++;
  }
}

export function makeStubRenderer(isWebGL2 = true) {
  const state = { ratio: 1, directRenders: 0 };
  const stub = {
    capabilities: { isWebGL2 },
    shadowMap: { enabled: true },
    getPixelRatio: () => state.ratio,
    getSize: (v: { width: number; height: number; x: number; y: number; set: (a: number, b: number) => void }) => {
      v.set(1536, 864);
      (v as { width: number }).width = 1536;
      (v as { height: number }).height = 864;
      return v;
    },
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    render: () => {
      state.directRenders++;
    },
  };
  return { state, renderer: stub as unknown as WebGLRenderer };
}

export function makeOptions(
  tier: PipelineOptions["tier"],
  extra: Partial<PipelineOptions> = {},
  isWebGL2 = true,
) {
  const { renderer, state } = makeStubRenderer(isWebGL2);
  const made: Record<string, StubPass> = {};
  const make = (name: string) => () => (made[name] = new StubPass(name));
  const factories: PassFactories = {
    render: make("render"),
    gtao: make("gtao"),
    bloom: make("bloom"),
    output: make("output"),
  };
  const options: PipelineOptions = {
    renderer,
    scene: new Scene(),
    camera: new PerspectiveCamera(),
    tier,
    swap: new MaterialSwap([], { uBloomOnly: { value: 0 } }),
    factories,
    ...extra,
  };
  return { options, made, renderer, state };
}
