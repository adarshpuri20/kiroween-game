import { existsSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { join, dirname, resolve, relative, sep } from "node:path";

const BUILTINS = new Set(builtinModules);
const EXTENSIONS = [".ts", ".tsx", ".js"];
const ASSET_EXTENSIONS = [".css", ".svg", ".png", ".json", ".html", ".woff", ".woff2"];

export interface GraphResult {
  /** Chains such as "game/main.ts -> game/stages.ts -> node:fs", sorted. */
  readonly chains: readonly string[];
  /** Relative specifiers that could not be resolved. */
  readonly errors: readonly string[];
  /** Root-relative (forward slash) paths of every visited module. */
  readonly modules: readonly string[];
  /** Chains ending in a package specifier (neither relative nor Node built-in), sorted. */
  readonly externals: readonly string[];
}

export type ForbiddenData = Pick<GraphResult, "chains" | "modules" | "externals">;

const FORBIDDEN_PACKAGE = /^(@modelcontextprotocol\/|zod(\/|$))/;

/**
 * Pure check over walked graph data. Returns one message per violation:
 * node: / built-in imports, modules under mcp-server/, maze/node.ts,
 * @modelcontextprotocol/* and zod.
 */
export function findForbidden(data: ForbiddenData): string[] {
  const out: string[] = [];
  for (const c of data.chains) out.push(`node import: ${c}`);
  for (const m of data.modules) {
    if (m.startsWith("mcp-server/")) out.push(`mcp-server module: ${m}`);
    if (m === "maze/node.ts") out.push(`maze/node.ts module: ${m}`);
  }
  for (const c of data.externals) {
    const spec = c.slice(c.lastIndexOf(" -> ") + 4);
    if (FORBIDDEN_PACKAGE.test(spec)) out.push(`forbidden package: ${c}`);
  }
  return out.sort();
}

export function isNodeSpecifier(spec: string): boolean {
  if (spec.startsWith("node:")) return true;
  const first = spec.split("/")[0] ?? "";
  return BUILTINS.has(first);
}

/** Extract every import/export-from/dynamic-import specifier from source. */
export function extractSpecifiers(source: string): string[] {
  const out: string[] = [];
  const patterns = [
    /\bimport\s+(?:type\s+)?[^"'`;]*?\sfrom\s*["']([^"']+)["']/g,
    /\bexport\s+(?:type\s+)?[^"'`;]*?\sfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of patterns) {
    for (const m of source.matchAll(re)) {
      if (m[1] !== undefined) out.push(m[1]);
    }
  }
  return out;
}

function isFile(p: string): boolean {
  return existsSync(p) && statSync(p).isFile();
}

function resolveRelative(fromFile: string, spec: string): string | undefined {
  const base = resolve(dirname(fromFile), spec);
  // TypeScript style: "./x.js" may point at x.ts
  if (base.endsWith(".js") && !isFile(base)) {
    const stem = base.slice(0, -3);
    for (const e of [".ts", ".tsx"]) if (isFile(stem + e)) return stem + e;
  }
  if (isFile(base) && EXTENSIONS.some((e) => base.endsWith(e))) return base;
  for (const e of EXTENSIONS) if (isFile(base + e)) return base + e;
  for (const e of EXTENSIONS) if (isFile(join(base, "index" + e))) return join(base, "index" + e);
  return undefined;
}

function rel(root: string, file: string): string {
  return relative(root, file).split(sep).join("/");
}

/**
 * Breadth-first walk of the static and dynamic import graph from `entry`.
 * Reports a chain for every Node built-in import reached.
 */
export function findNodeImports(entry: string, root: string): GraphResult {
  const start = resolve(root, entry);
  const parent = new Map<string, string | undefined>([[start, undefined]]);
  const chains = new Set<string>();
  const errors: string[] = [];
  const externals = new Set<string>();
  const queue: string[] = [start];

  const chainTo = (file: string): string[] => {
    const parts: string[] = [];
    for (let f: string | undefined = file; f !== undefined; f = parent.get(f)) {
      parts.unshift(rel(root, f));
    }
    return parts;
  };

  while (queue.length > 0) {
    const file = queue.shift() as string;
    const source = readFileSync(file, "utf8");
    for (const spec of extractSpecifiers(source)) {
      if (isNodeSpecifier(spec)) {
        chains.add([...chainTo(file), spec].join(" -> "));
      } else if (!spec.startsWith("./") && !spec.startsWith("../")) {
        externals.add([...chainTo(file), spec].join(" -> "));
      } else {
        if (ASSET_EXTENSIONS.some((e) => spec.endsWith(e))) continue;
        const target = resolveRelative(file, spec);
        if (target === undefined) {
          errors.push(`${rel(root, file)}: cannot resolve "${spec}"`);
        } else if (!parent.has(target)) {
          parent.set(target, file);
          queue.push(target);
        }
      }
    }
  }
  return {
    chains: [...chains].sort(),
    errors: errors.sort(),
    externals: [...externals].sort(),
    modules: [...parent.keys()].map((f) => rel(root, f)).sort(),
  };
}
