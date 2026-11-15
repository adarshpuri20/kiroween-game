// Unit tests for the pure frame-check metrics (task 16.1). Synthetic frames only.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CLASS_ID } from "../../../game/render3d/frame-check/classes";
import type { ClassName } from "../../../game/render3d/frame-check/classes";
import { measureFrame } from "../../../game/render3d/frame-check/metrics";

const W = 192;
const H = 108;

type Rect = { c: ClassName; x: number; y: number; w: number; h: number; grey: number };

/** Sky border, asphalt interior, then the given rectangles painted over it. */
function frame(rects: Rect[], asphaltGrey = 40) {
  const rgba = new Uint8Array(W * H * 4);
  const ids = new Uint8Array(W * H);
  const emitters = new Uint8Array(W * H * 4);
  const paint = (c: ClassName, x: number, y: number, w: number, h: number, grey: number) => {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        const i = yy * W + xx;
        ids[i] = CLASS_ID[c];
        rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = grey;
        rgba[i * 4 + 3] = 255;
      }
    }
  };
  paint("sky", 0, 0, W, H, 10);
  paint("asphalt", 10, 10, W - 20, H - 20, asphaltGrey);
  for (const r of rects) paint(r.c, r.x, r.y, r.w, r.h, r.grey);
  return { rgba, ids, emitters };
}

describe("measureFrame", () => {
  const good: Rect[] = [
    { c: "wall", x: 20, y: 20, w: 30, h: 20, grey: 200 },
    { c: "kerb", x: 60, y: 20, w: 30, h: 20, grey: 120 },
    { c: "laneMarking", x: 100, y: 20, w: 20, h: 15, grey: 220 },
    { c: "crosswalk", x: 130, y: 20, w: 20, h: 15, grey: 230 },
  ];

  it("passes FC1, FC2, FC3, FC4 and F4 on a clean frame", () => {
    const { rgba, ids, emitters } = frame(good);
    const r = measureFrame(rgba, ids, emitters, W, H);
    expect(r.fc1.pass).toBe(true);
    expect(r.fc2.pass).toBe(true);
    expect(r.fc3.pass).toBe(true);
    expect(r.fc4.pass).toBe(true);
    expect(r.f4.pass).toBe(true);
  });

  it("F4 fails when the kerb is under 1.3x asphalt", () => {
    const { rgba, ids, emitters } = frame(good.map((r) => (r.c === "kerb" ? { ...r, grey: 41 } : r)));
    expect(measureFrame(rgba, ids, emitters, W, H).f4.pass).toBe(false);
  });

  it("F4 fails when no crosswalk class is present", () => {
    const { rgba, ids, emitters } = frame(good.filter((r) => r.c !== "crosswalk"));
    const r = measureFrame(rgba, ids, emitters, W, H);
    expect(r.f4.pass).toBe(false);
    expect(r.f4.crosswalkPixels).toBe(0);
  });

  it("FC3 fails on a single slab pixel in the ring", () => {
    const { rgba, ids, emitters } = frame(good);
    ids[0] = CLASS_ID.slabTop;
    expect(measureFrame(rgba, ids, emitters, W, H).fc3.pass).toBe(false);
  });

  it("FC4 fails when emitters cover more than 2% of the frame", () => {
    const { rgba, ids, emitters } = frame(good);
    for (let i = 0; i < W * H * 0.05; i++) emitters[i * 4] = 255;
    expect(measureFrame(rgba, ids, emitters, W, H).fc4.pass).toBe(false);
  });

  it("a class under 200 pixels is inconclusive and fails", () => {
    const { rgba, ids, emitters } = frame(good.map((r) => (r.c === "wall" ? { ...r, w: 5, h: 5 } : r)));
    const r = measureFrame(rgba, ids, emitters, W, H);
    expect(r.fc1.inconclusive).toBe(true);
    expect(r.fc1.pass).toBe(false);
  });
});

describe("frame-check import rule", () => {
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  }

  it("production code never imports metrics, classes or thresholds", () => {
    const files = [...walk("game"), ...walk("maze"), ...walk("planner")].filter(
      (f) => f.endsWith(".ts") && !f.replace(/\\/g, "/").includes("render3d/frame-check/"),
    );
    const bad = files
      .filter((f) => !f.replace(/\\/g, "/").endsWith("game/main.ts"))
      .filter((f) => /frame-check\/(metrics|classes|thresholds|hook|id-render)/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });

  it("only target.ts is imported by render code, and only gl-renderer.ts imports it", () => {
    const files = walk("game").filter((f) => f.endsWith(".ts") && !f.replace(/\\/g, "/").includes("render3d/frame-check/"));
    const users = files.filter((f) => /frame-check\/target/.test(readFileSync(f, "utf8"))).map((f) => f.replace(/\\/g, "/"));
    expect(users).toEqual(["game/render3d/gl-renderer.ts"]);
    const src = readFileSync("game/render3d/gl-renderer.ts", "utf8");
    // Every use of the target is inside an import.meta.env.DEV branch.
    expect(src.match(/registerFrameCheckTarget\(/g)?.length).toBe(src.match(/import\.meta\.env\.DEV\)[^;]*?registerFrameCheckTarget\(/gs)?.length);
  });

  it("main.ts reaches the hook only through a dynamic import behind import.meta.env.DEV", () => {
    const src = readFileSync("game/main.ts", "utf8");
    expect(src).toMatch(/if \(import\.meta\.env\.DEV\) \{\s*void import\("\.\/render3d\/frame-check\/hook"\);\s*\}/);
    expect(src.match(/frame-check/g)?.length).toBe(1);
    expect(src.toLowerCase()).not.toContain("framecheck");
    expect(src).not.toMatch(/^import .*frame-check/m);
  });
});
