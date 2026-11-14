/**
 * Pure per-tier pass list and renderer config (Requirements 1.1, 1.2, 1.3, 2.1, 2.2, 2.3).
 * `bufferRatio` lives in camera.ts and is re-exported here so pipeline code has one import.
 */
import { bufferRatio } from "../camera";
import type { QualityTier } from "./tier-selector";

export { bufferRatio };

export type PassName = "render" | "gtao" | "bloom" | "output";

/** Samples on the composer render targets in high and medium (hardware MSAA, WebGL2). */
export const COMPOSER_MSAA_SAMPLES = 4;

export type TierConfig = {
  /** Scale of the bloom render targets relative to the drawing buffer. */
  readonly bloomScale: number;
  /** True when frames go through an EffectComposer. */
  readonly usesComposer: boolean;
  /**
   * True when hardware MSAA is on: 4-sample composer targets in high and medium, the canvas
   * `antialias: true` default framebuffer in low.
   */
  readonly msaa: boolean;
};

const PASSES: Readonly<Record<QualityTier, readonly PassName[]>> = {
  high: ["render", "gtao", "bloom", "output"],
  medium: ["render", "bloom", "output"],
  low: [],
};

const CONFIGS: Readonly<Record<QualityTier, TierConfig>> = {
  high: { bloomScale: 1, usesComposer: true, msaa: true },
  medium: { bloomScale: 0.5, usesComposer: true, msaa: true },
  low: { bloomScale: 0, usesComposer: false, msaa: true },
};

/** Ordered pass names for a tier. Low renders directly and has no passes. */
export function passList(tier: QualityTier): readonly PassName[] {
  return PASSES[tier];
}

/** Renderer settings for a tier. */
export function tierConfig(tier: QualityTier): TierConfig {
  return CONFIGS[tier];
}
