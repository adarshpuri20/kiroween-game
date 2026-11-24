// characters-feel-world task 15.10, part A: the options and file naming of the scan's dev-only ring dump.
// No Chrome here; the browser run is `npm run scan:fc5 -- --gpu --mode=in-play --tier=high --monster=wolfy --dump-tick=3060`.
// **Validates: Requirements 37.2**
import { describe, expect, it } from "vitest";
import { dumpName, dumpScenario, parseArgs } from "../../scripts/scan-fc5/args";
import { decodeDataUrl } from "../../scripts/scan-fc5/dump";
import { dumpExpr } from "../../scripts/scan-fc5/page-script";

const DUMP = ["--gpu", "--mode=in-play", "--tier=high", "--monster=wolfy", "--dump-tick=3060"];

describe("scan options for the ring dump", () => {
  it("parses the documented command", () => {
    const o = parseArgs(DUMP);
    expect(o.dumpTick).toBe(3060);
    expect(o.dumpPng).toBe(false);
    expect(o.tiers).toEqual(["high"]);
    expect(o.monsters).toEqual(["wolfy"]);
    expect(parseArgs([...DUMP, "--dump-png"]).dumpPng).toBe(true);
  });

  it("has no dump by default", () => {
    expect(parseArgs([]).dumpTick).toBeNull();
  });

  it("rejects a dump without exactly one monster, without in-play mode, or a bad tick; --dump-png needs --dump-tick", () => {
    expect(() => parseArgs(["--mode=in-play", "--dump-tick=5"])).toThrow(/one monster/);
    expect(() => parseArgs(["--monster=wolfy", "--dump-tick=5"])).toThrow(/in-play/);
    expect(() => parseArgs(["--monster=wolfy", "--mode=in-play", "--dump-tick=x"])).toThrow(/integer/);
    expect(() => parseArgs(["--dump-png"])).toThrow(/dump-tick/);
  });

  it("reads the play scenario when selected, else the first one; names files by the tick actually dumped", () => {
    expect(dumpScenario({ scenarios: ["corners", "play"] })).toBe("play");
    expect(dumpScenario({ scenarios: ["corners"] })).toBe("corners");
    expect(dumpName("wolfy", "high", "play", 3060)).toBe("ring-dump-wolfy-high-play-t3060");
  });

  it("builds the page expression and decodes a PNG data URL", () => {
    const expr = dumpExpr("play", 3060, 1, "high", true);
    expect(expr).toContain("nearestSample(sc.ticks, 3060)");
    expect(expr).toContain('"high", "play", true');
    expect(decodeDataUrl("data:image/png;base64,AQID")).toEqual(Buffer.from([1, 2, 3]));
  });
});
