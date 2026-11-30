import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const text = readFileSync(".github/workflows/mcp-keepalive.yml", "utf8");

describe("mcp keepalive workflow", () => {
  it("runs every 10 minutes (Render free sleeps after 15 idle minutes) and on manual dispatch", () => {
    expect(text).toContain('- cron: "*/10 * * * *"');
    expect(text).toContain("workflow_dispatch:");
  });

  it("has only contents: read permission", () => {
    const block = /^permissions:\n((?: {2}.+\n)+)/m.exec(text);
    const lines = (block?.[1] ?? "").trim().split("\n").map((l) => l.trim());
    expect(lines).toEqual(["contents: read"]);
  });

  it("passes the variable through env, not into the script", () => {
    expect(text).toContain("MCP_SPACE_URL: ${{ vars.MCP_SPACE_URL }}");
    const run = text.slice(text.indexOf("run: |"));
    expect(run).not.toContain("${{");
  });

  it("checks the 2027-01-30 date guard before the curl and exits 0", () => {
    const guard = text.indexOf("2027-01-30");
    expect(guard).toBeGreaterThan(text.indexOf("run: |"));
    expect(guard).toBeLessThan(text.indexOf("curl "));
    expect(text).toMatch(/2027-01-30"\ \]\]; then [^\n]*exit 0/);
  });

  it("skips cleanly when the variable is empty, after the date guard", () => {
    const skip = text.indexOf('-z "$MCP_SPACE_URL"');
    expect(skip).toBeGreaterThan(text.indexOf("2027-01-30"));
    expect(skip).toBeLessThan(text.indexOf("curl "));
    expect(text).toMatch(/-z "\$MCP_SPACE_URL" \]\]; then [^\n]*exit 0/);
  });

  it("pings /health on the origin with retries and a timeout", () => {
    expect(text).toContain('"$base/health"');
    expect(text).toContain("--fail");
    expect(text).toContain("--retry 5");
    expect(text).toContain("--max-time 30");
  });
});
