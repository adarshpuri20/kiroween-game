import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json")) as {
  engines: { node: string };
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

describe("package pins", () => {
  it("pins every dependency to an exact version (no ^ or ~)", () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(Object.keys(all).length).toBeGreaterThan(0);
    for (const [name, version] of Object.entries(all)) {
      expect(version, name).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
    }
  });

  it("pins the MCP SDK and zod as runtime dependencies", () => {
    expect(pkg.dependencies?.["@modelcontextprotocol/sdk"]).toBeDefined();
    expect(pkg.dependencies?.zod).toBeDefined();
  });

  it("defines portable mcp and mcp:http scripts", () => {
    expect(pkg.scripts.mcp).toBe("tsx mcp-server/stdio.ts");
    expect(pkg.scripts["mcp:http"]).toBe("tsx mcp-server/http.ts");
    for (const name of ["mcp", "mcp:http"]) {
      const s = pkg.scripts[name] ?? "";
      expect(s, name).not.toMatch(/\\|&&|\$env:|%[A-Z_]+%|powershell|cmd \/c/i);
    }
  });

  it("uses the same Node version in .nvmrc, engines and the Dockerfile", () => {
    const nvmrc = read(".nvmrc").trim().replace(/^v/, "");
    const docker = /^FROM node:(\d+\.\d+\.\d+)/m.exec(read("Dockerfile"))?.[1];
    expect(pkg.engines.node).toBe(nvmrc);
    expect(docker).toBe(nvmrc);
  });
});
