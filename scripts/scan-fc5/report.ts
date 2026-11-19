// Pure parts of the junction scan (characters-feel-world task 13.3, design.md F5.3, Requirements 36.9, 36.10, 36.13):
// minimum reduction, the pass rule and the console table. No I/O here, so the default test suite covers it.

export const TIERS = ["high", "medium", "low"] as const;
export const MONSTERS = ["wolfy", "drac", "mummie", "franky"] as const;
export type Tier = (typeof TIERS)[number];
export type Monster = (typeof MONSTERS)[number];

/** FC5 threshold for every monster, and the higher floor for Wolfy. */
export const FC5_FLOOR = 3.0;
export const WOLFY_FLOOR = 3.1;

/** One placement: one monster at one junction at one tier, as measured by the real frame check. */
export type Sample = {
  tier: Tier;
  monster: Monster;
  junction: number;
  ratio: number;
  actorMean: number;
  ringMean: number;
  ringP95: number;
  /** The frame check could not measure it (too few actor or ring pixels). Not counted in the minimum. */
  inconclusive: boolean;
  /**
   * Phase, label and tick of the drawn state, and whether the FC5 pass test counts it (`FC5_COUNTED_PHASES`, Requirement 37.8).
   * Absent or `counted: true` counts. A `counted: false` sample is reported but never sets the minimum or the result.
   */
  phase?: string;
  label?: string;
  tick?: number;
  counted?: boolean;
};

/** The lowest excluded sample of a pair: shown next to the minimum, never part of it. */
export type ExcludedLowest = { ratio: number; label: string; tick: number | null; junction: number };

export type Minimum = {
  tier: Tier;
  monster: Monster;
  /** Junctions placed / measured (conclusive). */
  placements: number;
  measured: number;
  junction: number | null;
  ratio: number | null;
  actorMean: number | null;
  ringMean: number | null;
  ringP95: number | null;
  floor: number;
  pass: boolean;
  /** Samples left out by the phase rule ("outside Requirement 3 criterion 1 (playing state)"), and the lowest of them. */
  excluded: number;
  excludedLowest: ExcludedLowest | null;
};

export const floorFor = (monster: Monster): number => (monster === "wolfy" ? WOLFY_FLOOR : FC5_FLOOR);

/** Lowest conclusive ratio per tier and monster; a tie goes to the lower junction id. Always one row per pair. */
export function reduceMinima(
  samples: readonly Sample[],
  tiers: readonly Tier[] = TIERS,
  monsters: readonly Monster[] = MONSTERS,
): Minimum[] {
  const rows: Minimum[] = [];
  for (const tier of tiers) {
    for (const monster of monsters) {
      const all = samples.filter((s) => s.tier === tier && s.monster === monster);
      const out = all.filter((s) => s.counted === false);
      const mine = all.filter((s) => s.counted !== false);
      const ok = mine.filter((s) => !s.inconclusive && Number.isFinite(s.ratio));
      let low: Sample | null = null;
      for (const s of out) if (!s.inconclusive && Number.isFinite(s.ratio) && (low === null || s.ratio < low.ratio)) low = s;
      let best: Sample | null = null;
      for (const s of ok) if (best === null || s.ratio < best.ratio || (s.ratio === best.ratio && s.junction < best.junction)) best = s;
      const floor = floorFor(monster);
      rows.push({
        tier, monster, placements: mine.length, measured: ok.length,
        junction: best?.junction ?? null, ratio: best?.ratio ?? null,
        actorMean: best?.actorMean ?? null, ringMean: best?.ringMean ?? null, ringP95: best?.ringP95 ?? null,
        floor,
        // A pair with nothing measured is not a pass: the scan must have measured something.
        pass: best !== null && best.ratio >= floor,
        excluded: out.length,
        excludedLowest: low === null ? null : { ratio: low.ratio, label: low.label ?? low.phase ?? "excluded", tick: low.tick ?? null, junction: low.junction },
      });
    }
  }
  return rows;
}

/** The gate: every minimum passes. `failures` lists the failing tier and monster pairs. */
export function evaluate(minima: readonly Minimum[]): { pass: boolean; failures: string[] } {
  const failures = minima.filter((m) => !m.pass).map((m) => `${m.tier} ${m.monster}`);
  return { pass: failures.length === 0, failures };
}

/** Exit code: 0 on pass or skipped, 1 on fail. */
export const exitCodeFor = (pass: boolean): 0 | 1 => (pass ? 0 : 1);

const num = (v: number | null, digits: number): string => (v === null ? "-" : v.toFixed(digits));

/** Console table, one row per tier and monster, tiers in order. */
export function formatTable(minima: readonly Minimum[]): string {
  const head = ["tier", "monster", "min FC5", "floor", "junction", "actorMean", "ringMean", "ringP95", "n", "result", "excluded (Req 3.1)"];
  const excl = (m: Minimum): string => {
    if (m.excluded === 0) return "0";
    const l = m.excludedLowest;
    return l === null ? String(m.excluded) : `${m.excluded}, lowest ${l.ratio.toFixed(2)} ${l.label}${l.tick === null ? "" : ` @${l.tick}`}`;
  };
  const body = minima.map((m) => [
    m.tier, m.monster, num(m.ratio, 2), m.floor.toFixed(1), m.junction === null ? "-" : String(m.junction),
    num(m.actorMean, 3), num(m.ringMean, 3), num(m.ringP95, 3), `${m.measured}/${m.placements}`, m.pass ? "pass" : "FAIL", excl(m),
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i]!.length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join("  ").trimEnd();
  return [line(head), line(widths.map((w) => "-".repeat(w))), ...body.map(line)].join("\n");
}

// ---- In-play scan (task 14.3, design.md F6.7, Requirements 37.10, 37.11) ----

/** One monster of one in-play sample. `counted` follows the real phase (`FC5_COUNTED_PHASES`). */
export type InPlaySample = {
  tier: Tier;
  monster: Monster;
  scenario: string;
  phase: string;
  label: string;
  tick: number;
  counted: boolean;
  ratio: number;
  actorMean: number;
  ringMean: number;
  ringP95: number;
  inconclusive: boolean;
  /** The three largest `byClass` rows of the ring. */
  topClasses: { source: string; pixels: number; share: number; meanLum?: number }[];
  otherActorsInRing: string[];
  byEffect?: { source: string; pixels: number; share: number }[];
  ratioWithout?: { tension: number; deathLook: number };
};

export type InPlayLowest = { ratio: number; phase: string; label: string; tick: number; scenario: string };

export type InPlayMinimum = {
  tier: Tier;
  monster: Monster;
  /** Counted samples / measured (conclusive) ones. */
  counted: number;
  measured: number;
  ratio: number | null;
  phase: string | null;
  tick: number | null;
  scenario: string | null;
  floor: number;
  pass: boolean;
  excluded: number;
  excludedLowest: InPlayLowest | null;
};

const usable = (s: InPlaySample): boolean => !s.inconclusive && Number.isFinite(s.ratio);
/** Lower ratio first, then lower tick, then scenario name: a fixed order, so a tie never depends on input order. */
const lowerFirst = (a: InPlaySample, b: InPlaySample): number => a.ratio - b.ratio || a.tick - b.tick || a.scenario.localeCompare(b.scenario);

/**
 * Per tier and monster: the lowest counted ratio with its phase, tick and scenario, and apart from it the lowest excluded one.
 * An excluded sample never sets the minimum or the result; a pair with nothing counted and measured does not pass.
 */
export function reduceInPlay(samples: readonly InPlaySample[], tiers: readonly Tier[] = TIERS, monsters: readonly Monster[] = MONSTERS): InPlayMinimum[] {
  const rows: InPlayMinimum[] = [];
  for (const tier of tiers) {
    for (const monster of monsters) {
      const all = samples.filter((s) => s.tier === tier && s.monster === monster);
      const counted = all.filter((s) => s.counted);
      const ok = counted.filter(usable).sort(lowerFirst);
      const out = all.filter((s) => !s.counted && usable(s)).sort(lowerFirst);
      const best = ok[0] ?? null;
      const low = out[0] ?? null;
      const floor = floorFor(monster);
      rows.push({
        tier, monster, counted: counted.length, measured: ok.length,
        ratio: best?.ratio ?? null, phase: best?.phase ?? null, tick: best?.tick ?? null, scenario: best?.scenario ?? null,
        floor, pass: best !== null && best.ratio >= floor,
        excluded: all.length - counted.length,
        excludedLowest: low === null ? null : { ratio: low.ratio, phase: low.phase, label: low.label, tick: low.tick, scenario: low.scenario },
      });
    }
  }
  return rows;
}

/** Every excluded sample with its phase and tick, lowest ratio first. */
export const excludedSamples = (samples: readonly InPlaySample[]): InPlaySample[] =>
  samples.filter((s) => !s.counted).sort((a, b) => lowerFirst(a, b) || a.tier.localeCompare(b.tier) || a.monster.localeCompare(b.monster));

export function evaluateInPlay(minima: readonly InPlayMinimum[]): { pass: boolean; failures: string[] } {
  const failures = minima.filter((m) => !m.pass).map((m) => `in-play ${m.tier} ${m.monster}`);
  return { pass: failures.length === 0, failures };
}

/** Console table of the in-play minima: counted minimum with phase, tick and scenario, and the lowest excluded sample with its phase. */
export function formatInPlayTable(minima: readonly InPlayMinimum[]): string {
  const head = ["tier", "monster", "min FC5", "floor", "phase", "tick", "scenario", "n", "result", "excluded (Req 3.1)"];
  const excl = (m: InPlayMinimum): string => {
    const l = m.excludedLowest;
    return m.excluded === 0 ? "0" : l === null ? String(m.excluded) : `${m.excluded}, lowest ${l.ratio.toFixed(2)} ${l.label} @${l.tick}`;
  };
  const body = minima.map((m) => [
    m.tier, m.monster, num(m.ratio, 2), m.floor.toFixed(1), m.phase ?? "-", m.tick === null ? "-" : String(m.tick), m.scenario ?? "-",
    `${m.measured}/${m.counted}`, m.pass ? "pass" : "FAIL", excl(m),
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i]!.length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join("  ").trimEnd();
  return [line(head), line(widths.map((w) => "-".repeat(w))), ...body.map(line)].join("\n");
}

export type InPlayReport = { minima: InPlayMinimum[]; excluded: InPlaySample[]; samples: InPlaySample[] };

export function buildInPlay(samples: readonly InPlaySample[], tiers: readonly Tier[] = TIERS, monsters: readonly Monster[] = MONSTERS): InPlayReport {
  return { minima: reduceInPlay(samples, tiers, monsters), excluded: excludedSamples(samples), samples: [...samples] };
}

export type ReportMeta = {
  commit?: string;
  viewport: { width: number; height: number; dpr: number };
  overrides: Record<string, number>;
  junctions: number;
  stride: number;
  seconds: number;
};

export type ScanReport = ReportMeta & {
  status: "pass" | "fail" | "skipped";
  reason?: string;
  failures: string[];
  minima: Minimum[];
  samples: Sample[];
  /** Present when the in-play mode ran (Requirement 37.10). The junction fields above are then empty if the mode was in-play only. */
  inPlay?: InPlayReport;
};

/**
 * The scan report. `junction: false` (mode in-play) leaves the junction minima out of the result; `inPlay` adds the in-play part,
 * whose counted minima join the pass test (excluded samples never do).
 */
export function buildReport(
  meta: ReportMeta,
  samples: readonly Sample[],
  tiers: readonly Tier[] = TIERS,
  monsters: readonly Monster[] = MONSTERS,
  inPlay?: InPlayReport,
  junction = true,
): ScanReport {
  const minima = junction ? reduceMinima(samples, tiers, monsters) : [];
  const j = evaluate(minima);
  const p = inPlay ? evaluateInPlay(inPlay.minima) : { pass: true, failures: [] as string[] };
  const pass = j.pass && p.pass;
  return { ...meta, status: pass ? "pass" : "fail", failures: [...j.failures, ...p.failures], minima, samples: [...samples], ...(inPlay ? { inPlay } : {}) };
}

/** The result when Chrome is missing (Requirement 36.12): not a failure. */
export function skippedReport(reason: string, meta: ReportMeta): ScanReport {
  return { ...meta, status: "skipped", reason, failures: [], minima: [], samples: [] };
}
