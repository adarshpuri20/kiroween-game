// Command-line options of the junction scan (task 13.3). Pure.
import { SCENARIO_NAMES, type ScenarioName } from "../../game/render3d/frame-check/scenario-schedule";
import { MONSTERS, TIERS, type Monster, type Tier } from "./report";

export type ScanOptions = {
  tiers: Tier[];
  monsters: Monster[];
  /** Every `stride`-th junction (1 = all, the gate default). */
  stride: number;
  /** Only the first `limit` junctions after the stride (0 = all). */
  limit: number;
  gpu: boolean;
  out: string;
  /** Runtime blob-scale overrides per tier, e.g. `--blob-scale-medium=1.3`. Never changes the shipped default. */
  blobScale: Partial<Record<Tier, number>>;
  /** Which parts run: the junction placements, the in-play scenarios, or both (default, Requirement 37.10). */
  mode: ScanMode;
  /** In-play scenarios to run (default both). */
  scenarios: ScenarioName[];
};

export const SCAN_MODES = ["junction", "in-play", "both"] as const;
export type ScanMode = (typeof SCAN_MODES)[number];

export const DEFAULT_OPTIONS: ScanOptions = {
  tiers: [...TIERS], monsters: [...MONSTERS], stride: 1, limit: 0, gpu: false, out: "scan-output", blobScale: {},
  mode: "both", scenarios: [...SCENARIO_NAMES],
};

export const runsJunction = (o: Pick<ScanOptions, "mode">): boolean => o.mode !== "in-play";
export const runsInPlay = (o: Pick<ScanOptions, "mode">): boolean => o.mode !== "junction";

export type ScanPart = "junction" | "in-play";
/**
 * The parts to run for a tier, in order. The scan loads the page afresh before EACH part, so the junction part never
 * inherits the round, motion, effects, tension, travel or portal state that the in-play part changes (task 14.5 fix).
 */
export const scanParts = (o: Pick<ScanOptions, "mode">): ScanPart[] => [
  ...(runsJunction(o) ? (["junction"] as const) : []),
  ...(runsInPlay(o) ? (["in-play"] as const) : []),
];

const posInt = (name: string, v: string, min: number): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${name} needs an integer >= ${min}, got "${v}"`);
  return n;
};

function pickList<T extends string>(name: string, v: string, allowed: readonly T[]): T[] {
  const items = v.split(",").map((s) => s.trim().toLowerCase()).filter((s) => s !== "");
  const bad = items.filter((s) => !(allowed as readonly string[]).includes(s));
  if (items.length === 0 || bad.length > 0) throw new Error(`--${name} takes a list from ${allowed.join(", ")}; got "${v}"`);
  return items as T[];
}

/** Parses `--name=value` and `--gpu`. Throws on anything unknown, so a typo cannot silently run the full gate. */
export function parseArgs(argv: readonly string[]): ScanOptions {
  const o: ScanOptions = { ...DEFAULT_OPTIONS, blobScale: {} };
  // `--mode=a,b` would silently take the last value; a mode is one word.
  const modeArg = argv.find((a) => a.startsWith("--mode="));
  if (modeArg?.includes(",")) throw new Error(`--mode takes one of ${SCAN_MODES.join(", ")}; got "${modeArg.slice(7)}"`);
  for (const arg of argv) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!m) throw new Error(`unknown argument "${arg}"`);
    const name = m[1]!;
    const value = m[2];
    if (name === "gpu" && value === undefined) { o.gpu = true; continue; }
    if (value === undefined) throw new Error(`--${name} needs a value (--${name}=...)`);
    if (name === "stride") o.stride = posInt(name, value, 1);
    else if (name === "limit") o.limit = posInt(name, value, 0);
    else if (name === "tier") o.tiers = pickList(name, value, TIERS);
    else if (name === "monster") o.monsters = pickList(name, value, MONSTERS);
    else if (name === "out") o.out = value;
    else if (name === "mode") o.mode = pickList(name, value, SCAN_MODES).slice(-1)[0]!;
    else if (name === "scenario") o.scenarios = [...new Set(pickList(name, value, SCENARIO_NAMES))];
    else if (name.startsWith("blob-scale-")) {
      const tier = name.slice("blob-scale-".length);
      const scale = Number(value);
      if (!(TIERS as readonly string[]).includes(tier) || !Number.isFinite(scale) || scale <= 0) throw new Error(`bad option "${arg}"`);
      o.blobScale[tier as Tier] = scale;
    } else throw new Error(`unknown option --${name}`);
  }
  return o;
}

/** The junction ids to place, from the sorted list: every `stride`-th, at most `limit`. */
export function selectJunctions(sorted: readonly number[], stride: number, limit: number): number[] {
  const every = sorted.filter((_, i) => i % stride === 0);
  return limit > 0 ? every.slice(0, limit) : every;
}

/** File name tag for the overrides, so two runs (13.4: 1.3 and 0.78) keep separate reports. */
export function reportName(o: ScanOptions): string {
  const tags = TIERS.filter((t) => o.blobScale[t] !== undefined).map((t) => `blob-${t}-${o.blobScale[t]}`);
  const mode = o.mode === "both" ? [] : [o.mode];
  return ["fc5-scan", ...mode, ...tags].join("-") + ".json";
}
