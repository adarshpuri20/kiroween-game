import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Feature: game-loop, source rules scan
// Requirements 3.6, 9.13, 10.3, 10.15, 15.5, 17.5, 17.6, 17.11, 18.16
//
// Comment and string handling (see `strip`):
// - Comments are removed before every check, so a banned name inside a comment is not a hit.
// - For the banned-API checks, string and template-literal contents are blanked too, so a
//   banned name inside a string is not a hit. Import checks keep the string contents.
// - The stripper is a small scanner, not a parser. A quote character inside a regex literal
//   could confuse it; single- and double-quoted strings end at a line break to limit the damage.
// - The line-count rule uses the raw file, comments included.

const ROOT = resolve(__dirname, "..");
const MAX_LINES = 330;

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      out.push(...listTs(full));
    } else if (entry.name.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out.sort();
}

/**
 * Removes comments (and, when `blankStrings`, string contents), keeping every newline so
 * line numbers stay the same.
 */
function strip(text: string, blankStrings: boolean): string {
  let out = "";
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < n && text[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      i += 2;
      while (i < n && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
    } else if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      out += quote;
      i++;
      while (i < n && text[i] !== quote) {
        if (text[i] === "\\" && i + 1 < n) {
          out += blankStrings ? " " : text[i];
          i++;
        }
        if (text[i] === "\n") {
          out += "\n";
          if (quote !== "`") break; // unterminated plain string: recover at line end
        } else {
          out += blankStrings ? " " : text[i];
        }
        i++;
      }
      if (text[i] === quote) {
        out += quote;
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

type Source = {
  rel: string;
  abs: string;
  raw: string;
  code: string; // comments removed, strings kept
  codeNoStrings: string; // comments removed, string contents blanked
};

function load(abs: string): Source {
  const raw = readFileSync(abs, "utf8");
  return {
    rel: relative(ROOT, abs).split(sep).join("/"),
    abs,
    raw,
    code: strip(raw, false),
    codeNoStrings: strip(raw, true),
  };
}

function under(dir: string): Source[] {
  return listTs(join(ROOT, dir)).map(load);
}

/** Matches as `file:line: text` (1-based line numbers). */
function hits(sources: Source[], pattern: RegExp, field: "code" | "codeNoStrings" = "codeNoStrings"): string[] {
  const found: string[] = [];
  for (const s of sources) {
    const lines = s[field].split(/\r?\n/);
    const rawLines = s.raw.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (pattern.test(line)) found.push(`${s.rel}:${i + 1}: ${(rawLines[i] ?? "").trim()}`);
    });
  }
  return found;
}

type ImportRef = { spec: string; line: number; typeOnly: boolean };

/** Import and export-from specifiers, dynamic imports and require calls. */
function importsOf(s: Source): ImportRef[] {
  const refs: ImportRef[] = [];
  const lineAt = (offset: number): number => s.code.slice(0, offset).split("\n").length;
  // import ... from "x" / export ... from "x" (clauses may span lines)
  const fromForm = /\b(import|export)\s+(type\s+)?(?:[^;"'`]*?)\bfrom\s*["']([^"']+)["']/g;
  // import "x"
  const sideEffect = /\bimport\s*["']([^"']+)["']/g;
  // import("x") and require("x")
  const dynamic = /\b(?:import|require)\s*\(\s*["']([^"']+)["']/g;

  for (const m of s.code.matchAll(fromForm)) {
    const spec = m[3];
    if (spec === undefined) continue;
    refs.push({ spec, line: lineAt(m.index ?? 0), typeOnly: m[2] !== undefined });
  }
  for (const re of [sideEffect, dynamic]) {
    for (const m of s.code.matchAll(re)) {
      const spec = m[1];
      if (spec === undefined) continue;
      refs.push({ spec, line: lineAt(m.index ?? 0), typeOnly: false });
    }
  }
  return refs;
}

const game = under("game");
const planner = under("planner");
const sim = game.filter((s) => s.rel.startsWith("game/sim/"));

describe("source scan: game-loop rules", () => {
  it("finds the sources", () => {
    expect(planner.length).toBeGreaterThan(5);
    expect(sim.length).toBeGreaterThan(5);
    expect(game.length).toBeGreaterThan(sim.length);
  });

  it("strips comments and string contents (scanner self-check)", () => {
    const sample = [
      "// Math.random in a comment",
      "/* Date.now()",
      "   new Date */",
      'const a = "console.log(fetch(x))";',
      "const b = `performance.now()`;",
      "const c = Math.floor(1);",
    ].join("\n");
    const out = strip(sample, true);
    expect(out.split("\n")).toHaveLength(6);
    expect(/Math\.random|Date\.now|new\s+Date|performance\.now|console\.|fetch\s*\(/.test(out)).toBe(false);
    expect(out).toContain("Math.floor");
  });

  it("uses no randomness or clock in /game/sim or /planner", () => {
    const pattern = /Math\.random|Date\.now|new\s+Date\b|performance\.now/;
    expect(hits([...sim, ...planner], pattern)).toEqual([]);
  });

  it("uses no Math.random under /game/render3d", () => {
    const r3d = game.filter((s) => s.rel.startsWith("game/render3d/"));
    expect(r3d.length).toBeGreaterThan(5);
    expect(hits(r3d, /Math\.random/)).toEqual([]);
  });

  it("makes no console. call in /game or /planner, except the Dev_Build warning in main.ts", () => {
    const rest = [...game, ...planner].filter((s) => s.rel !== "game/main.ts");
    expect(hits(rest, /\bconsole\s*\./)).toEqual([]);
    const main = game.filter((s) => s.rel === "game/main.ts");
    expect(hits(main, /\bconsole\s*\.\s*(?!warn\b)/)).toEqual([]);
  });

  it("makes no fetch( or XMLHttpRequest use in /game", () => {
    expect(hits(game, /\bfetch\s*\(|\bXMLHttpRequest\b/)).toEqual([]);
  });

  it("imports no node: module in /planner or /game/sim", () => {
    const bad: string[] = [];
    for (const s of [...planner, ...sim]) {
      for (const ref of importsOf(s)) {
        if (ref.spec.startsWith("node:")) bad.push(`${s.rel}:${ref.line}: ${ref.spec}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("imports nothing from render, ui, loop, input or storage in /game/sim", () => {
    const forbidden = new Set(["render", "ui", "loop", "input", "storage"]);
    const gameDir = join(ROOT, "game");
    const bad: string[] = [];
    for (const s of sim) {
      for (const ref of importsOf(s)) {
        if (!ref.spec.startsWith(".")) continue;
        const target = relative(gameDir, resolve(dirname(s.abs), ref.spec)).split(sep);
        const top = target[0];
        if (top !== undefined && top !== ".." && forbidden.has(top)) bad.push(`${s.rel}:${ref.line}: ${ref.spec}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("imports only Maze types from /maze in /planner (type-only imports of maze/types)", () => {
    const plannerDir = join(ROOT, "planner");
    // The import extractor must see real imports, or the checks below pass for nothing.
    const geometry = planner.find((s) => s.rel === "planner/geometry.ts");
    expect(importsOf(geometry as Source).some((r) => r.spec === "../maze/types" && r.typeOnly)).toBe(true);
    expect(sim.some((s) => importsOf(s).some((r) => r.spec === "../config"))).toBe(true);
    const bad: string[] = [];
    for (const s of planner) {
      for (const ref of importsOf(s)) {
        if (!ref.spec.startsWith(".")) continue;
        const target = relative(ROOT, resolve(dirname(s.abs), ref.spec)).split(sep).join("/");
        if (target.startsWith("maze")) {
          if (target !== "maze/types" || !ref.typeOnly) bad.push(`${s.rel}:${ref.line}: ${ref.spec}`);
        } else if (relative(plannerDir, resolve(dirname(s.abs), ref.spec)).startsWith("..")) {
          bad.push(`${s.rel}:${ref.line}: ${ref.spec} (outside /planner and /maze/types)`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // Feature: monster-agents, determinism scan. Requirements 1.7, 1.8, 1.10, 7.11, 17.6, 18.4
  it("uses no randomness, clock or console in /planner, /game/sim or the /mcp-server plan code", () => {
    const entryFiles = new Set(["mcp-server/stdio.ts", "mcp-server/http.ts"]);
    const mcpPlan = existsSync(join(ROOT, "mcp-server"))
      ? under("mcp-server").filter((s) => !entryFiles.has(s.rel))
      : [];
    const pattern = /Math\.random|Date\.now|new\s+Date\b|performance\.now|\bconsole\b/;
    expect(hits([...planner, ...sim, ...mcpPlan], pattern)).toEqual([]);
  });

  it("keeps every /planner file at or under 300 lines (about)", () => {
    const over: string[] = [];
    for (const s of planner) {
      const lines = s.raw.split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop();
      if (lines.length > 300) over.push(`${s.rel}: ${lines.length} lines`);
    }
    expect(over).toEqual([]);
  });

  it("imports nothing from /game or node: in /planner", () => {
    const bad: string[] = [];
    for (const s of planner) {
      for (const ref of importsOf(s)) {
        const fromGame =
          ref.spec.startsWith(".") &&
          relative(ROOT, resolve(dirname(s.abs), ref.spec)).split(sep)[0] === "game";
        if (fromGame || ref.spec.startsWith("node:") || /^game(\/|$)/.test(ref.spec)) {
          bad.push(`${s.rel}:${ref.line}: ${ref.spec}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("keeps every source file in /game and /planner at or under 330 lines", () => {
    const over: string[] = [];
    for (const s of [...game, ...planner]) {
      const lines = s.raw.split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop(); // trailing newline is not a line
      if (lines.length > MAX_LINES) over.push(`${s.rel}: ${lines.length} lines`);
    }
    expect(over).toEqual([]);
  });
});
