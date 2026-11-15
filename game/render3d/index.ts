// Lazy chunk entry: the only module the loader imports. Everything that uses Three.js hangs off this.
export { createRenderer3D } from "./gl-renderer";
export { loadCityFile } from "./city/loader";
export type { Renderer3D, Renderer3DOptions, RenderStats } from "./gl-renderer";
