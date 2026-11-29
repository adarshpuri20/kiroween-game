import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync("deploy/mcp-space/Dockerfile", "utf8");
const readme = readFileSync("deploy/mcp-space/README.md", "utf8");
const nvmrc = readFileSync(".nvmrc", "utf8").trim();
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { engines: { node: string } };
const rootDockerfile = readFileSync("Dockerfile", "utf8");

describe("Space Dockerfile", () => {
  it("uses the same Node tag as .nvmrc, engines and the root Dockerfile", () => {
    const from = /^FROM node:(\S+)$/m.exec(dockerfile)?.[1];
    const rootFrom = /^FROM node:(\S+)$/m.exec(rootDockerfile)?.[1];
    expect(from).toBe(`${nvmrc}-slim`);
    expect(from).toBe(rootFrom);
    expect(pkg.engines.node).toBe(nvmrc);
  });

  it("sets host, port and CORS origin and exposes 7860", () => {
    expect(dockerfile).toContain("MCP_HOST=0.0.0.0");
    expect(dockerfile).toContain("MCP_PORT=7860");
    expect(dockerfile).toContain("MCP_CORS_ORIGIN=https://adarshpuri20.github.io");
    expect(dockerfile).toContain("EXPOSE 7860");
  });

  it("runs as node, uses npm ci, installs nothing globally and starts mcp:http", () => {
    expect(dockerfile).toMatch(/^USER node$/m);
    expect(dockerfile).toMatch(/^RUN npm ci$/m);
    expect(dockerfile).not.toMatch(/npm (install|i) .*(-g|--global)/);
    expect(dockerfile).toContain('CMD ["npm", "run", "mcp:http"]');
  });
});

describe("Space README", () => {
  it("has Hugging Face Docker front matter", () => {
    const fm = /^---\n([\s\S]*?)\n---/.exec(readme.replace(/\r\n/g, "\n"))?.[1] ?? "";
    expect(fm).toContain("sdk: docker");
    expect(fm).toContain("app_port: 7860");
    expect(fm).toContain("title:");
  });

  it("tells Forest to create the Space and push the two files", () => {
    expect(readme).toContain("Steps for Forest");
    expect(readme).toContain("git push");
    expect(readme).toContain("/health");
    expect(readme).toContain("MCP_SPACE_URL");
    expect(readme).toContain("public");
  });
});
