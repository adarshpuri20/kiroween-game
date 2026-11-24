import type { InvalidSeedError, Result } from "./errors";
import type { GeneratorOptions } from "./types";

export const GENERATOR_VERSION = "1.2.0";

export const ATTRIBUTION = "© OpenStreetMap contributors";

/** Close-junction merge distance (metres) used by the settle stage; separate from `mergeDistance`. */
export const CLOSE_JUNCTION_MERGE_M = 12;

export const MAX_SEED = 4294967295;

export const DEFAULT_OPTIONS: GeneratorOptions = Object.freeze({
  deadEndThreshold: 40,
  mergeDistance: 8,
  treatSpacing: 12,
  minJunctions: 20,
  powerUpCount: 4,
});

/** Returns a full options object: defaults overridden by any defined partial values. */
export function resolveOptions(partial?: Partial<GeneratorOptions>): GeneratorOptions {
  const p = partial ?? {};
  return {
    deadEndThreshold: p.deadEndThreshold ?? DEFAULT_OPTIONS.deadEndThreshold,
    mergeDistance: p.mergeDistance ?? DEFAULT_OPTIONS.mergeDistance,
    treatSpacing: p.treatSpacing ?? DEFAULT_OPTIONS.treatSpacing,
    minJunctions: p.minJunctions ?? DEFAULT_OPTIONS.minJunctions,
    powerUpCount: p.powerUpCount ?? DEFAULT_OPTIONS.powerUpCount,
  };
}

/** Accepts only integers from 0 to 4294967295. */
export function validateSeed(seed: unknown): Result<number, InvalidSeedError> {
  if (typeof seed === "number" && Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED) {
    return { ok: true, value: seed };
  }
  return { ok: false, error: { kind: "invalid-seed", received: seed } };
}
