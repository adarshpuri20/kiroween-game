import { checkBbox, isValidShortName } from "../preset";
import { makeProjection } from "../projection";
import type { Bbox } from "../types";

export const DEFAULT_SHORT_NAME = "gaslamp";
export const DEFAULT_BBOX: Bbox = Object.freeze({
  south: 32.709,
  west: -117.1637,
  north: 32.7144,
  east: -117.1573,
});
export const DEFAULT_TIMEOUT_MS = 60000;
export const MAX_SIDE_M = 1500;

export const ONLY_MODES = ["streets", "buildings", "both"] as const;
export type OnlyMode = (typeof ONLY_MODES)[number];

export type FetchArgs = {
  shortName: string;
  /** Which queries run: streets, buildings, or both (default). */
  only: OnlyMode;
  bbox: Bbox;
  /** Undefined means the caller uses its default endpoint. */
  endpoint: string | undefined;
  timeoutMs: number;
};

export type ArgError = { argument: string; reason: string };

export type ParseFetchArgsResult = { ok: true; value: FetchArgs } | { ok: false; error: ArgError };

function fail(argument: string, reason: string): { ok: false; error: ArgError } {
  return { ok: false, error: { argument, reason } };
}

function parseBboxText(text: string): { ok: true; value: Bbox } | { ok: false; error: ArgError } {
  const parts = text.split(",").map((p) => p.trim());
  if (parts.length !== 4) {
    return fail("--bbox", `expected 4 comma-separated numbers (south,west,north,east), got ${parts.length}`);
  }
  const nums: number[] = [];
  for (const p of parts) {
    const n = p === "" ? Number.NaN : Number(p);
    if (!Number.isFinite(n)) return fail("--bbox", `"${p}" is not a finite number`);
    nums.push(n);
  }
  const [south, west, north, east] = nums as [number, number, number, number];
  return { ok: true, value: { south, west, north, east } };
}

/**
 * Pure. Parses `--name`, `--bbox`, `--endpoint`, `--timeout-ms`, `--only` (argv excludes node and script).
 * Checks in order: Short_Name, Bbox shape, checkBbox, side length, endpoint, timeout, only.
 */
export function parseFetchArgs(argv: readonly string[]): ParseFetchArgsResult {
  const known = ["--name", "--bbox", "--endpoint", "--timeout-ms", "--only"];
  const values = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i] as string;
    if (!known.includes(flag)) return fail(flag, "unknown argument");
    const value = argv[i + 1];
    if (value === undefined) return fail(flag, "missing value");
    if (values.has(flag)) return fail(flag, "given more than once");
    values.set(flag, value);
  }

  const shortName = values.get("--name") ?? DEFAULT_SHORT_NAME;
  if (!isValidShortName(shortName)) {
    return fail("--name", "must be 1 to 32 characters from a-z, 0-9 and hyphen");
  }

  let bbox: Bbox = { ...DEFAULT_BBOX };
  const bboxText = values.get("--bbox");
  if (bboxText !== undefined) {
    const parsed = parseBboxText(bboxText);
    if (!parsed.ok) return parsed;
    const checked = checkBbox(parsed.value);
    if (!checked.ok) return fail("--bbox", checked.error.detail);
    bbox = checked.value;
  }

  const proj = makeProjection(bbox);
  const sw = proj.project(bbox.south, bbox.west);
  const ne = proj.project(bbox.north, bbox.east);
  const height = ne.y - sw.y;
  const width = ne.x - sw.x;
  if (height > MAX_SIDE_M || width > MAX_SIDE_M) {
    return fail(
      "--bbox",
      `each side must be at most ${MAX_SIDE_M} m (height ${height.toFixed(1)} m, width ${width.toFixed(1)} m)`,
    );
  }

  const endpoint = values.get("--endpoint");
  if (endpoint !== undefined) {
    let url: URL | undefined;
    try {
      url = new URL(endpoint);
    } catch {
      url = undefined;
    }
    if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
      return fail("--endpoint", "must be an http or https URL");
    }
  }

  let timeoutMs = DEFAULT_TIMEOUT_MS;
  const timeoutText = values.get("--timeout-ms");
  if (timeoutText !== undefined) {
    if (!/^[0-9]+$/.test(timeoutText) || Number(timeoutText) < 1) {
      return fail("--timeout-ms", "must be a positive whole number of milliseconds");
    }
    timeoutMs = Number(timeoutText);
  }

  let only: OnlyMode = "both";
  const onlyText = values.get("--only");
  if (onlyText !== undefined) {
    const match = ONLY_MODES.find((m) => m === onlyText);
    if (!match) return fail("--only", "must be streets, buildings or both");
    only = match;
  }

  return { ok: true, value: { shortName, only, bbox, endpoint, timeoutMs } };
}
