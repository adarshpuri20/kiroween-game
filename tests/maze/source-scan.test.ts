import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Feature: maze-core, conventions scan (Requirements 1.1, 2.11, 11.4, 11.7, 16.1, 16.3)

const ROOT = resolve(__dirname, "..", "..");
const MAZE_DIR = join(ROOT, "maze");
const TESTS_DIR = join(ROOT, "tests");
const SELF = resolve(__filename);

/** Edge modules that may touch the file system. */
const EDGE_MODULES = new Set(["preset-io.ts", "build-from-file.ts", "node.ts"]);
const MAX_LINES = 330;

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      out.push(...listTs(full));
    } else if (entry.name.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out.sort();
}

type Source = { rel: string; text: string; lines: string[] };

function load(file: string): Source {
  const text = readFileSync(file, "utf8");
  return { rel: relative(ROOT, file).split(sep).join("/"), text, lines: text.split(/\r?\n/) };
}

/** Lines (1-based) matching the pattern, formatted as `file:line: text`. */
function hits(sources: Source[], pattern: RegExp): string[] {
  const found: string[] = [];
  for (const s of sources) {
    s.lines.forEach((line, i) => {
      if (pattern.test(line)) found.push(`${s.rel}:${i + 1}: ${line.trim()}`);
    });
  }
  return found;
}

const mazeFiles = listTs(MAZE_DIR);
const allMaze = mazeFiles.map(load);
// /maze/*.ts only (not scripts/ or other subfolders)
const topLevel = allMaze.filter((s) => s.rel.split("/").length === 2);
const pure = topLevel.filter((s) => !EDGE_MODULES.has(s.rel.slice("maze/".length)));

describe("source scan: /maze conventions", () => {
  it("finds the maze sources", () => {
    expect(topLevel.length).toBeGreaterThan(10);
    expect(pure.length).toBeGreaterThan(10);
    expect(topLevel.some((s) => s.rel === "maze/preset-io.ts")).toBe(true);
  });

  it("uses no randomness or clock in /maze/*.ts", () => {
    const pattern = /Math\.random|Date\.now|new\s+Date\b|performance\.now/;
    expect(hits(topLevel, pattern)).toEqual([]);
  });

  it("imports no fs or path module in the pure modules", () => {
    const pattern =
      /(from\s+|require\(\s*|import\(\s*)["'](node:)?(fs|fs\/promises|path|path\/posix|path\/win32)["']/;
    expect(hits(pure, pattern)).toEqual([]);
  });

  it("makes no fetch( call in the pure modules", () => {
    expect(hits(pure, /\bfetch\s*\(/)).toEqual([]);
  });

  it("mentions overpass only in scripts/fetch-preset.ts and preset.ts", () => {
    const allowed = new Set([
      "maze/scripts/fetch-preset.ts",
      "maze/scripts/fetch-buildings.ts",
      "maze/scripts/env.ts",
      "maze/preset.ts",
    ]);
    const others = allMaze.filter((s) => !allowed.has(s.rel));
    expect(hits(others, /overpass/i)).toEqual([]);
  });

  it("mentions gaslamp in /maze/*.ts nowhere (only data and script defaults)", () => {
    expect(hits(topLevel, /gaslamp/i)).toEqual([]);
  });

  it("keeps every maze source file at or under the line limit", () => {
    const sizes = allMaze.map((s) => ({ rel: s.rel, count: s.lines.length }));
    const largest = sizes.reduce((a, b) => (b.count > a.count ? b : a));
    console.log(`Largest maze source file: ${largest.rel} (${largest.count} lines)`);
    const over = sizes.filter((x) => x.count > MAX_LINES).map((x) => `${x.rel}: ${x.count}`);
    expect(over).toEqual([]);
  });
});

describe("source scan: protected names", () => {
  // Built from pieces so this file never contains the names literally.
  const word = (...parts: string[]): string => parts.join("");
  const protectedPatterns: RegExp[] = [
    new RegExp(word("pac", "[\\s_.-]*", "man"), "i"),
    new RegExp(`\\b(${[word("bl", "inky"), word("pin", "ky"), word("in", "ky"), word("cly", "de")].join("|")})\\b`, "i"),
  ];

  it("appears in no maze or tests source file", () => {
    const files = [...listTs(MAZE_DIR), ...listTs(TESTS_DIR)].filter((f) => resolve(f) !== SELF);
    const sources = files.map(load);
    expect(sources.length).toBeGreaterThan(20);
    for (const pattern of protectedPatterns) {
      expect(hits(sources, pattern)).toEqual([]);
    }
  });
});
