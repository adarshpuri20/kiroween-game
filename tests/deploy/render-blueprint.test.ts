import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const blueprint = readFileSync("render.yaml", "utf8");
const nvmrc = readFileSync(".nvmrc", "utf8").trim();

describe("Render blueprint for the public MCP server", () => {
  it("is one free Node web service built from the public repo's main branch", () => {
    expect(blueprint).toContain("type: web");
    expect(blueprint).toContain("runtime: node");
    expect(blueprint).toContain("plan: free");
    expect(blueprint).toContain("repo: https://github.com/adarshpuri20/kiroween-game");
    expect(blueprint).toContain("branch: main");
  });

  it("installs dev dependencies (tsx runs the entry) and starts mcp:http", () => {
    expect(blueprint).toContain("buildCommand: npm ci --include=dev");
    expect(blueprint).toContain("startCommand: npm run mcp:http");
    expect(blueprint).toContain("healthCheckPath: /health");
  });

  it("pins Node to .nvmrc and sets host, port and CORS origin", () => {
    expect(blueprint).toMatch(new RegExp(`key: NODE_VERSION\\n\\s+value: ${nvmrc.replace(/\./g, "\\.")}\\n`));
    expect(blueprint).toMatch(/key: MCP_HOST\n\s+value: 0\.0\.0\.0\n/);
    expect(blueprint).toMatch(/key: MCP_PORT\n\s+value: "10000"\n/);
    expect(blueprint).toMatch(/key: MCP_CORS_ORIGIN\n\s+value: https:\/\/adarshpuri20\.github\.io\n/);
  });
});
