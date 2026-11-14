// Task 7.2: no Math.random, Date.now or performance.now in render3d (comments excluded).
// **Validates: Requirements 14.1**
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../..");
const RENDER3D = join(ROOT, "game", "render3d");

const FORBIDDEN: readonly { name: string; pattern: RegExp }[] = [
  { name: "Math.random", pattern: /\bMath\s*\.\s*random\b/ },
  { name: "Date.now", pattern: /\bDate\s*\.\s*now\b/ },
  { name: "performance.now", pattern: /\bperformance\s*\.\s*now\b/ },
];

/** The Tier_Probe clock is injected (`nowMs`); no render3d file reads a wall clock directly. */
const ALLOWED: Record<string, readonly string[]> = {};

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...listTs(full));
    else if (e.name.endsWith(".ts")) out.push(full);
  }
  return out.sort();
}

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, "")).replace(/\/\/[^\n]*/g, "");
}

function violations(files: string[], read: (f: string) => string): string[] {
  const bad: string[] = [];
  for (const f of files) {
    const rel = relative(ROOT, f).split(sep).join("/");
    const text = stripComments(read(f));
    for (const { name, pattern } of FORBIDDEN) {
      if (pattern.test(text) && !(ALLOWED[rel] ?? []).includes(name)) bad.push(`${rel}: ${name}`);
    }
  }
  return bad;
}

describe("render3d randomness and clocks", () => {
  it("no file under game/render3d uses Math.random, Date.now or performance.now", () => {
    const files = listTs(RENDER3D);
    expect(files.length).toBeGreaterThan(40);
    expect(violations(files, (f) => readFileSync(f, "utf8"))).toEqual([]);
  });

  it("the scanner detects each form and ignores comments (self-check)", () => {
    const fake = (src: string) => violations([join(RENDER3D, "x.ts")], () => src);
    expect(fake("const a = Math.random();")).toHaveLength(1);
    expect(fake("const a = Date.now();")).toHaveLength(1);
    expect(fake("const a = performance.now();")).toHaveLength(1);
    expect(fake("// Math.random\n/* Date.now */ const a = 1;")).toEqual([]);
  });
});
