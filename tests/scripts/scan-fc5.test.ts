// characters-feel-world task 13.3 (Requirements 36.9 to 36.13): the pure parts of the junction scan.
// No Chrome here; the browser run is `npm run scan:fc5`.
// **Validates: Requirements 36.9, 36.10, 36.12, 36.13**
import { describe, expect, it } from "vitest";
import { parseArgs, reportName, selectJunctions } from "../../scripts/scan-fc5/args";
import { chromeArgs, chromeCandidates, findChrome } from "../../scripts/scan-fc5/chrome";
import {
  buildReport, evaluate, exitCodeFor, formatTable, MONSTERS, reduceMinima, skippedReport, TIERS, type Monster, type Sample, type Tier,
} from "../../scripts/scan-fc5/report";

const sample = (tier: Tier, monster: Monster, junction: number, ratio: number, inconclusive = false): Sample => ({
  tier, monster, junction, ratio, actorMean: 0.3, ringMean: 0.1, ringP95: 0.2, inconclusive,
});
/** A passing scan: every pair has one comfortable sample. */
const allPass = (): Sample[] => TIERS.flatMap((t) => MONSTERS.map((m) => sample(t, m, 7, 4)));

describe("minimum reduction", () => {
  it("takes the lowest ratio per tier and monster and keeps its junction and numbers", () => {
    const rows = reduceMinima([sample("medium", "drac", 1, 5), { ...sample("medium", "drac", 2, 3.4), actorMean: 0.9 }, sample("medium", "drac", 3, 4)]);
    const m = rows.find((r) => r.tier === "medium" && r.monster === "drac")!;
    expect(m.ratio).toBe(3.4);
    expect(m.junction).toBe(2);
    expect(m.actorMean).toBe(0.9);
    expect(m.placements).toBe(3);
  });

  it("breaks ties by the lower junction id and ignores inconclusive samples", () => {
    const rows = reduceMinima([sample("low", "wolfy", 9, 3.5), sample("low", "wolfy", 4, 3.5), sample("low", "wolfy", 1, 0.1, true)]);
    const m = rows.find((r) => r.tier === "low" && r.monster === "wolfy")!;
    expect(m.junction).toBe(4);
    expect(m.measured).toBe(2);
    expect(m.placements).toBe(3);
  });

  it("always returns one row per tier and monster, in order, and a pair with no measurement does not pass", () => {
    const rows = reduceMinima([]);
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ tier: "high", monster: "wolfy" });
    expect(rows.every((r) => !r.pass && r.ratio === null)).toBe(true);
  });
});

describe("phase scope (task 14.2)", () => {
  const ex = (ratio: number, label: string, tick: number): Sample => ({ ...sample("low", "franky", 1, ratio), phase: "gameOver", label, tick, counted: false });

  it("an excluded sample never sets the minimum or the result, and is listed with its label and tick", () => {
    const rows = reduceMinima([sample("low", "franky", 2, 4), ex(1.5, "game over", 3100), ex(2.0, "catch", 40)], ["low"], ["franky"]);
    const m = rows[0]!;
    expect(m.ratio).toBe(4);
    expect(m.pass).toBe(true);
    expect(m.excluded).toBe(2);
    expect(m.excludedLowest).toMatchObject({ ratio: 1.5, label: "game over", tick: 3100 });
    const line = formatTable(rows).split("\n")[2]!;
    expect(line).toContain("2, lowest 1.50 game over @3100");
  });

  it("a counted playing dip still fails, and a pair with only excluded samples does not pass", () => {
    const dip = reduceMinima([{ ...sample("low", "franky", 2, 2.4), phase: "playing", label: "playing", tick: 80, counted: true }, ex(5, "catch", 1)], ["low"], ["franky"])[0]!;
    expect(dip.pass).toBe(false);
    expect(reduceMinima([ex(5, "catch", 1)], ["low"], ["franky"])[0]!.pass).toBe(false);
  });
});

describe("pass rule", () => {
  it("passes at exactly 3.0 and fails below it", () => {
    const at = (r: number) => evaluate(reduceMinima([...allPass().filter((s) => !(s.tier === "high" && s.monster === "drac")), sample("high", "drac", 1, r)]));
    expect(at(3.0).pass).toBe(true);
    expect(at(2.99).pass).toBe(false);
    expect(at(2.99).failures).toEqual(["high drac"]);
  });

  it("holds Wolfy to 3.1", () => {
    const at = (r: number) => evaluate(reduceMinima([...allPass().filter((s) => !(s.tier === "low" && s.monster === "wolfy")), sample("low", "wolfy", 1, r)]));
    expect(at(3.1).pass).toBe(true);
    expect(at(3.05).pass).toBe(false);
  });

  it("maps the result to an exit code", () => {
    expect(exitCodeFor(true)).toBe(0);
    expect(exitCodeFor(false)).toBe(1);
    expect(buildReport({ viewport: { width: 1080, height: 1729, dpr: 1 }, overrides: {}, junctions: 1, stride: 1, seconds: 0 }, allPass()).status).toBe("pass");
  });
});

describe("report formatting", () => {
  it("prints a header, a rule and one row per pair with the junction and numbers", () => {
    const text = formatTable(reduceMinima([sample("medium", "mummie", 42, 2.5)]));
    const lines = text.split("\n");
    expect(lines).toHaveLength(2 + 12);
    expect(lines[0]).toContain("min FC5");
    const row = lines.find((l) => l.startsWith("medium") && l.includes("mummie"))!;
    expect(row).toContain("2.50");
    expect(row).toContain("42");
    expect(row).toContain("0.300");
    expect(row).toContain("FAIL");
  });

  it("limits rows to the tiers and monsters that were scanned", () => {
    const rows = reduceMinima([sample("medium", "wolfy", 1, 4)], ["medium"], ["wolfy"]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.pass).toBe(true);
  });

  it("builds the skipped result without failures", () => {
    const r = skippedReport("Chrome not found", { viewport: { width: 1080, height: 1729, dpr: 1 }, overrides: {}, junctions: 0, stride: 1, seconds: 0 });
    expect(r).toMatchObject({ status: "skipped", failures: [], minima: [] });
    expect(exitCodeFor(r.status !== "fail")).toBe(0);
  });
});

describe("Chrome path selection", () => {
  it("puts CHROME_PATH first and ignores an empty one", () => {
    expect(chromeCandidates("linux", { CHROME_PATH: "/opt/chrome" })[0]).toBe("/opt/chrome");
    expect(chromeCandidates("linux", { CHROME_PATH: "  " })[0]).toBe("/usr/bin/google-chrome");
  });

  it("lists Windows, macOS and Linux install paths", () => {
    const win = chromeCandidates("win32", { PROGRAMFILES: "C:\\PF" });
    expect(win.some((p) => p.endsWith("chrome.exe") && p.includes("PF"))).toBe(true);
    expect(chromeCandidates("darwin", {}).some((p) => p.includes("Google Chrome.app"))).toBe(true);
    expect(chromeCandidates("linux", {})).toContain("/usr/bin/chromium");
  });

  it("returns the first existing path, using the injected exists", () => {
    const seen: string[] = [];
    const found = findChrome({ CHROME_PATH: "/a" }, "linux", (p) => { seen.push(p); return p === "/usr/bin/chromium"; });
    expect(found).toBe("/usr/bin/chromium");
    expect(seen[0]).toBe("/a");
  });

  it("returns null when nothing exists (the scan then skips)", () => {
    expect(findChrome({}, "linux", () => false)).toBeNull();
  });

  it("uses software rendering unless gpu is asked for", () => {
    expect(chromeArgs(9, "/p", 1080, 1729, false)).toContain("--use-angle=swiftshader");
    expect(chromeArgs(9, "/p", 1080, 1729, true)).not.toContain("--use-angle=swiftshader");
  });
});

describe("options", () => {
  it("defaults to the full gate", () => {
    expect(parseArgs([])).toMatchObject({ stride: 1, limit: 0, gpu: false });
    expect(parseArgs([]).tiers).toEqual(["high", "medium", "low"]);
  });

  it("reads overrides and rejects typos", () => {
    const o = parseArgs(["--blob-scale-medium=1.3", "--stride=4", "--tier=medium", "--monster=wolfy,drac", "--gpu"]);
    expect(o).toMatchObject({ stride: 4, gpu: true, tiers: ["medium"], monsters: ["wolfy", "drac"], blobScale: { medium: 1.3 } });
    expect(() => parseArgs(["--blob-scale-mediun=1.3"])).toThrow();
    expect(() => parseArgs(["--stride=0"])).toThrow();
    expect(() => parseArgs(["--bogus"])).toThrow();
  });

  it("selects junctions by stride and limit, and names reports by override", () => {
    expect(selectJunctions([1, 2, 3, 4, 5, 6, 7], 3, 0)).toEqual([1, 4, 7]);
    expect(selectJunctions([1, 2, 3, 4, 5], 1, 2)).toEqual([1, 2]);
    expect(reportName(parseArgs([]))).toBe("fc5-scan.json");
    expect(reportName(parseArgs(["--blob-scale-medium=1.3"]))).toBe("fc5-scan-blob-medium-1.3.json");
  });
});
