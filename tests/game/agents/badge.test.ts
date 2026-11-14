// @vitest-environment happy-dom
// monster-agents task 8.1: Agents badge element, contrast and HUD layout.
import { describe, expect, it } from "vitest";
import { badgeView } from "../../../game/agents/badge-model";
import { createBadge } from "../../../game/agents/badge";
import { badgeRect, hudRects, rectsOverlap } from "../../../game/render/layout";
import { contrastRatio, palette } from "../../../game/render/palette";

describe("agents badge element", () => {
  it("shows MCP text, green class and accessible name", () => {
    const b = createBadge(document);
    b.update(badgeView({ urlSet: true, sources: ["server", "server"] }));
    expect(b.element.id).toBe("agents-badge");
    expect(b.element.textContent).toBe("Agents: MCP");
    expect(b.element.classList.contains("agents-badge--green")).toBe(true);
    expect(b.element.getAttribute("aria-label")).toContain("Agents: MCP");
    expect(b.element.hasAttribute("role")).toBe(false);
  });

  it("shows local text and amber class", () => {
    const b = createBadge(document);
    b.update(badgeView({ urlSet: true, sources: ["server", "local"] }));
    expect(b.element.textContent).toBe("Agents: local");
    expect(b.element.classList.contains("agents-badge--amber")).toBe(true);
    expect(b.element.classList.contains("agents-badge--green")).toBe(false);
    expect(b.element.getAttribute("aria-label")).toContain("Agents: local");
  });

  it("is not inside #live-region once placed in the stage", () => {
    document.body.innerHTML = '<div class="stage"><div id="live-region" role="status"></div></div>';
    const b = createBadge(document);
    document.querySelector(".stage")!.appendChild(b.element);
    expect(b.element.closest("#live-region")).toBeNull();
  });
});

describe("badge colours and layout", () => {
  it("keeps text contrast at least 4.5:1 on both backgrounds", () => {
    expect(contrastRatio(palette.badgeText, palette.badgeGreen)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.badgeText, palette.badgeAmber)).toBeGreaterThanOrEqual(4.5);
  });

  const viewports = [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 1080, height: 1729 },
  ];
  for (const vp of viewports) {
    it(`is fully visible and overlaps no HUD item at ${vp.width}x${vp.height}`, () => {
      const r = badgeRect(vp);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(vp.width);
      expect(r.y + r.height).toBeLessThanOrEqual(vp.height);
      for (const [name, rect] of Object.entries(hudRects(vp))) {
        expect(rectsOverlap(r, rect), name).toBe(false);
      }
    });
  }
});
