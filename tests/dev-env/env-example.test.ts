import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_OVERPASS_ENDPOINT } from "../../maze/scripts/env";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKIP_DIRS = new Set(["node_modules", "tests", "_to_delete", ".git"]);

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...tsFiles(join(dir, entry.name)));
    } else if (entry.name.endsWith(".ts")) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

// Matches process.env.NAME, process.env["NAME"], and a bare env["NAME"] / env.NAME
// (env.ts reads the variable through an `env` parameter).
const READ = /\b(?:process\.)?env(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\])/g;

function variablesRead(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of tsFiles(root)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(READ)) {
      const name = m[1] ?? m[2];
      if (name !== undefined && !found.has(name)) found.set(name, file.slice(root.length + 1));
    }
  }
  return found;
}

function listedVariables(): Map<string, string> {
  const listed = new Map<string, string>();
  for (const line of readFileSync(join(root, ".env.example"), "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (m?.[1] !== undefined) listed.set(m[1], (m[2] ?? "").trim());
  }
  return listed;
}

describe(".env.example", () => {
  it("lists every environment variable read in source", () => {
    const listed = listedVariables();
    // npm_* variables are set by npm itself (e.g. npm_execpath), not configured by users.
    const missing = [...variablesRead()]
      // DEV is Vite's built-in `import.meta.env.DEV` flag, not a user variable.
      .filter(([name]) => !name.startsWith("npm_") && name !== "DEV" && !listed.has(name))
      .map(([name, file]) => `${name} (read in ${file})`);
    expect(missing, `Missing from .env.example: ${missing.join(", ")}`).toEqual([]);
  });

  it("detects OVERPASS_ENDPOINT as read in source", () => {
    expect([...variablesRead().keys()]).toContain("OVERPASS_ENDPOINT");
  });

  it("lists OVERPASS_ENDPOINT with the default endpoint value", () => {
    expect(listedVariables().get("OVERPASS_ENDPOINT")).toBe(DEFAULT_OVERPASS_ENDPOINT);
  });

  it("lists the MCP variables with their defaults", () => {
    const listed = listedVariables();
    expect(listed.get("MCP_PORT")).toBe("8787");
    expect(listed.get("MCP_HOST")).toBe("127.0.0.1");
    expect(listed.get("MCP_CORS_ORIGIN")).toBe("http://localhost:5173");
    expect(listed.get("VITE_MCP_URL")).toBe("");
  });

  it("gives each MCP variable a comment line directly above it", () => {
    const lines = readFileSync(join(root, ".env.example"), "utf8").split(/\r?\n/);
    for (const name of ["MCP_PORT", "MCP_HOST", "MCP_CORS_ORIGIN", "VITE_MCP_URL"]) {
      const i = lines.findIndex((l) => l.startsWith(`${name}=`));
      expect(i, name).toBeGreaterThan(0);
      expect(lines[i - 1]?.startsWith("#"), name).toBe(true);
    }
  });

  it("has no variable name that looks like a secret", () => {
    const secretish = [...listedVariables().keys()].filter((n) =>
      /key|token|password|secret/i.test(n),
    );
    expect(secretish).toEqual([]);
  });
});
