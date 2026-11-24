// Dev-only ring dump of the scan (task 15.10, part A): `npm run scan:fc5 -- --gpu --mode=in-play --tier=high --monster=wolfy --dump-tick=3060`.
// Instead of the scan it writes scan-output/ring-dump-<monster>-<tier>-<scenario>-t<tick>.json (and, with --dump-png, a colour
// crop and an ID crop of the ring) for the sample nearest to the tick. It changes no FC5 rule and writes no scan report.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Cdp } from "./cdp";
import { dumpJunctionName, dumpName, dumpScenario, type ScanOptions } from "./args";
import { dumpExpr, dumpJunctionExpr, scenarioInitExpr } from "./page-script";
import { MONSTERS, type Tier } from "./report";

type PageDump = { json: unknown; colourPng?: string; idPng?: string; tick: number };

/** Decodes `data:image/png;base64,...`. */
export function decodeDataUrl(url: string): Buffer {
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}

/** Dumps one tier. The page must be freshly set up (see scan.ts `freshSetup`). Returns the files written. */
export async function dumpTier(cdp: Cdp, tier: Tier, o: ScanOptions): Promise<string[]> {
  const scenario = dumpScenario(o);
  const monster = MONSTERS.indexOf(o.monsters[0]!) + 1;
  await cdp.evaluate<number>(scenarioInitExpr(scenario));
  const r = await cdp.evaluate<PageDump>(dumpExpr(scenario, o.dumpTick!, monster, tier, o.dumpPng));
  return writeDump(o.out, dumpName(o.monsters[0]!, tier, scenario, r.tick), r);
}

/** Junction-mode dump (task 6.1). The page must be freshly set up (`__scan` installed by `setupExpr`). Returns the files written. */
export async function dumpJunctionTier(cdp: Cdp, tier: Tier, o: ScanOptions): Promise<string[]> {
  const monster = MONSTERS.indexOf(o.monsters[0]!) + 1;
  const r = await cdp.evaluate<PageDump>(dumpJunctionExpr(o.dumpJunction!, monster, tier, o.dumpPng));
  return writeDump(o.out, dumpJunctionName(o.monsters[0]!, tier, o.dumpJunction!), r);
}

function writeDump(out: string, name: string, r: PageDump): string[] {
  mkdirSync(out, { recursive: true });
  const stem = join(out, name);
  const files = [`${stem}.json`];
  writeFileSync(files[0]!, JSON.stringify(r.json) + "\n");
  if (r.colourPng) { files.push(`${stem}.colour.png`); writeFileSync(files.at(-1)!, decodeDataUrl(r.colourPng)); }
  if (r.idPng) { files.push(`${stem}.ids.png`); writeFileSync(files.at(-1)!, decodeDataUrl(r.idPng)); }
  return files;
}
