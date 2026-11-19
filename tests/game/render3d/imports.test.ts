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

/** Every three/examples/jsm (or three/addons) specifier, static or dynamic. */
const JSM_SPECIFIER = /["'](three\/(?:examples\/jsm|addons)[^"']*)["']/g;
// visual-pipeline-characters task 7.2, Requirement 13.8: only the modules the Pipeline uses.
const ALLOWED_JSM: readonly string[] = [
  "three/examples/jsm/postprocessing/EffectComposer.js",
  "three/examples/jsm/postprocessing/RenderPass.js",
  "three/examples/jsm/postprocessing/GTAOPass.js",
  "three/examples/jsm/postprocessing/UnrealBloomPass.js",
  "three/examples/jsm/postprocessing/OutputPass.js",
  "three/examples/jsm/postprocessing/Pass.js",
  // visual-gothic-tracking task 11.1: GradeOutputPass splices the grade into OutputShader's fragment shader.
  "three/examples/jsm/shaders/OutputShader.js",
  "three/examples/jsm/shaders/CopyShader.js",
  "three/examples/jsm/geometries/RoundedBoxGeometry.js",
  // Used by characters/build-geometry.ts (mergeGeometries); not in the task text, added by exact path.
  "three/examples/jsm/utils/BufferGeometryUtils.js",
];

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
    // main.ts also holds two development-only imports, both guarded by import.meta.env.DEV: the frame-check hook
    // (checked in frame-check-metrics.test.ts) and the Gait_Viewer (task 15.8.1; checked in gait-viewer/prod-exclusion.test.ts).
    const allowed = ["game/render3d-loader.ts", "game/main.ts"];
    expect(holders.filter((h) => !allowed.includes(h))).toEqual([]);
    if (holders.includes("game/main.ts")) {
      const targets = [...code(resolve(ROOT, "game/main.ts")).matchAll(/import\s*\(\s*["']([^"']*render3d\/[^"']*)["']/g)].map((m) => m[1]);
      expect(targets).toEqual(["./render3d/gait-viewer/viewer", "./render3d/frame-check/hook"]);
    }
  });

  it("imports only the allow-listed three/examples/jsm modules, by path (no SMAAPass, no barrels)", () => {
    const allowed = new Set(ALLOWED_JSM);
    const found = new Set<string>();
    const bad: string[] = [];
    for (const f of files) {
      for (const m of code(f).matchAll(JSM_SPECIFIER)) {
        const spec = m[1]!;
        found.add(spec);
        if (!allowed.has(spec)) bad.push(`${rel(f)}: ${spec}`);
      }
    }
    expect(bad).toEqual([]);
    expect([...found].some((s) => /SMAA/i.test(s))).toBe(false);
    for (const s of found) expect(/\/(?:index|Addons)(?:\.js)?$|three\/addons$/.test(s)).toBe(false);
  });

  it("jsm scanner flags barrels and SMAAPass (self-check)", () => {
    const spec = (s: string) => [...s.matchAll(JSM_SPECIFIER)].map((m) => m[1]);
    expect(spec('import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";'))
      .toEqual(["three/examples/jsm/postprocessing/SMAAPass.js"]);
    expect(spec('import * as A from "three/addons/index.js";')).toEqual(["three/addons/index.js"]);
    expect(ALLOWED_JSM.some((s) => /SMAA|index/.test(s))).toBe(false);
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
