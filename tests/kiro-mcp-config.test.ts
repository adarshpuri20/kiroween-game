import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = readFileSync(join(root, ".kiro", "settings", "mcp.json"), "utf8");
const config = JSON.parse(raw) as {
  mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
};
const server = config.mcpServers["monster-agents"];

// npm is used (not npx tsx) because it resolves through PATH on Windows, macOS and Linux
// and the `mcp` script already pins the tsx entry point.
describe(".kiro/settings/mcp.json", () => {
  it("defines the monster-agents server with npm run --silent mcp and empty env", () => {
    expect(server).toBeDefined();
    expect(server?.command).toBe("npm");
    expect(server?.args).toEqual(["run", "--silent", "mcp"]);
    expect(server?.env).toEqual({});
  });

  it("has no absolute path or drive letter", () => {
    const parts = [server?.command ?? "", ...(server?.args ?? [])];
    for (const p of parts) {
      expect(p.startsWith("/")).toBe(false);
      expect(p).not.toMatch(/^[A-Za-z]:/);
    }
    expect(raw).not.toMatch(/[A-Za-z]:[\\/]/);
    expect(raw).not.toContain("\\");
  });

  it("contains no secret", () => {
    expect(raw).not.toMatch(/key|token|password|secret|bearer/i);
  });

  it("contains no shell operators", () => {
    for (const p of [server?.command ?? "", ...(server?.args ?? [])]) {
      expect(p).not.toMatch(/&&|\|\||[;|&<>`$]/);
    }
  });

  it("names a script that exists in package.json", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    const script = server?.args[server.args.length - 1] ?? "";
    expect(pkg.scripts[script]).toBeDefined();
  });

  it("is not matched by .gitignore", () => {
    const rules = readFileSync(join(root, ".gitignore"), "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== "" && !l.startsWith("#") && !l.startsWith("!"));
    const path = ".kiro/settings/mcp.json";
    for (const rule of rules) {
      const r = rule.replace(/^\//, "").replace(/\/$/, "");
      const dirPart = r.replace(/\*+/g, "");
      const matched =
        path === r ||
        path.startsWith(`${r}/`) ||
        (r.includes("*") && new RegExp(`^${r.replace(/\./g, "\\.").replace(/\*/g, "[^/]*")}$`).test(path.split("/").pop() ?? "")) ||
        (dirPart === "" && false);
      expect(matched, `.gitignore rule "${rule}"`).toBe(false);
    }
  });
});
