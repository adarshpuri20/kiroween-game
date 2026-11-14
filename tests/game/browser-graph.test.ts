import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { extractSpecifiers, findForbidden, findNodeImports, isNodeSpecifier } from "./support/import-graph";

/**
 * Bug condition exploration (browser-safe-maze-barrel).
 * Validates: Requirements 1.1, 1.4, 2.2, 2.5
 */
const ROOT = resolve(__dirname, "..", "..");
const real = findNodeImports("game/main.ts", ROOT);

describe("browser module graph from game/main.ts", () => {
  it("reaches no Node built-in import", () => {
    expect(real.errors, real.errors.join("\n")).toEqual([]);
    expect(real.chains, `Node imports in browser graph:\n${real.chains.join("\n")}`).toEqual([]);
  });

  it("contains the barrel and none of the Node-only maze modules", () => {
    expect(real.modules).toContain("maze/index.ts");
    expect(real.modules).not.toContain("maze/node.ts");
    expect(real.modules).not.toContain("maze/preset-io.ts");
    expect(real.modules).not.toContain("maze/build-from-file.ts");
  });

  it("reaches no mcp-server module, MCP SDK, zod, maze/node.ts or node: specifier", () => {
    expect(findForbidden(real), findForbidden(real).join("\n")).toEqual([]);
  });

  it("walks game/agents, game/sim and planner", () => {
    expect(real.modules.some((m) => m.startsWith("game/agents/"))).toBe(true);
    expect(real.modules.some((m) => m.startsWith("game/sim/"))).toBe(true);
    expect(real.modules.some((m) => m.startsWith("planner/"))).toBe(true);
  });

  it("maze/index.ts exports neither buildMazeFromFile nor readPresetText", () => {
    const barrel = readFileSync(join(ROOT, "maze", "index.ts"), "utf8");
    expect(barrel).not.toMatch(/\bbuildMazeFromFile\b/);
    expect(barrel).not.toMatch(/\breadPresetText\b/);
  });
});

describe("findForbidden self-check (in-memory fixture)", () => {
  const clean = { chains: [], modules: ["game/main.ts", "planner/plan.ts"], externals: [] };

  it("accepts a clean graph", () => {
    expect(findForbidden(clean)).toEqual([]);
  });

  it("detects each planted violation", () => {
    const planted = {
      chains: ["game/main.ts -> game/agents/x.ts -> node:fs"],
      modules: ["game/main.ts", "mcp-server/server.ts", "maze/node.ts"],
      externals: [
        "game/main.ts -> game/agents/x.ts -> @modelcontextprotocol/sdk/server/index.js",
        "game/main.ts -> game/agents/y.ts -> zod",
        "game/main.ts -> game/agents/z.ts -> some-ok-package",
      ],
    };
    const found = findForbidden(planted);
    expect(found).toHaveLength(5);
    expect(found.join("\n")).toMatch(/node import: .*node:fs/);
    expect(found.join("\n")).toMatch(/mcp-server module: mcp-server\/server\.ts/);
    expect(found.join("\n")).toMatch(/maze\/node\.ts module/);
    expect(found.join("\n")).toMatch(/forbidden package: .*@modelcontextprotocol\/sdk/);
    expect(found.join("\n")).toMatch(/forbidden package: .* zod$/m);
  });
});

describe("findNodeImports self-check", () => {
  const dir = mkdtempSync(join(tmpdir(), "browser-graph-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const write = (name: string, text: string): void => {
    const file = join(dir, ...name.split("/"));
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  };

  it("reports node:, bare built-in and dynamic imports with chains", () => {
    write("main.ts", `import "./style.css";\nimport { a } from "./a";\nexport * from "./b/index";\nimport("./c");\nimport x from "some-package";\n`);
    write("style.css", "body{}");
    write("a.ts", `import fs from "node:fs";\nexport const a = fs;\n`);
    write("b/index.ts", `import { join } from "path/posix";\nexport const b = join;\n`);
    write("c.ts", `export async function c() { return import("node:path"); }\n`);
    const result = findNodeImports("main.ts", dir);
    expect(result.errors).toEqual([]);
    expect(result.chains).toEqual([
      "main.ts -> a.ts -> node:fs",
      "main.ts -> b/index.ts -> path/posix",
      "main.ts -> c.ts -> node:path",
    ]);
  });

  it("terminates on cycles and reports unresolved relative paths", () => {
    write("cyc/x.ts", `import "./y";\n`);
    write("cyc/y.ts", `import "./x";\nimport "./missing";\n`);
    const result = findNodeImports("cyc/x.ts", dir);
    expect(result.chains).toEqual([]);
    expect(result.errors).toEqual(['cyc/y.ts: cannot resolve "./missing"']);
  });

  it("classifies specifiers", () => {
    expect(isNodeSpecifier("node:fs")).toBe(true);
    expect(isNodeSpecifier("fs")).toBe(true);
    expect(isNodeSpecifier("path/posix")).toBe(true);
    expect(isNodeSpecifier("fsevents-like")).toBe(false);
    expect(extractSpecifiers(`import type { T } from "./t";`)).toEqual(["./t"]);
  });
});
