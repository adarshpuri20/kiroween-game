import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../../game/render/palette";

const css = readFileSync(new URL("../../game/styles.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../../game/index.html", import.meta.url), "utf8");
const colour = (name: string): string => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css)![1]!;

describe("panel styles", () => {
  it("uses system fonts only: no @font-face, no url() font reference, no external font links", () => {
    expect(css).not.toMatch(/@font-face/i);
    expect(css).not.toMatch(/url\(/i);
    expect(css).not.toMatch(/@import/i);
    expect(html).not.toMatch(/<link[^>]+(fonts\.googleapis|fonts\.gstatic|\.woff2?|\.ttf|\.otf)/i);
    expect(css).toMatch(/--display-font:[^;]*system-ui/);
  });

  it("keeps the attribution element and the focus rule", () => {
    expect(html).toMatch(/id="attribution"[^>]*>\s*© OpenStreetMap contributors/);
    expect(css).toMatch(/:focus-visible[^}]*outline:\s*3px solid var\(--focus\)/);
  });

  it("orders layers: GL canvas 0, #game 1, panel and attribution 2, transparent #game in 3D", () => {
    expect(css).toMatch(/\.stage > canvas:not\(#game\)\s*{[^}]*z-index:\s*0/);
    expect(css).toMatch(/#game\s*{[^}]*z-index:\s*1/);
    expect(css).toMatch(/\.panel\s*{[^}]*z-index:\s*2/);
    expect(css).toMatch(/\.attribution\s*{[^}]*z-index:\s*2/);
    expect(css).toMatch(/\.stage\.is-3d #game\s*{[^}]*background:\s*transparent/);
  });

  it("disables panel transitions under reduce-motion", () => {
    expect(css).toMatch(/\.reduce-motion button[^{]*{[^}]*transition:\s*none/);
  });

  it("keeps title, button, body text and attribution at 4.5:1 or better", () => {
    expect(contrastRatio(colour("pumpkin"), colour("panel"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("on-pumpkin"), colour("pumpkin"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("on-pumpkin"), colour("pumpkin-hot"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("bone"), colour("panel"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("bone"), colour("bg"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("error"), colour("panel"))).toBeGreaterThanOrEqual(4.5);
  });
});
