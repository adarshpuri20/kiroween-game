// characters-feel-world task 5.8 (Requirement 33.1, 33.3, 26.1): start-screen key art loader with fallback, and the
// text contrast over the real art pixels behind the panel. Measured from assets-src/theme/start-keyart_1904.png with
// the CSS scrim of styles.css (`.panel.has-keyart`) composited on top.
// **Validates: Requirements 33.1, 33.3, 26.1**
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { contrastRatio } from "../../../game/render/palette";
import {
  keyArtUrlFromGlob, loadStartKeyArt, START_KEYART_CLASS, START_KEYART_SCRIM_ALPHA, START_KEYART_SCRIM_RGB, START_KEYART_URL,
  type KeyArtImage, type KeyArtPanel,
} from "../../../game/ui/start-keyart";
import { decodePng } from "../../support/png-decode";

const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
] as const;

function fakePanel(): KeyArtPanel & { classes: Set<string>; vars: Map<string, string> } {
  const classes = new Set<string>();
  const vars = new Map<string, string>();
  return {
    classes, vars,
    classList: { add: (n: string) => classes.add(n) },
    style: { setProperty: (n: string, v: string) => vars.set(n, v) },
  };
}

describe("start key art loader", () => {
  it("the glob helper returns the first string url or null", () => {
    expect(keyArtUrlFromGlob({})).toBeNull();
    expect(keyArtUrlFromGlob({ a: 5, b: "" })).toBeNull();
    expect(keyArtUrlFromGlob({ b: "/x/b.png", a: "/x/a.png" })).toBe("/x/a.png");
  });

  it("an ordered list prefers the web copy, falls through to later entries, and gives null when none is a string", () => {
    expect(keyArtUrlFromGlob([{ "/w.webp": "/w.webp" }, { "/p.png": "/p.png" }])).toBe("/w.webp");
    expect(keyArtUrlFromGlob([{}, { "/p.png": "/p.png" }])).toBe("/p.png");
    expect(keyArtUrlFromGlob([{ a: 1 }, {}])).toBeNull();
    expect(keyArtUrlFromGlob([])).toBeNull();
  });

  it("the web copy exists under 300,000 bytes, the original PNG is still present, and the glob finds the web copy", () => {
    const web = join(process.cwd(), "game", "assets", "start-keyart.webp");
    expect(existsSync(web)).toBe(true);
    expect(statSync(web).size).toBeLessThan(300_000);
    expect(existsSync(join(process.cwd(), "assets-src", "theme", "start-keyart_1904.png"))).toBe(true);
    expect(START_KEYART_URL).toBeTruthy();
    expect(START_KEYART_URL).toContain("start-keyart");
    expect(START_KEYART_URL).not.toContain("1904");
  });

  it("load error logs nothing", () => {
    const spies = (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    const panel = fakePanel();
    let img!: KeyArtImage;
    loadStartKeyArt(panel, () => (img = { onload: null, onerror: null, src: "" }), "/a.webp");
    (img.onerror as unknown as () => void)();
    expect(spies.every((s) => s.mock.calls.length === 0)).toBe(true);
    spies.forEach((s) => s.mockRestore());
  });

  // **Property 2: Key-art URL selection**
  // **Validates: Requirements 4.3, 4.4**
  it("Property 2: the first string URL in preferred order wins, null when there is none", () => {
    const value = fc.oneof(fc.string({ minLength: 1 }), fc.constant(""), fc.integer(), fc.constant(null), fc.constant(undefined));
    const globResult = fc.dictionary(fc.string({ minLength: 1, maxLength: 6 }), value, { maxKeys: 4 });
    fc.assert(fc.property(fc.array(globResult, { maxLength: 4 }), (list) => {
      let expected: string | null = null;
      outer: for (const one of list) {
        for (const k of Object.keys(one).sort()) {
          const v = one[k];
          if (typeof v === "string" && v.length > 0) { expected = v; break outer; }
        }
      }
      expect(keyArtUrlFromGlob(list)).toBe(expected);
    }));
  });

  it("missing file: no image is created, the panel is untouched", () => {
    const panel = fakePanel();
    let made = 0;
    expect(loadStartKeyArt(panel, () => { made++; return { onload: null, onerror: null, src: "" }; }, null)).toBe(false);
    expect(made).toBe(0);
    expect(panel.classes.size).toBe(0);
    expect(panel.vars.size).toBe(0);
  });

  it("no panel: nothing happens", () => {
    expect(loadStartKeyArt(null, () => ({ onload: null, onerror: null, src: "" }), "/a.png")).toBe(false);
  });

  it("load error: the panel keeps its current look and nothing throws", () => {
    const panel = fakePanel();
    let img!: KeyArtImage;
    expect(loadStartKeyArt(panel, () => (img = { onload: null, onerror: null, src: "" }), "/a.png")).toBe(true);
    expect(img.src).toBe("/a.png");
    expect(() => (img.onerror as unknown as () => void)()).not.toThrow();
    expect(panel.classes.size).toBe(0);
    expect(panel.vars.size).toBe(0);
  });

  it("image creation that throws is caught", () => {
    const panel = fakePanel();
    expect(loadStartKeyArt(panel, () => { throw new Error("no Image"); }, "/a.png")).toBe(false);
    expect(panel.classes.size).toBe(0);
  });

  it("load success: the class and the css variable are set only after onload", () => {
    const panel = fakePanel();
    let img!: KeyArtImage;
    loadStartKeyArt(panel, () => (img = { onload: null, onerror: null, src: "" }), "/a.png");
    expect(panel.classes.size).toBe(0);
    (img.onload as unknown as () => void)();
    expect(panel.classes.has(START_KEYART_CLASS)).toBe(true);
    expect(panel.vars.get("--start-keyart")).toBe('url("/a.png")');
  });

  it("the scrim alpha in the code is the one written in styles.css", () => {
    const css = readFileSync(join(process.cwd(), "game", "styles.css"), "utf8");
    const [r, g, b] = START_KEYART_SCRIM_RGB;
    expect(css).toContain(`rgba(${r}, ${g}, ${b}, ${START_KEYART_SCRIM_ALPHA})`);
    expect(css).toContain(".panel.has-keyart");
  });
});

/** Panel box (CSS px) at its largest: 60% x 70% of the stage (styles.css), centred. */
const MAX_PANEL = { w: 0.6, h: 0.7 };
const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Brightest scrimmed pixel (by luminance) of the art cropped by `background-size: cover` into a w x h panel. */
function brightestUnderPanel(w: number, h: number): string {
  const png = decodePng(new Uint8Array(readFileSync(join(process.cwd(), "assets-src", "theme", "start-keyart_1904.png"))));
  const scale = Math.max(w / png.width, h / png.height);
  const cropW = w / scale, cropH = h / scale;
  const x0 = (png.width - cropW) / 2, y0 = (png.height - cropH) / 2;
  const a = START_KEYART_SCRIM_ALPHA;
  let best = "#000000", bestLum = -1;
  for (let y = Math.floor(y0); y < Math.ceil(y0 + cropH) && y < png.height; y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x0 + cropW) && x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      const c = [0, 1, 2].map((k) => START_KEYART_SCRIM_RGB[k]! * a + png.data[i + k]! * (1 - a));
      const lum = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
      if (lum > bestLum) { bestLum = lum; best = hex(c[0]!, c[1]!, c[2]!); }
    }
  }
  return best;
}

describe("text contrast over the key art (at least 4.5:1, worst pixel under the largest panel)", () => {
  // Text colours drawn straight on the art: title (pumpkin), result lines, labels and the high score (bone).
  // Buttons and the select have their own opaque backgrounds, so the art is not behind their text.
  const TEXT = { title: "#ff9a3c", "labels, result lines, high score": "#fff3d6", error: "#ffb4a8" } as const;
  it.each(VIEWPORTS.map((v) => [`${v.width}x${v.height}`, v] as const))("%s", (_name, v) => {
    const worst = brightestUnderPanel(v.width * MAX_PANEL.w, v.height * MAX_PANEL.h);
    const lines: string[] = [];
    for (const [name, colour] of Object.entries(TEXT)) {
      const ratio = contrastRatio(colour, worst);
      lines.push(`${name} ${ratio.toFixed(2)}`);
      expect(ratio, `${name} over ${worst}`).toBeGreaterThanOrEqual(4.5);
    }
    console.log(`START KEYART CONTRAST ${v.width}x${v.height} worst pixel ${worst}: ${lines.join(" | ")}`);
  });
});
