// Gait_Viewer controls (task 15.8.1, Requirements 38.28, 38.33, 38.34): URL flags and key mapping.
// **Validates: Requirements 38.28, 38.33, 38.34**
import { describe, expect, it } from "vitest";
import {
  applyKey, DEFAULT_OPTIONS, HELP_LINE, nextSlow, parseOptions, statusLine, wantsGaitViewer,
} from "../../../../game/render3d/gait-viewer/controls";

describe("URL flags", () => {
  it("recognises debug=gait only", () => {
    expect(wantsGaitViewer("?debug=gait&actor=woody")).toBe(true);
    expect(wantsGaitViewer("?debug=other")).toBe(false);
    expect(wantsGaitViewer("")).toBe(false);
  });

  it("reads every flag", () => {
    expect(parseOptions("?debug=gait&actor=drac&side=1&speed=1.1&frightened=1&reduceMotion=1&slow=0.25")).toEqual({
      actor: "drac", side: true, speed: 1.1, frightened: true, reduceMotion: true, slow: 0.25,
    });
    for (const a of ["woody", "wolfy", "drac", "mummie", "franky"]) expect(parseOptions(`?actor=${a}`).actor).toBe(a);
    expect(parseOptions("?speed=0.5").speed).toBe(0.5);
  });

  it("falls back to the defaults for bad values", () => {
    expect(parseOptions("?debug=gait&actor=nobody&speed=3&slow=0&side=yes")).toEqual(DEFAULT_OPTIONS);
    expect(parseOptions("?slow=2").slow).toBe(1);
  });
});

describe("keys", () => {
  it("1, 2, 3 set the speed to 0.5x, 1x, 1.1x", () => {
    expect(applyKey(DEFAULT_OPTIONS, "1").speed).toBe(0.5);
    expect(applyKey(DEFAULT_OPTIONS, "2").speed).toBe(1);
    expect(applyKey(DEFAULT_OPTIONS, "3").speed).toBe(1.1);
  });

  it("F, R and S toggle, in either case", () => {
    const f = applyKey(DEFAULT_OPTIONS, "F");
    expect(f.frightened).toBe(true);
    expect(applyKey(f, "f").frightened).toBe(false);
    expect(applyKey(DEFAULT_OPTIONS, "r").reduceMotion).toBe(true);
    expect(applyKey(DEFAULT_OPTIONS, "S").side).toBe(true);
  });

  it("L cycles the slow-motion factor 1, 0.5, 0.25, 0.1 and back", () => {
    const seen: number[] = [];
    let o = DEFAULT_OPTIONS;
    for (let i = 0; i < 5; i++) { o = applyKey(o, "l"); seen.push(o.slow); }
    expect(seen).toEqual([0.5, 0.25, 0.1, 1, 0.5]);
    expect(nextSlow(0.3)).toBe(0.1); // nearest step is 0.25
  });

  it("ignores other keys and keeps the same object", () => {
    expect(applyKey(DEFAULT_OPTIONS, "x")).toBe(DEFAULT_OPTIONS);
  });

  it("every key is listed in the help line, and the status line shows the state", () => {
    for (const k of ["1 / 2 / 3", "F ", "R ", "S ", "L "]) expect(HELP_LINE).toContain(k);
    const line = statusLine({ ...DEFAULT_OPTIONS, actor: "wolfy", frightened: true, slow: 0.25 }, "U-turn");
    expect(line).toContain("wolfy");
    expect(line).toContain("frightened");
    expect(line).toContain("slow 0.25x");
    expect(line).toContain("U-turn");
  });
});
