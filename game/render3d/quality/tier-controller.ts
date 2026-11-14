import { selectTier, type QualityTier } from "./tier-selector";

/** Length of the Tier_Probe in milliseconds of the injected clock. */
export const PROBE_DURATION_MS = 2000;
/** The probe stops collecting after this many samples. */
export const PROBE_MAX_SAMPLES = 512;

export type TierController = {
  readonly tier: QualityTier;
  readonly probing: boolean;
  /** Restarts the probe (no-op for an override). */
  onRoundStart(): void;
  /** Feeds one frame render cost in ms and returns the current tier. */
  onFrame(costMs: number): QualityTier;
};

/**
 * Tier_Probe state machine. With an override the tier is fixed and never probes.
 * Without one the tier is "high" while probing; once nowMs() - start >= 2000 the tier is
 * selectTier(samples) and stays fixed until the next onRoundStart. The clock is injected.
 */
export function createTierController(opts: {
  override: QualityTier | null;
  nowMs: () => number;
}): TierController {
  const { override, nowMs } = opts;
  const samples = new Float64Array(PROBE_MAX_SAMPLES);
  let count = 0;
  let startMs = 0;
  let started = false;
  let probing = override === null;
  let tier: QualityTier = override ?? "high";

  const begin = (): void => {
    count = 0;
    startMs = nowMs();
    started = true;
    probing = true;
    tier = "high";
  };

  return {
    get tier() {
      return tier;
    },
    get probing() {
      return probing;
    },
    onRoundStart() {
      if (override === null) begin();
    },
    onFrame(costMs: number): QualityTier {
      if (override !== null || !probing) return tier;
      if (!started) begin();
      if (count < PROBE_MAX_SAMPLES) samples[count++] = costMs;
      if (nowMs() - startMs >= PROBE_DURATION_MS) {
        tier = selectTier(Array.from(samples.subarray(0, count)));
        probing = false;
      }
      return tier;
    },
  };
}
