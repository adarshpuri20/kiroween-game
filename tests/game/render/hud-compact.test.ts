// Narrow windows (Dec 1 known issue: "badge clipped below 480 px"). Below COMPACT_HUD_MAX_WIDTH the HUD stacks its
// rows instead of placing the Stage name, the frightened timer and the agents badge side by side in the middle.
// Checked here: at every compact width the HUD rows, the badge, the banner and the intro prompt are pairwise disjoint
// and inside the canvas; the hearts never run into the score rows; the map is fitted below the HUD; the media-query
// numbers in styles.css are the layout numbers; and 720 px and wider keep the original layout.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  badgeRect, castleCardRect, COMPACT_HUD, COMPACT_HUD_MAX_WIDTH, heartCapacity, hudRects, introPromptRect,
  isCompactHud, rectsOverlap, type Rect,
} from "../../../game/render/layout";
import { slabFitMargins } from "../../../game/render3d/camera";

const CSS = readFileSync(fileURLToPath(new URL("../../../game/styles.css", import.meta.url)), "utf8");

/** Declarations of `selector` inside the compact @media block. */
function compactRule(selector: string): Record<string, string> {
  const start = CSS.indexOf("@media (max-width: 719.98px)");
  if (start < 0) throw new Error("No compact media block");
  const block = CSS.slice(start);
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`${esc}\\s*\\{([^}]*)\\}`).exec(block);
  if (!m) throw new Error(`No compact rule for ${selector}`);
  const out: Record<string, string> = {};
  for (const decl of m[1]!.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
  }
  return out;
}

/** One-line banner: padding, border and a 20 px line at 1.2. */
const BANNER_HEIGHT = 6 + 6 + 2 + 2 + 20 * 1.2;
const WIDTHS = [320, 360, 390, 412, 480, 600, 719] as const;
const HEIGHT = 844;

function boxes(w: number): { name: string; rect: Rect }[] {
  const canvas = { width: w, height: HEIGHT };
  const hud = hudRects(canvas);
  const bannerW = 0.92 * w;
  return [
    { name: "score", rect: hud.score },
    { name: "highScore", rect: hud.highScore },
    { name: "lives", rect: hud.lives },
    { name: "stageName", rect: hud.stageName },
    { name: "agentsBadge", rect: badgeRect(canvas) },
    { name: "timers", rect: hud.timers },
    { name: "banner", rect: { x: (w - bannerW) / 2, y: COMPACT_HUD.BANNER_Y, width: bannerW, height: BANNER_HEIGHT } },
    { name: "introPrompt", rect: introPromptRect(canvas) },
  ];
}

describe("compact HUD (narrow windows)", () => {
  it("switches at 720 px", () => {
    expect(COMPACT_HUD_MAX_WIDTH).toBe(720);
    expect(isCompactHud({ width: 719, height: 900 })).toBe(true);
    expect(isCompactHud({ width: 720, height: 900 })).toBe(false);
  });

  for (const w of WIDTHS) {
    it(`${w} px: every HUD box is inside the canvas and none overlap`, () => {
      const list = boxes(w);
      for (const a of list) {
        expect(a.rect.x, a.name).toBeGreaterThanOrEqual(0);
        expect(a.rect.y, a.name).toBeGreaterThanOrEqual(0);
        expect(a.rect.x + a.rect.width, a.name).toBeLessThanOrEqual(w);
        expect(a.rect.y + a.rect.height, a.name).toBeLessThanOrEqual(HEIGHT);
      }
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          expect(rectsOverlap(list[i]!.rect, list[j]!.rect), `${list[i]!.name} overlaps ${list[j]!.name}`).toBe(false);
        }
      }
    });

    it(`${w} px: hearts stay inside the lives box, the castle card takes no room, the map starts below the HUD`, () => {
      const canvas = { width: w, height: HEIGHT };
      const lives = hudRects(canvas).lives;
      const n = heartCapacity(canvas);
      expect(n).toBeGreaterThanOrEqual(1);
      // Heart i is centred at w - 20 - 22 i, about 26 px wide (13 each side).
      expect(w - 20 - 22 * (n - 1) - 13).toBeGreaterThanOrEqual(lives.x);
      expect(castleCardRect(canvas).width).toBe(0);
      const prompt = introPromptRect(canvas);
      expect(slabFitMargins(canvas).top).toBeGreaterThanOrEqual(hudRects(canvas).timers.y + hudRects(canvas).timers.height);
      expect(prompt.y).toBeGreaterThanOrEqual(COMPACT_HUD.BANNER_Y + BANNER_HEIGHT);
    });
  }

  it("the CSS media block uses the layout numbers", () => {
    const badge = badgeRect({ width: 400, height: HEIGHT });
    const badgeCss = compactRule(".agents-badge");
    expect(badgeCss["left"]).toBe(`calc(50% - ${badge.width / 2}px)`);
    expect(badgeCss["top"]).toBe(`${COMPACT_HUD.BADGE_Y}px`);
    expect(compactRule(".announcer-banner")["top"]).toBe(`${COMPACT_HUD.BANNER_Y}px`);
    expect(compactRule(".announcer-banner")["max-width"]).toBe("92%");
    expect(compactRule(".intro-prompt")["top"]).toBe(`${COMPACT_HUD.INTRO_Y}px`);
    expect(compactRule(".intro-prompt")["max-width"]).toBe("80%");
    expect(compactRule("#castle-card")["display"]).toBe("none");
  });

  it("720 px and wider keep the wide layout", () => {
    const canvas = { width: 1536, height: 864 };
    expect(badgeRect(canvas)).toEqual({ x: 868, y: 38, width: 140, height: 24 });
    expect(hudRects(canvas).stageName).toEqual({ x: 648, y: 12, width: 240, height: 22 });
    expect(heartCapacity(canvas)).toBe(10);
    expect(slabFitMargins(canvas).top).toBe(84);
  });
});
