// characters-feel-world task 7.9 (Requirement 26, P3 checklist items 1 and 2).
// Part 1: HUD element boxes are pairwise disjoint at 1536x864 and 1920x1080.
//   Method: the HUD rows and the agents badge come from the real layout data (`hudRects`, `badgeRect` in
//   game/render/layout.ts). The announcer banner, the settings/result panel and the attribution label are HTML; there
//   is no DOM in the unit environment, so their boxes are computed from the rules read out of game/styles.css (the
//   file is parsed here, so a CSS change changes the boxes). The respawn text and the countdown number are canvas
//   text; their boxes come from the overlay code (`drawRespawn`: dark band at height/2 - 60, 120 high; text centred,
//   bold 64 px; `drawCountdown`: centred, bold 120 px).
//   Worst case is used for every box that depends on content (the panel at its max-width and max-height; the banner
//   at half the stage width, one line). Only things that can be on screen together are checked together.
// Part 2: the edible colours are used by no other pickup-sized element, and Wolfy's fur stays 8 deg from pumpkin.
// **Validates: Requirements 26.1, 26.2, 26.3**
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ANNOUNCER_LINES } from "../../../game/audio/announcer";
import {
  badgeRect, castleCardRect, CASTLE_CARD_BOX, hudRects, introPromptRect, rectsOverlap, type Rect } from "../../../game/render/layout";
import { FACE_EDGES, faceCardRect } from "../../../game/ui/face-pop/face-pop-placement";
import { MONSTER_TAGLINES } from "../../../game/render3d/castle/intro-prompt";
import { palette } from "../../../game/render/palette";
import { GASLAMP_PALETTE } from "../../../game/render3d/city/palette";
import { DRAC_SET } from "../../../game/render3d/characters/drac";
import { FRANKY_SET } from "../../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../../game/render3d/characters/mummie";
import type { CharSet } from "../../../game/render3d/characters/parts";
import { RIM_COLOUR } from "../../../game/render3d/characters/rim";
import { TINT_COLOURS } from "../../../game/render3d/characters/rig";
import { WOLFY, WOLFY_COLOURS } from "../../../game/render3d/characters/wolfy";
import { WOODY, WOODY_COLOURS } from "../../../game/render3d/characters/woody";
import {
  DRAC_DISC_COLOUR, FRANKY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR, MONSTER_DISC_COLOURS, MUMMIE_DISC_COLOUR,
  WOLFY_DISC_COLOUR, WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import { spotlightColour } from "../../../game/render3d/spotlight-model";
import {
  PUMPKIN_BODY_COLOUR, PUMPKIN_FACE_COLOUR, PUMPKIN_STEM_COLOUR,
} from "../../../game/render3d/pumpkin-geometry";

const CSS = readFileSync(fileURLToPath(new URL("../../../game/styles.css", import.meta.url)), "utf8");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): Record<string, string> {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, "m").exec(CSS);
  if (!m) throw new Error(`No CSS rule for ${selector}`);
  const out: Record<string, string> = {};
  for (const decl of m[1]!.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
  }
  return out;
}

const px = (v: string | undefined): number => {
  if (!v || !v.endsWith("px")) throw new Error(`Not a px value: ${String(v)}`);
  return parseFloat(v);
};
const pct = (v: string | undefined): number => {
  if (!v || !v.endsWith("%")) throw new Error(`Not a % value: ${String(v)}`);
  return parseFloat(v) / 100;
};

type Named = { name: string; rect: Rect };
const centred = (w: number, h: number, boxW: number, boxH: number, cy = h / 2): Rect => ({
  x: w / 2 - boxW / 2, y: cy - boxH / 2, width: boxW, height: boxH,
});

/** One line of banner text: padding 6 + 6, border 2 + 2, 1.25rem (20 px) font at line height 1.2. */
const BANNER_HEIGHT = 6 + 6 + 2 + 2 + 20 * 1.2;
/** "Respawning in N" is at most 15 characters at bold 64 px; 0.65 em per character covers a wide sans-serif. */
const RESPAWN_TEXT = { width: 15 * 64 * 0.65, height: 64 };
const ATTRIBUTION = { width: 15 * 14 * 0.65 + 100, height: 20 };

function elements(w: number, h: number) {
  const hud = hudRects({ width: w, height: h });
  const bannerCss = rule(".announcer-banner");
  const panelCss = rule(".panel");
  const attrCss = rule(".attribution");
  // `left: 50%` with no right edge leaves half the stage width for the shrink-to-fit banner.
  const bannerMaxW = Math.min(pct(bannerCss["max-width"]) * w, w - pct(bannerCss["left"]) * w) ;
  const rows: Named[] = [
    { name: "score", rect: hud.score },
    { name: "highScore", rect: hud.highScore },
    { name: "stageName", rect: hud.stageName },
    { name: "timers", rect: hud.timers },
    { name: "lives", rect: hud.lives },
    { name: "agentsBadge", rect: badgeRect({ width: w, height: h }) },
  ];
  const banner: Named = {
    name: "announcerBanner",
    rect: { x: w / 2 - bannerMaxW / 2, y: px(bannerCss["top"]), width: bannerMaxW, height: BANNER_HEIGHT },
  };
  const panel: Named = {
    name: "panel",
    rect: centred(w, h, pct(panelCss["max-width"]) * w, pct(panelCss["max-height"]) * h),
  };
  const attribution: Named = {
    name: "attribution",
    rect: {
      x: w - px(attrCss["right"]) - ATTRIBUTION.width, y: h - px(attrCss["bottom"]) - ATTRIBUTION.height,
      width: ATTRIBUTION.width, height: ATTRIBUTION.height,
    },
  };
  const respawnText: Named = { name: "respawnText", rect: centred(w, h, RESPAWN_TEXT.width, RESPAWN_TEXT.height) };
  const respawnBand: Named = { name: "respawnBand", rect: { x: 0, y: h / 2 - 60, width: w, height: 120 } };
  const countdown: Named = { name: "countdownNumber", rect: centred(w, h, 120, 120) };
  return { rows, banner, panel, attribution, respawnText, respawnBand, countdown };
}

function scenes(w: number, h: number): Record<string, Named[]> {
  const e = elements(w, h);
  const play = [...e.rows, e.banner, e.attribution];
  return {
    playing: play,
    countdown: [...play, e.countdown],
    "deathBeat text": [...play, e.respawnText],
    "deathBeat band": [...play, e.respawnBand],
    // Menu, paused-with-settings and result panel: HUD rows may still be drawn, and a banner line may be up.
    "panel (settings, menu, result)": [...e.rows, e.banner, e.panel, e.attribution],
  };
}

describe("introduction prompt layout (task 2.7)", () => {
  for (const [w, h] of [[1536, 864], [1920, 1080]] as const) {
    it(`${w}x${h}: the prompt box is clear of the HUD rows, the banner, the respawn text and every face card edge`, () => {
      const e = elements(w, h);
      const box = introPromptRect({ width: w, height: h });
      const others: Named[] = [
        ...e.rows, e.banner, e.attribution, e.respawnText, e.respawnBand, e.countdown,
        ...FACE_EDGES.map((edge) => ({ name: `faceCard ${edge}`, rect: faceCardRect(edge, { width: w, height: h }) })),
      ];
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(w);
      expect(box.y + box.height).toBeLessThanOrEqual(h);
      for (const o of others) expect(rectsOverlap(box, o.rect), `prompt overlaps ${o.name}`).toBe(false);
    });
  }

  it("the CSS prompt box is the introPromptRect rectangle", () => {
    const css = rule(".intro-prompt");
    const r = introPromptRect({ width: 1536, height: 864 });
    expect(css["left"]).toBe("50%");
    expect(px(css["top"])).toBe(r.y);
    expect(px(css["height"])).toBe(r.height);
    expect(pct(css["max-width"]) * 1536).toBe(r.width);
  });

  it("the longest tagline fits one line inside the box", () => {
    const widest = Math.max(...Object.values(MONSTER_TAGLINES).map((l) => l.length)) * 16 * 0.75 + 36;
    expect(widest).toBeLessThanOrEqual(0.4 * 1536);
  });
});

describe("castle key-art card layout (Gate H finding 2)", () => {
  // Landscape and portrait stage sizes, including the portrait frame-check size where the card covered the lives.
  const SIZES = [[1280, 720], [1536, 864], [1920, 1080], [1080, 1785]] as const;
  for (const [w, h] of SIZES) {
    it(`${w}x${h}: the card is inside the stage and clear of every HUD element, the prompt, the banner and the face cards`, () => {
      const canvas = { width: w, height: h };
      const card = castleCardRect(canvas);
      const e = elements(w, h);
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(w);
      expect(card.y + card.height).toBeLessThanOrEqual(h);
      // Face cards are only placed where they clear the HUD rows (placeCard), so only those edges can be in play.
      const hudRows = e.rows.map((r) => r.rect);
      const faceEdges = FACE_EDGES
        .map((edge) => ({ name: `faceCard ${edge}`, rect: faceCardRect(edge, canvas) }))
        .filter((f) => !hudRows.some((r) => rectsOverlap(f.rect, r)));
      const others: Named[] = [
        ...e.rows, e.banner, e.attribution, e.countdown, e.respawnText,
        { name: "introPrompt", rect: introPromptRect(canvas) },
        ...faceEdges,
      ];
      for (const o of others) expect(rectsOverlap(card, o.rect), `card overlaps ${o.name}`).toBe(false);
    });
  }

  it("the card CSS is built from the same box numbers", () => {
    const b = CASTLE_CARD_BOX;
    expect(castleCardRect({ width: 1000, height: 800 })).toEqual({ x: b.left, y: b.top, width: 120, height: 120 });
    expect(castleCardRect({ width: 760, height: 800 }).width).toBe(b.minSide);
    expect(castleCardRect({ width: 400, height: 800 }).width).toBe(0); // compact layout: the card is hidden
    expect(castleCardRect({ width: 3000, height: 800 }).width).toBe(b.maxSide);
    // It sits below the score rows and left of the centred stage name.
    const hud = hudRects({ width: 1536, height: 864 });
    expect(b.top).toBeGreaterThanOrEqual(hud.highScore.y + hud.highScore.height);
  });
});

describe("HUD layout (P3 item 1)", () => {
  for (const [w, h] of [[1536, 864], [1920, 1080]] as const) {
    describe(`${w}x${h}`, () => {
      for (const [scene, list] of Object.entries(scenes(w, h))) {
        it(`${scene}: element boxes are pairwise disjoint and inside the canvas`, () => {
          for (const a of list) {
            expect(a.rect.x, a.name).toBeGreaterThanOrEqual(0);
            expect(a.rect.y, a.name).toBeGreaterThanOrEqual(0);
            expect(a.rect.x + a.rect.width, a.name).toBeLessThanOrEqual(w);
            expect(a.rect.y + a.rect.height, a.name).toBeLessThanOrEqual(h);
          }
          for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
              const a = list[i]!;
              const b = list[j]!;
              expect(rectsOverlap(a.rect, b.rect), `${a.name} overlaps ${b.name}`).toBe(false);
            }
          }
        });
      }
    });
  }

  it("the CSS agents badge is the badgeRect rectangle (so the layout data is the real box)", () => {
    const css = rule(".agents-badge");
    const r = badgeRect({ width: 1536, height: 864 });
    expect(css["left"]).toBe("calc(50% + 100px)");
    expect(1536 / 2 + 100).toBe(r.x);
    expect(px(css["top"])).toBe(r.y);
    expect(px(css["width"])).toBe(r.width);
    expect(px(css["height"])).toBe(r.height);
  });

  it("every announcer line fits on one banner line (the banner box height assumes one line)", () => {
    // Widest plausible glyph: 0.75 em of a 20 px display font, plus padding and border (36 px).
    const widest = Math.max(...Object.values(ANNOUNCER_LINES).map((l) => l.length)) * 20 * 0.75 + 36;
    expect(widest).toBeLessThanOrEqual(0.5 * 1536);
  });
});

function hue(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (hh * 60 + 360) % 360;
}

describe("edible colours (P3 item 2)", () => {
  const BONE = "#fff3d6";
  const PUMPKIN = "#ff9a3c";

  const formColours = (s: CharSet): string[] =>
    [s.active, s.frightened, s.den].flatMap((f) => f.map((p) => p.colour));

  /** Every other element at pickup size or larger: actors, discs, spotlights, markings, city and UI colours. */
  const others: { source: string; colour: string }[] = [];
  const add = (source: string, colours: Iterable<string>): void => {
    for (const c of colours) others.push({ source, colour: c.toLowerCase() });
  };
  add("2D palette", Object.entries(palette).filter(([k]) => k !== "bone" && k !== "pumpkin").map(([, v]) => v));
  add("Wolfy colours", Object.values(WOLFY_COLOURS));
  add("Woody colours", Object.values(WOODY_COLOURS));
  add("actor parts", [WOLFY, WOODY, DRAC_SET, MUMMIE_SET, FRANKY_SET].flatMap(formColours));
  add("tint and rim", [...Object.values(TINT_COLOURS), RIM_COLOUR]);
  add("discs", [
    WOODY_DISC_COLOUR, WOLFY_DISC_COLOUR, DRAC_DISC_COLOUR, MUMMIE_DISC_COLOUR, FRANKY_DISC_COLOUR,
    FRIGHTENED_DISC_COLOUR, ...MONSTER_DISC_COLOURS,
  ]);
  add("spotlights", (["woody", "wolfy", "drac", "mummie", "franky"] as const).flatMap((a) =>
    (["active", "frightened", "frightenedFlash", "den"] as const).map((f) => spotlightColour(a, f))));
  add("city and markings", Object.values(GASLAMP_PALETTE));
  add("pumpkin parts", [PUMPKIN_STEM_COLOUR, PUMPKIN_FACE_COLOUR]);
  add("UI badges", [palette.badgeGreen, palette.badgeAmber]);

  it("the edible colours are the ones in the palette and the pumpkin model", () => {
    expect(palette.bone).toBe(BONE);
    expect(palette.pumpkin).toBe(PUMPKIN);
    expect(PUMPKIN_BODY_COLOUR).toBe(PUMPKIN);
    expect(others.length).toBeGreaterThan(60);
  });

  it("no other pickup-sized element uses bone white or pumpkin orange", () => {
    for (const o of others) {
      expect(o.colour, `${o.source} ${o.colour}`).not.toBe(BONE);
      expect(o.colour, `${o.source} ${o.colour}`).not.toBe(PUMPKIN);
    }
  });

  it("Wolfy's fur (#e54f00) is at least 8 degrees of hue from the pumpkin orange", () => {
    expect(WOLFY_COLOURS.fur).toBe("#e54f00");
    expect(Math.abs(hue(PUMPKIN) - hue(WOLFY_COLOURS.fur))).toBeGreaterThanOrEqual(8);
  });
});
