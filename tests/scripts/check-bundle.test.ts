import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkBundle, entryNames, exitCodeFor } from "../../scripts/check-bundle";

// Feature: visual-gothic-tracking, bundle report. Validates: Requirements 1.1, 1.2, 1.3, 1.4

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

describe("checkBundle", () => {
  it("reports a small bundle with per-chunk sizes and a total", () => {
    const r = checkBundle([
      { name: "index.js", bytes: enc("console.log(1);".repeat(50)), entry: true },
      { name: "three.js", bytes: enc("class WebGLRenderer{}".repeat(50)), entry: false },
    ]);
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.files.map((f) => f.name)).toEqual(["index.js", "three.js"]);
    expect(r.totalGzipBytes).toBe(r.files.reduce((s, f) => s + f.gzipBytes, 0));
    expect(exitCodeFor(r)).toBe(0);
  });

  it("exits 0 for a very large chunk set (no size cap)", () => {
    const r = checkBundle([
      { name: "index.js", bytes: enc("x"), entry: true },
      { name: "big.js", bytes: randomBytes(2 * 1024 * 1024), entry: false },
    ]);
    expect(r.totalGzipBytes).toBeGreaterThan(1024 * 1024);
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
    expect(exitCodeFor(r)).toBe(0);
  });

  it("fails with a non-zero exit when the entry chunk contains WebGLRenderer", () => {
    const r = checkBundle([{ name: "index.js", bytes: enc("a;new WebGLRenderer();"), entry: true }]);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toContain("index.js");
    expect(exitCodeFor(r)).not.toBe(0);
  });

  it("allows WebGLRenderer in a non-entry chunk", () => {
    const r = checkBundle([{ name: "three.js", bytes: enc("new WebGLRenderer()"), entry: false }]);
    expect(r.ok).toBe(true);
  });

  it("finds entry chunk names in index.html", () => {
    const html = '<script type="module" crossorigin src="/assets/index-abc.js"></script>';
    expect([...entryNames(html)]).toEqual(["index-abc.js"]);
  });
});
