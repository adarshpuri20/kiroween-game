import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Feature: render-3d, import rules. Validates: Requirements 2.4, 2.5

const ROOT = resolve(__dirname, "../../..");
const GAME = join(ROOT, "game");

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...listTs(full));
    else if (e.name.endsWith(".ts")) out.push(full);
  }
  return out.sort();
}

/** Removes line and block comments, keeping newlines. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, "")).replace(/\/\/[^\n]*/g, "");
}

const rel = (abs: string): string => relative(ROOT, abs).split(sep).join("/");
const code = (abs: string): string => stripComments(readFileSync(abs, "utf8"));

const THREE_IMPORT = /\bfrom\s*["']three(?:\/[^"']*)?["']|\bimport\s*["']three(?:\/[^"']*)?["']|\bimport\s*\(\s*["']three/;
const RENDER3D_STATIC = /\b(?:import|export)\b[^;]*?\bfrom\s*["'][^"']*render3d\/[^"']*["']|\bimport\s*["'][^"']*render3d\//;
const RENDER3D_DYNAMIC = /\bimport\s*\(\s*["'][^"']*render3d\//;

describe("render3d import rules", () => {
  const files = listTs(GAME);

  it("imports three only under game/render3d/", () => {
    const bad = files
      .filter((f) => !rel(f).startsWith("game/render3d/"))
      .filter((f) => THREE_IMPORT.test(code(f)))
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("has no static import of render3d/ in render-select.ts or app.ts", () => {
    for (const name of ["render-select.ts", "app.ts"]) {
      const path = join(GAME, name);
      let text: string;
      try {
        text = code(path);
      } catch {
        continue; // file arrives with a later task
      }
      expect(RENDER3D_STATIC.test(text), `${name} statically imports render3d/`).toBe(false);
    }
  });

  it("has no static import of render3d/ outside game/render3d/ and the loader", () => {
    const bad = files
      .filter((f) => !rel(f).startsWith("game/render3d/"))
      .filter((f) => RENDER3D_STATIC.test(code(f)))
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("holds the dynamic import of render3d/ only in render3d-loader.ts", () => {
    const holders = files
      .filter((f) => !rel(f).startsWith("game/render3d/"))
      .filter((f) => RENDER3D_DYNAMIC.test(code(f)))
      .map(rel);
    const allowed = ["game/render3d-loader.ts"];
    expect(holders.filter((h) => !allowed.includes(h))).toEqual([]);
  });

  it("scanner patterns detect the forms they guard against (self-check)", () => {
    expect(THREE_IMPORT.test('import { Scene } from "three";')).toBe(true);
    expect(THREE_IMPORT.test('import("three")')).toBe(true);
    expect(THREE_IMPORT.test('import x from "./three-helper";')).toBe(false);
    expect(RENDER3D_STATIC.test('import { a } from "./render3d/index";')).toBe(true);
    expect(RENDER3D_STATIC.test('const m = import("./render3d/index");')).toBe(false);
    expect(RENDER3D_DYNAMIC.test('import("./render3d/index")')).toBe(true);
  });
});
