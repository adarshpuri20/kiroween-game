import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");
const TEXT = "\u00a9 OpenStreetMap contributors";

describe("OpenStreetMap attribution (README and in-game label)", () => {
  it("README credits OSM and names the ODbL building data cache", () => {
    const readme = readFileSync(resolve(root, "README.md"), "utf8");
    expect(readme).toContain(TEXT);
    expect(readme).toContain("ODbL");
    expect(readme).toContain("maze/presets/");
    expect(readme).toContain("gaslamp.buildings.json");
    expect(readme).toMatch(/building and park/i);
  });

  it("the in-game label is visible text above the 3D canvas, not hidden", () => {
    const html = readFileSync(resolve(root, "game/index.html"), "utf8");
    const css = readFileSync(resolve(root, "game/styles.css"), "utf8");
    const tag = /<p id="attribution"([^>]*)>\s*\u00a9 OpenStreetMap contributors\s*<\/p>/.exec(html);
    expect(tag).not.toBeNull();
    expect(tag![1]).not.toMatch(/hidden|aria-hidden/);
    const rule = /\.attribution\s*\{([^}]*)\}/.exec(css);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/position:\s*absolute/);
    expect(rule![1]).toMatch(/z-index:\s*2/);
    expect(rule![1]).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });
});
