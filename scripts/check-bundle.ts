import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export const FORBIDDEN_IN_ENTRY = "WebGLRenderer";

export type BundleFile = { name: string; bytes: Uint8Array; entry: boolean };
export type BundleReport = {
  ok: boolean;
  totalGzipBytes: number;
  files: { name: string; gzipBytes: number; entry: boolean }[];
  problems: string[];
};

/** Pure report: gzip sizes per chunk, and a problem only when the entry chunk has WebGLRenderer text. */
export function checkBundle(files: readonly BundleFile[]): BundleReport {
  const problems: string[] = [];
  const sizes = files.map((f) => ({
    name: f.name,
    entry: f.entry,
    gzipBytes: gzipSync(f.bytes).length,
  }));
  const totalGzipBytes = sizes.reduce((sum, f) => sum + f.gzipBytes, 0);
  for (const f of files) {
    if (f.entry && Buffer.from(f.bytes).includes(FORBIDDEN_IN_ENTRY)) {
      problems.push(`entry chunk ${f.name} contains ${FORBIDDEN_IN_ENTRY}`);
    }
  }
  return { ok: problems.length === 0, totalGzipBytes, files: sizes, problems };
}

/** Entry chunk file names: module scripts referenced by index.html. */
export function entryNames(indexHtml: string): Set<string> {
  const names = new Set<string>();
  for (const m of indexHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
    const src = m[1];
    if (src !== undefined) names.add(src.split("/").pop() ?? src);
  }
  return names;
}

export function readDist(distDir: string): BundleFile[] {
  const assets = join(distDir, "assets");
  const entries = entryNames(readFileSync(join(distDir, "index.html"), "utf8"));
  return readdirSync(assets)
    .filter((n) => n.endsWith(".js"))
    .sort()
    .map((name) => ({ name, bytes: readFileSync(join(assets, name)), entry: entries.has(name) }));
}

/** Process exit code for a report: 1 only when the report is not ok. Sizes never matter. */
export function exitCodeFor(report: BundleReport): number {
  return report.ok ? 0 : 1;
}

function main(): number {
  const distDir = resolve(process.argv[2] ?? "dist");
  let files: BundleFile[];
  try {
    files = readDist(distDir);
  } catch {
    process.stderr.write(`Cannot read ${distDir}. Run npm run build first.\n`);
    return 1;
  }
  const report = checkBundle(files);
  for (const f of report.files) {
    process.stdout.write(`${f.entry ? "entry " : "chunk "} ${f.name}: ${(f.gzipBytes / 1024).toFixed(1)} KB gzip\n`);
  }
  process.stdout.write(`total: ${(report.totalGzipBytes / 1024).toFixed(1)} KB gzip (${report.files.length} chunks)\n`);
  for (const p of report.problems) process.stderr.write(`${p}\n`);
  return exitCodeFor(report);
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  process.exit(main());
}
