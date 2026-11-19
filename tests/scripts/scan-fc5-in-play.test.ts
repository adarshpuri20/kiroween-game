// characters-feel-world task 14.3 (design F6.7, Requirements 37.10, 37.11): --mode and --scenario parsing, in-play minimum
// reduction (Property 47), exit code and table. No Chrome.
// **Validates: Requirements 37.8, 37.9, 37.10, 37.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseArgs, reportName, runsInPlay, runsJunction, scanParts } from "../../scripts/scan-fc5/args";
import {
  buildInPlay, buildReport, exitCodeFor, formatInPlayTable, MONSTERS, reduceInPlay, TIERS, type InPlaySample, type Monster, type Tier,
} from "../../scripts/scan-fc5/report";

const s = (tier: Tier, monster: Monster, ratio: number, tick: number, counted = true, scenario = "play"): InPlaySample => ({
  tier, monster, scenario, phase: counted ? "playing" : "gameOver", label: counted ? "playing" : "game over", tick, counted, ratio,
  actorMean: 0.3, ringMean: 0.1, ringP95: 0.2, inconclusive: false, topClasses: [], otherActorsInRing: [],
});
const META = { viewport: { width: 1080, height: 1729, dpr: 1 }, overrides: {}, junctions: 1, stride: 1, seconds: 0 };

describe("--mode and --scenario", () => {
  it("defaults to both modes and both scenarios", () => {
    const o = parseArgs([]);
    expect(o.mode).toBe("both");
    expect(o.scenarios).toEqual(["play", "corners"]);
    expect(runsJunction(o) && runsInPlay(o)).toBe(true);
  });

  it("reads each mode and a scenario list", () => {
    expect(runsJunction(parseArgs(["--mode=junction"]))).toBe(true);
    expect(runsInPlay(parseArgs(["--mode=junction"]))).toBe(false);
    const o = parseArgs(["--mode=in-play", "--scenario=corners", "--tier=low", "--gpu"]);
    expect(runsJunction(o)).toBe(false);
    expect(o).toMatchObject({ mode: "in-play", scenarios: ["corners"], tiers: ["low"], gpu: true });
    expect(parseArgs(["--scenario=play,corners,play"]).scenarios).toEqual(["play", "corners"]);
  });

  it("lists the parts per mode; the scan reloads the page before each one (task 14.5 ordering fix)", () => {
    expect(scanParts(parseArgs([]))).toEqual(["junction", "in-play"]);
    expect(scanParts(parseArgs(["--mode=junction"]))).toEqual(["junction"]);
    expect(scanParts(parseArgs(["--mode=in-play"]))).toEqual(["in-play"]);
  });

  it("throws on an unknown or empty value", () => {
    expect(() => parseArgs(["--mode=sometimes"])).toThrow();
    expect(() => parseArgs(["--mode=junction,in-play"])).toThrow();
    expect(() => parseArgs(["--mode"])).toThrow();
    expect(() => parseArgs(["--scenario=run"])).toThrow();
    expect(() => parseArgs(["--scenario="])).toThrow();
  });

  it("keeps the default report name and tags other modes", () => {
    expect(reportName(parseArgs([]))).toBe("fc5-scan.json");
    expect(reportName(parseArgs(["--mode=in-play"]))).toBe("fc5-scan-in-play.json");
  });
});

describe("reduceInPlay", () => {
  it("takes the lowest counted ratio with its phase, tick and scenario, and lists the lowest excluded one apart", () => {
    const m = reduceInPlay([s("low", "franky", 3.4, 80), s("low", "franky", 2.9, 120, true, "corners"), s("low", "franky", 1.5, 3100, false)], ["low"], ["franky"])[0]!;
    expect(m).toMatchObject({ ratio: 2.9, phase: "playing", tick: 120, scenario: "corners", pass: false, excluded: 1 });
    expect(m.excludedLowest).toMatchObject({ ratio: 1.5, phase: "gameOver", label: "game over", tick: 3100 });
  });

  it("breaks a tie by the lower tick", () => {
    const m = reduceInPlay([s("low", "drac", 3.5, 300), s("low", "drac", 3.5, 60), s("low", "drac", 3.5, 120)], ["low"], ["drac"])[0]!;
    expect(m.tick).toBe(60);
  });

  it("does not pass an empty or all-excluded pair, and holds Wolfy to 3.1", () => {
    expect(reduceInPlay([], ["low"], ["franky"])[0]!.pass).toBe(false);
    expect(reduceInPlay([s("low", "franky", 9, 5, false)], ["low"], ["franky"])[0]).toMatchObject({ pass: false, ratio: null });
    expect(reduceInPlay([s("low", "wolfy", 3.05, 5)], ["low"], ["wolfy"])[0]!.pass).toBe(false);
    expect(reduceInPlay([s("low", "wolfy", 3.1, 5)], ["low"], ["wolfy"])[0]!.pass).toBe(true);
  });

  it("returns one row per tier and monster, and prints the phase and tick of the minimum", () => {
    const rows = reduceInPlay([s("medium", "mummie", 2.5, 77)]);
    expect(rows).toHaveLength(12);
    const line = formatInPlayTable(rows).split("\n").find((l) => l.startsWith("medium") && l.includes("mummie"))!;
    expect(line).toContain("2.50");
    expect(line).toContain("playing");
    expect(line).toContain("77");
    expect(line).toContain("FAIL");
  });

  it("Property 47: an excluded sample never sets the minimum or the result; the minimum is the lowest counted ratio", () => {
    const arb = fc.array(fc.record({ r: fc.integer({ min: 0, max: 800 }), tick: fc.nat(500), counted: fc.boolean(), inc: fc.boolean() }), { maxLength: 30 });
    fc.assert(fc.property(arb, (rows) => {
      const samples = rows.map((x) => ({ ...s("low", "franky", x.r / 100, x.tick, x.counted), inconclusive: x.inc }));
      const m = reduceInPlay(samples, ["low"], ["franky"])[0]!;
      const counted = samples.filter((x) => x.counted && !x.inconclusive).map((x) => x.ratio);
      expect(m.ratio).toBe(counted.length ? Math.min(...counted) : null);
      expect(m.pass).toBe(counted.length > 0 && Math.min(...counted) >= 3.0);
      const withoutExcluded = reduceInPlay(samples.filter((x) => x.counted), ["low"], ["franky"])[0]!;
      expect({ ratio: m.ratio, tick: m.tick, pass: m.pass }).toEqual({ ratio: withoutExcluded.ratio, tick: withoutExcluded.tick, pass: withoutExcluded.pass });
    }), { numRuns: 100 });
  });
});

describe("in-play result", () => {
  const all = (ratio: number, excludedRatio?: number): InPlaySample[] => [
    ...TIERS.flatMap((t) => MONSTERS.map((m) => s(t, m, ratio, 10))),
    ...(excludedRatio === undefined ? [] : [s("low", "franky", excludedRatio, 3100, false)]),
  ];

  it("passes when every counted minimum passes, even with a very low excluded sample", () => {
    const r = buildReport(META, [], TIERS, MONSTERS, buildInPlay(all(4, 0.5)), false);
    expect(r.status).toBe("pass");
    expect(exitCodeFor(r.status === "pass")).toBe(0);
    expect(r.inPlay!.excluded).toHaveLength(1);
    expect(r.minima).toEqual([]);
  });

  it("fails on a counted minimum below its floor, and names the pair", () => {
    const r = buildReport(META, [], TIERS, MONSTERS, buildInPlay([...all(4), s("low", "franky", 2.4, 90)]), false);
    expect(r.status).toBe("fail");
    expect(r.failures).toEqual(["in-play low franky"]);
    expect(exitCodeFor(false)).toBe(1);
  });
});
