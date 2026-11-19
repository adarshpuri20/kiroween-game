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
};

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
      const mine = samples.filter((s) => s.tier === tier && s.monster === monster);
      const ok = mine.filter((s) => !s.inconclusive && Number.isFinite(s.ratio));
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
  const head = ["tier", "monster", "min FC5", "floor", "junction", "actorMean", "ringMean", "ringP95", "n", "result"];
  const body = minima.map((m) => [
    m.tier, m.monster, num(m.ratio, 2), m.floor.toFixed(1), m.junction === null ? "-" : String(m.junction),
    num(m.actorMean, 3), num(m.ringMean, 3), num(m.ringP95, 3), `${m.measured}/${m.placements}`, m.pass ? "pass" : "FAIL",
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i]!.length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join("  ").trimEnd();
  return [line(head), line(widths.map((w) => "-".repeat(w))), ...body.map(line)].join("\n");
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
};

export function buildReport(
  meta: ReportMeta,
  samples: readonly Sample[],
  tiers: readonly Tier[] = TIERS,
  monsters: readonly Monster[] = MONSTERS,
): ScanReport {
  const minima = reduceMinima(samples, tiers, monsters);
  const { pass, failures } = evaluate(minima);
  return { ...meta, status: pass ? "pass" : "fail", failures, minima, samples: [...samples] };
}

/** The result when Chrome is missing (Requirement 36.12): not a failure. */
export function skippedReport(reason: string, meta: ReportMeta): ScanReport {
  return { ...meta, status: "skipped", reason, failures: [], minima: [], samples: [] };
}
