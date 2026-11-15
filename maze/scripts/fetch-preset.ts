import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPresetJson, isEmptyResponse, isOverpassResponse } from "../preset";
import type { Bbox } from "../types";
import { resolveEndpoint } from "./env";
import { parseFetchArgs, type FetchArgs } from "./fetch-args";
import { runFetchBuildings } from "./fetch-buildings";

export const USER_AGENT = "kiroween-game-maze-core/1.0.0 (preset fetch)";

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type FetchDeps = {
  fetch: FetchLike;
  /** The only clock read in the repository. */
  now: () => Date;
  mkdir: (dir: string) => void;
  writeFile: (path: string, text: string) => void;
  rename: (from: string, to: string) => void;
  stderr: (line: string) => void;
};

/** Overpass query text with the Bbox filled in as (south,west,north,east). */
export function buildQuery(bbox: Bbox): string {
  const f = (v: number): string => {
    const s = v.toFixed(5);
    return Number(s) === v ? s : v.toFixed(10);
  };
  const b = `${f(bbox.south)},${f(bbox.west)},${f(bbox.north)},${f(bbox.east)}`;
  return `[out:json][timeout:60];\nway["highway"](${b});\n(._;>;);\nout body;`;
}

export function presetOutputPath(shortName: string): string {
  return `maze/presets/${shortName}.json`;
}

const TIMED_OUT = Symbol("timed-out");

export type Fetched = { ok: true; response: unknown } | { ok: false; reason: string };

export async function requestOverpass(args: FetchArgs, query: string, deps: FetchDeps): Promise<Fetched> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(TIMED_OUT);
    }, args.timeoutMs);
  });
  const request = (async (): Promise<Fetched> => {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await deps.fetch(resolveEndpoint(args.endpoint, process.env), {
        method: "POST",
        headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
    } catch (e) {
      if (controller.signal.aborted) throw TIMED_OUT;
      return { ok: false, reason: `network error (${e instanceof Error ? e.message : String(e)})` };
    }
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    try {
      return { ok: true, response: await res.json() };
    } catch {
      if (controller.signal.aborted) throw TIMED_OUT;
      return { ok: false, reason: "invalid response" };
    }
  })();
  request.catch(() => undefined);
  try {
    return await Promise.race([request, timeout]);
  } catch (e) {
    if (e === TIMED_OUT) return { ok: false, reason: `timeout after ${args.timeoutMs} ms` };
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs the whole fetch. Returns the process exit code. Makes one request, never retries,
 * and touches the output file only after a valid non-empty response.
 */
export async function runFetchPreset(argv: readonly string[], deps: FetchDeps): Promise<number> {
  const parsed = parseFetchArgs(argv);
  if (!parsed.ok) {
    deps.stderr(`${parsed.error.argument}: ${parsed.error.reason}`);
    return 1;
  }
  const args = parsed.value;

  if (args.only !== "buildings") {
    const code = await runStreets(args, deps);
    if (code !== 0) return code;
  }
  if (args.only !== "streets") return runFetchBuildings(args, deps, requestOverpass);
  return 0;
}

/** The street query and write step (the original behaviour). */
async function runStreets(args: FetchArgs, deps: FetchDeps): Promise<number> {
  const query = buildQuery(args.bbox);

  const fetched = await requestOverpass(args, query, deps);
  if (!fetched.ok) {
    deps.stderr(fetched.reason);
    return 1;
  }
  if (!isOverpassResponse(fetched.response)) {
    deps.stderr("invalid response");
    return 1;
  }
  if (isEmptyResponse(fetched.response)) {
    deps.stderr("no data was returned");
    return 1;
  }

  const text = buildPresetJson(fetched.response, {
    shortName: args.shortName,
    bbox: args.bbox,
    query,
    fetchTime: deps.now().toISOString(),
  });
  const target = presetOutputPath(args.shortName);
  try {
    deps.mkdir("maze/presets");
    deps.writeFile(`${target}.tmp`, text);
    deps.rename(`${target}.tmp`, target);
  } catch (e) {
    deps.stderr(`could not write ${target} (${e instanceof Error ? e.message : String(e)})`);
    return 1;
  }
  return 0;
}

function isCliEntry(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url);
}

if (isCliEntry()) {
  const code = await runFetchPreset(process.argv.slice(2), {
    fetch: (url, init) => fetch(url, init),
    now: () => new Date(),
    mkdir: (dir) => void mkdirSync(dir, { recursive: true }),
    writeFile: (p, t) => writeFileSync(p, t, "utf8"),
    rename: (a, b) => renameSync(a, b),
    stderr: (line) => void process.stderr.write(`${line}\n`),
  });
  process.exitCode = code;
}
