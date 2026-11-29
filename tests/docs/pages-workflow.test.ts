import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const text = readFileSync(".github/workflows/pages.yml", "utf8");

describe("pages workflow", () => {
  it("runs on push to main and manual dispatch", () => {
    expect(text).toMatch(/push:\s*\n\s*branches: \[main\]/);
    expect(text).toContain("workflow_dispatch:");
  });

  it("has exactly the three permissions", () => {
    const block = /^permissions:\n((?: {2}.+\n)+)/m.exec(text);
    const body = block?.[1] ?? "";
    expect(body).not.toBe("");
    const lines = body.trim().split("\n").map((l) => l.trim());
    expect(lines).toEqual(["contents: read", "pages: write", "id-token: write"]);
  });

  it("uses pinned (versioned) actions only", () => {
    const uses = [...text.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    expect(uses.length).toBe(4);
    for (const u of uses) expect(u).toMatch(/^[\w.-]+\/[\w.-]+@(v\d+|[0-9a-f]{40})$/);
  });

  it("takes the Node version from .nvmrc", () => {
    expect(text).toContain("node-version-file: .nvmrc");
  });

  it("derives the base path from the repository name", () => {
    expect(text).toContain("VITE_BASE: /${{ github.event.repository.name }}/");
  });

  it("passes the MCP Space URL variable to the build", () => {
    expect(text).toContain("VITE_MCP_URL: ${{ vars.MCP_SPACE_URL }}");
  });

  it("runs npm ci, then npm test, then the build, then uploads dist", () => {
    const order = ["run: npm ci", "run: npm test", "run: npm run build", "path: dist"].map((s) => text.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("deploys only after the build job", () => {
    const deploy = text.slice(text.indexOf("  deploy:"));
    expect(deploy).toContain("needs: build");
    expect(deploy).toContain("actions/deploy-pages@");
    expect(text.indexOf("  build:")).toBeLessThan(text.indexOf("  deploy:"));
  });
});
