// Junction-scan FC5 gate: `npm run scan:fc5` (characters-feel-world task 13.3, design.md F5.3, Requirement 36).
//
// For each tier (High, Medium, Low) it loads the Gaslamp round in headless Chrome at 1080x1729, DPR 1, places each
// monster in turn on every junction of the maze (the den excepted), runs the game's own frame check
// (`__frameCheck.run({ actorsOut: true, junctions })`, which uses the own-disc mask of 13.1 and the real placement of
// 13.2) and keeps that monster's FC5. Woody and the other monsters stand on the junctions farthest away.
// Prints the minimum per tier and monster, writes scan-output/fc5-scan*.json, exits 1 when a minimum is below 3.0
// (Wolfy 3.1), 0 on pass. Without Chrome it prints "skipped: Chrome not found" and exits 0.
//
// Serves the game through a project-local Vite dev server on a free port (not 5173): the frame-check hook exists
// only in the dev build. It starts the server and Chrome itself and stops both on exit, also after a failure.
// Preconditions: none beyond `npm ci`. Options: --tier=high,medium --monster=wolfy --stride=N --limit=N --gpu
// --out=DIR --blob-scale-<tier>=X (runtime override, e.g. --blob-scale-medium=1.3). Chrome: CHROME_PATH or common paths.
// Ring dump (task 15.10, dev only): --dump-tick=N [--dump-png] with --mode=in-play and one --monster writes
// scan-output/ring-dump-*.json instead of scanning (see dump.ts). Junction mode (task 6.1): --mode=junction --monster=drac
// --dump-junction=ID [--dump-png] dumps the junction placement of the scan, portal glows and pads listed in `lights`.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDump, parseArgs, reportName, runsInPlay, runsJunction, scanParts, selectJunctions, type ScanOptions } from "./args";
import { findChrome, launchChrome } from "./chrome";
import { connectCdp, sleep, type Cdp } from "./cdp";
import { batchExpr, CLICK_PLAY_EXPR, READY_EXPR, scenarioInitExpr, scenarioRunExpr, setupExpr } from "./page-script";
import {
  buildInPlay, buildReport, exitCodeFor, formatInPlayTable, formatTable, MONSTERS, type InPlaySample, type ReportMeta, type Sample, type Tier,
} from "./report";
import { dumpJunctionTier, dumpTier } from "./dump";
import { freePort, startGameServer } from "./server";

const VIEWPORT = { width: 1080, height: 1729, dpr: 1 };
const BATCH = 3; // junctions per page call, so progress shows and no call runs for minutes
const IN_PLAY_BATCH = 10; // in-play samples per progress line (each sample is its own page call)

async function waitFor(cdp: Cdp, expr: string, what: string, ms: number): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if (await cdp.evaluate<boolean>(expr)) return; } catch { /* page still loading */ }
    await sleep(500);
  }
  throw new Error(`timed out waiting for ${what}`);
}

type Row = { monster: number; junction: number; ratio: number; actorMean: number; ringMean: number; ringP95: number; inconclusive: boolean; phase: string; label: string; tick: number };

type InPlayRow = {
  scenario: string; monster: number; ratio: number; actorMean: number; ringMean: number; ringP95: number; inconclusive: boolean;
  phase: string; label: string; tick: number; counted: boolean;
  topClasses: InPlaySample["topClasses"]; otherActorsInRing: string[]; byEffect: InPlaySample["byEffect"]; ratioWithout: InPlaySample["ratioWithout"];
};

/** The in-play part (task 14.3): each scenario is built in the page, then sampled in small batches. Counted by the real phase. */
async function scanInPlay(cdp: Cdp, tier: Tier, o: ScanOptions, out: InPlaySample[]): Promise<void> {
  const keep = new Set(o.monsters.map((m) => MONSTERS.indexOf(m) + 1));
  for (const name of o.scenarios) {
    const count = await cdp.evaluate<number>(scenarioInitExpr(name));
    const limit = o.limit > 0 ? Math.min(o.limit, count) : count;
    const stride = o.stride;
    const picks = Array.from({ length: limit }, (_, i) => i).filter((i) => i % stride === 0);
    for (let i = 0; i < picks.length; i += IN_PLAY_BATCH) {
      for (const idx of picks.slice(i, i + IN_PLAY_BATCH)) {
        const rows = await cdp.evaluate<InPlayRow[]>(scenarioRunExpr(name, idx, idx + 1));
        for (const r of rows) {
          if (!keep.has(r.monster)) continue;
          out.push({ tier, monster: MONSTERS[r.monster - 1]!, scenario: r.scenario, phase: r.phase, label: r.label, tick: r.tick, counted: r.counted,
            ratio: r.ratio, actorMean: r.actorMean, ringMean: r.ringMean, ringP95: r.ringP95, inconclusive: r.inconclusive,
            topClasses: r.topClasses, otherActorsInRing: r.otherActorsInRing, byEffect: r.byEffect, ratioWithout: r.ratioWithout });
        }
      }
      console.log(`  ${tier} ${name}: ${Math.min(i + IN_PLAY_BATCH, picks.length)}/${picks.length} samples`);
    }
  }
}

/** Loads the page from scratch and runs the setup, so each part starts from the same clean state as a standalone run. */
async function freshSetup(cdp: Cdp, base: string, tier: Tier, o: ScanOptions): Promise<{ junctions: number[] }> {
  await cdp.send("Page.navigate", { url: `${base}/?quality=${tier}` });
  await waitFor(cdp, CLICK_PLAY_EXPR, "the Play button", 120000);
  await waitFor(cdp, READY_EXPR, "the first 3D frame", 180000);
  await sleep(1500);
  return cdp.evaluate<{ junctions: number[] }>(setupExpr(tier, o.blobScale[tier] ?? null));
}

async function scanTier(cdp: Cdp, base: string, tier: Tier, o: ScanOptions, samples: Sample[], inPlay: InPlaySample[]): Promise<number> {
  let count = 0;
  for (const part of scanParts(o)) {
    const setup = await freshSetup(cdp, base, tier, o); // a reload before every part (task 14.5 ordering fix)
    count = setup.junctions.length;
    if (part === "in-play") await scanInPlay(cdp, tier, o, inPlay);
    else await scanJunctions(cdp, tier, o, setup.junctions, samples);
  }
  return count;
}

async function scanJunctions(cdp: Cdp, tier: Tier, o: ScanOptions, junctions: number[], samples: Sample[]): Promise<void> {
  const ids = selectJunctions(junctions, o.stride, o.limit);
  const monsters = o.monsters.map((m) => MONSTERS.indexOf(m) + 1);
  for (let i = 0; i < ids.length; i += BATCH) {
    const rows = await cdp.evaluate<Row[]>(batchExpr(monsters, ids.slice(i, i + BATCH)));
    for (const r of rows) samples.push({ tier, monster: MONSTERS[r.monster - 1]!, junction: r.junction, ratio: r.ratio, actorMean: r.actorMean, ringMean: r.ringMean, ringP95: r.ringP95, inconclusive: r.inconclusive,
      // A junction placement is a constructed frame (all monsters out, the Req 3.1 situation), so it always counts;
      // the phase of the page is recorded for the report. The in-play mode (task 14.3) counts by the real phase.
      phase: r.phase, label: r.label, tick: r.tick, counted: true });
    console.log(`  ${tier}: ${Math.min(i + BATCH, ids.length)}/${ids.length} junctions`);
  }
}

async function main(): Promise<number> {
  const o = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const meta = (junctions: number): ReportMeta => ({
    viewport: VIEWPORT, overrides: Object.fromEntries(Object.entries(o.blobScale).map(([t, v]) => [`blobScale.${t}`, v])),
    junctions, stride: o.stride, seconds: Math.round((Date.now() - started) / 1000),
  });
  const chromePath = findChrome(process.env, process.platform);
  if (chromePath === null) {
    console.log("skipped: Chrome not found (set CHROME_PATH to a Chrome or Chromium executable)");
    return 0;
  }
  const cleanups: (() => void)[] = [];
  const cleanup = () => { while (cleanups.length > 0) cleanups.pop()!(); };
  process.once("SIGINT", () => { cleanup(); process.exit(130); });
  const samples: Sample[] = [];
  const inPlay: InPlaySample[] = [];
  let junctionCount = 0;
  try {
    const server = await startGameServer();
    cleanups.push(server.stop);
    const port = await freePort();
    const chrome = launchChrome(chromePath, port, VIEWPORT.width, VIEWPORT.height, o.gpu);
    cleanups.push(chrome.stop);
    const cdp = await connectCdp(port);
    cleanups.push(cdp.close);
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: VIEWPORT.dpr, mobile: false });
    console.log(`scan:fc5  ${server.url}  Chrome ${chromePath}  ${o.gpu ? "GPU" : "software rendering"}`);
    for (const tier of o.tiers) {
      console.log(`${tier}:`);
      if (isDump(o)) { // dev-only ring dump (task 15.10, junction mode 6.1): no scan, no report
        await freshSetup(cdp, server.url, tier, o);
        for (const f of await (o.dumpJunction !== null ? dumpJunctionTier(cdp, tier, o) : dumpTier(cdp, tier, o))) console.log(`  wrote ${f}`);
        continue;
      }
      junctionCount = await scanTier(cdp, server.url, tier, o, samples, inPlay);
    }
  } finally {
    cleanup();
  }
  if (isDump(o)) return 0;
  const inPlayReport = runsInPlay(o) ? buildInPlay(inPlay, o.tiers, o.monsters) : undefined;
  const report = buildReport(meta(junctionCount), samples, o.tiers, o.monsters, inPlayReport, runsJunction(o));
  mkdirSync(o.out, { recursive: true });
  const file = join(o.out, reportName(o));
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
  if (runsJunction(o)) console.log("\nJunction scan:\n" + formatTable(report.minima));
  if (inPlayReport) {
    console.log(`\nIn-play scan (scenarios ${o.scenarios.join(", ")}; Woody idle, fixed seed, counted by real phase):\n` + formatInPlayTable(inPlayReport.minima));
    console.log(`excluded samples: ${inPlayReport.excluded.length}` + inPlayReport.excluded.slice(0, 12).map((s) => `\n  ${s.tier} ${s.monster} ${s.ratio.toFixed(2)} ${s.label} @${s.tick} (${s.scenario})`).join(""));
  }
  console.log(`\n${report.status.toUpperCase()}${report.failures.length ? ": " + report.failures.join(", ") : ""}  (${report.seconds} s, report ${file})`);
  return exitCodeFor(report.status === "pass");
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => { console.error("scan:fc5 failed:", e instanceof Error ? e.message : e); process.exit(1); },
);
