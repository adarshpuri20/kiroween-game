// Command-line options of the junction scan (task 13.3). Pure.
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
};

export const DEFAULT_OPTIONS: ScanOptions = { tiers: [...TIERS], monsters: [...MONSTERS], stride: 1, limit: 0, gpu: false, out: "scan-output", blobScale: {} };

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
  return ["fc5-scan", ...tags].join("-") + ".json";
}
