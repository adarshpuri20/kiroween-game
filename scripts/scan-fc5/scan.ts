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
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, reportName, selectJunctions, type ScanOptions } from "./args";
import { findChrome, launchChrome } from "./chrome";
import { connectCdp, sleep, type Cdp } from "./cdp";
import { batchExpr, CLICK_PLAY_EXPR, READY_EXPR, setupExpr } from "./page-script";
import { buildReport, exitCodeFor, formatTable, MONSTERS, type ReportMeta, type Sample, type Tier } from "./report";
import { freePort, startGameServer } from "./server";

const VIEWPORT = { width: 1080, height: 1729, dpr: 1 };
const BATCH = 3; // junctions per page call, so progress shows and no call runs for minutes

async function waitFor(cdp: Cdp, expr: string, what: string, ms: number): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if (await cdp.evaluate<boolean>(expr)) return; } catch { /* page still loading */ }
    await sleep(500);
  }
  throw new Error(`timed out waiting for ${what}`);
}

type Row = { monster: number; junction: number; ratio: number; actorMean: number; ringMean: number; ringP95: number; inconclusive: boolean };

async function scanTier(cdp: Cdp, base: string, tier: Tier, o: ScanOptions, samples: Sample[]): Promise<number> {
  await cdp.send("Page.navigate", { url: `${base}/?quality=${tier}` });
  await waitFor(cdp, CLICK_PLAY_EXPR, "the Play button", 120000);
  await waitFor(cdp, READY_EXPR, "the first 3D frame", 180000);
  await sleep(1500);
  const setup = await cdp.evaluate<{ junctions: number[] }>(setupExpr(tier, o.blobScale[tier] ?? null));
  const ids = selectJunctions(setup.junctions, o.stride, o.limit);
  const monsters = o.monsters.map((m) => MONSTERS.indexOf(m) + 1);
  for (let i = 0; i < ids.length; i += BATCH) {
    const rows = await cdp.evaluate<Row[]>(batchExpr(monsters, ids.slice(i, i + BATCH)));
    for (const r of rows) samples.push({ tier, monster: MONSTERS[r.monster - 1]!, junction: r.junction, ratio: r.ratio, actorMean: r.actorMean, ringMean: r.ringMean, ringP95: r.ringP95, inconclusive: r.inconclusive });
    console.log(`  ${tier}: ${Math.min(i + BATCH, ids.length)}/${ids.length} junctions`);
  }
  return setup.junctions.length;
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
      junctionCount = await scanTier(cdp, server.url, tier, o, samples);
    }
  } finally {
    cleanup();
  }
  const report = buildReport(meta(junctionCount), samples, o.tiers, o.monsters);
  mkdirSync(o.out, { recursive: true });
  const file = join(o.out, reportName(o));
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
  console.log("\n" + formatTable(report.minima));
  console.log(`\n${report.status.toUpperCase()}${report.failures.length ? ": " + report.failures.join(", ") : ""}  (${report.seconds} s, report ${file})`);
  return exitCodeFor(report.status === "pass");
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => { console.error("scan:fc5 failed:", e instanceof Error ? e.message : e); process.exit(1); },
);
