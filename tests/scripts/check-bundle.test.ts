import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BUNDLE_BUDGET_BYTES, checkBundle, entryNames } from "../../scripts/check-bundle";

// Feature: render-3d, bundle guard. Validates: Requirements 2.4, 2.5, 2.6, 15.6

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

describe("checkBundle", () => {
  it("passes a small bundle", () => {
    const r = checkBundle([
      { name: "index.js", bytes: enc("console.log(1);".repeat(50)), entry: true },
      { name: "three.js", bytes: enc("class WebGLRenderer{}".repeat(50)), entry: false },
    ]);
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.totalGzipBytes).toBeGreaterThan(0);
  });

  it("fails when the gzip sum is over 250 KB", () => {
    // Random bytes do not compress, so gzip size is about the input size.
    const r = checkBundle([
      { name: "index.js", bytes: enc("x"), entry: true },
      { name: "big.js", bytes: randomBytes(BUNDLE_BUDGET_BYTES + 4096), entry: false },
    ]);
    expect(r.ok).toBe(false);
    expect(r.totalGzipBytes).toBeGreaterThan(BUNDLE_BUDGET_BYTES);
    expect(r.problems.join(" ")).toContain("exceeds budget");
  });

  it("passes just under the budget", () => {
    const r = checkBundle([{ name: "a.js", bytes: randomBytes(BUNDLE_BUDGET_BYTES - 4096), entry: false }]);
    expect(r.ok).toBe(true);
  });

  it("fails when the entry chunk contains WebGLRenderer", () => {
    const r = checkBundle([{ name: "index.js", bytes: enc("a;new WebGLRenderer();"), entry: true }]);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toContain("index.js");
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
