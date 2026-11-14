// Bug condition exploration (playtest-fixes task 1): the stylesheet text.
// **Validates: Requirements 2.1, 2.5, 2.7**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../../game/styles.css", import.meta.url), "utf8");

/** Body of the first rule whose selector is exactly `selector`, or null. */
function ruleBody(selector: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\}|\\*\\/)\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  return match ? (match[1] ?? "") : null;
}

describe("styles.css", () => {
  it("has a global [hidden] rule with display: none !important", () => {
    expect(css).toMatch(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
  });

  it("has no :has( selector", () => {
    expect(css).not.toContain(":has(");
  });

  it("main fills the window with 100dvh", () => {
    expect(ruleBody("main") ?? "").toContain("100dvh");
  });

  it("canvas has no aspect-ratio", () => {
    expect(ruleBody("canvas") ?? "").not.toContain("aspect-ratio");
  });

  it(".attribution is anchored bottom-right", () => {
    const body = ruleBody(".attribution") ?? "";
    expect(body).toMatch(/right:/);
    expect(body).toMatch(/bottom:/);
  });

  it("html and body use the page background for the letterbox", () => {
    expect(css).toMatch(/html,\s*body\s*\{[^}]*background:\s*var\(--bg\)/);
  });
});
