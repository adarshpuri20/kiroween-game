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
  /** Dev-only ring dump (task 15.10): the sample nearest to this sim tick is dumped instead of running the scan. null = no dump. */
  dumpTick: number | null;
  /** With `dumpTick`: also write PNG crops of the colour and ID frames. */
  dumpPng: boolean;
  /** Dev-only junction-mode ring dump (task 6.1): the one monster is placed on this junction id, as the junction scan does. null = no dump. */
  dumpJunction: number | null;
};

export const SCAN_MODES = ["junction", "in-play", "both"] as const;
export type ScanMode = (typeof SCAN_MODES)[number];

export const DEFAULT_OPTIONS: ScanOptions = {
  tiers: [...TIERS], monsters: [...MONSTERS], stride: 1, limit: 0, gpu: false, out: "scan-output", blobScale: {},
  mode: "both", scenarios: [...SCENARIO_NAMES], dumpTick: null, dumpPng: false, dumpJunction: null,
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
    if (name === "dump-png" && value === undefined) { o.dumpPng = true; continue; }
    if (value === undefined) throw new Error(`--${name} needs a value (--${name}=...)`);
    if (name === "stride") o.stride = posInt(name, value, 1);
    else if (name === "limit") o.limit = posInt(name, value, 0);
    else if (name === "tier") o.tiers = pickList(name, value, TIERS);
    else if (name === "monster") o.monsters = pickList(name, value, MONSTERS);
    else if (name === "dump-tick") o.dumpTick = posInt(name, value, 0);
    else if (name === "dump-junction") o.dumpJunction = posInt(name, value, 0);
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
  if (o.dumpTick !== null && o.dumpJunction !== null) throw new Error("--dump-tick and --dump-junction cannot be combined");
  if (o.dumpTick !== null) {
    if (o.monsters.length !== 1) throw new Error("--dump-tick needs exactly one monster (--monster=wolfy)");
    if (o.mode !== "in-play") throw new Error("--dump-tick needs --mode=in-play");
  } else if (o.dumpJunction !== null) {
    if (o.monsters.length !== 1) throw new Error("--dump-junction needs exactly one monster (--monster=drac)");
    if (o.mode !== "junction") throw new Error("--dump-junction needs --mode=junction");
  } else if (o.dumpPng) throw new Error("--dump-png needs --dump-tick=N or --dump-junction=ID");
  return o;
}

/** True when the options ask for a dump instead of a scan. */
export const isDump = (o: Pick<ScanOptions, "dumpTick" | "dumpJunction">): boolean => o.dumpTick !== null || o.dumpJunction !== null;

/** Output file stem of a junction-mode dump, e.g. `ring-dump-drac-high-junction-j49746189`. */
export function dumpJunctionName(monster: string, tier: string, junction: number): string {
  return `ring-dump-${monster}-${tier}-junction-j${junction}`;
}

/** The scenario a dump reads: `play` when selected, else the first selected one. */
export function dumpScenario(o: Pick<ScanOptions, "scenarios">): ScenarioName {
  return o.scenarios.includes("play") ? "play" : o.scenarios[0]!;
}

/** Output file stem of a dump, e.g. `ring-dump-wolfy-high-play-t3060` (the tick actually dumped). */
export function dumpName(monster: string, tier: string, scenario: string, tick: number): string {
  return `ring-dump-${monster}-${tier}-${scenario}-t${tick}`;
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
