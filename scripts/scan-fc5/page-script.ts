// Code that runs inside the game page (task 13.3). Kept as strings: the page is the Vite dev server, which serves
// the game modules by path, so the scan imports the same module instances the game uses.

/** True once a round is drawing in 3D and the frame-check hook is installed. */
export const READY_EXPR = `(async () => {
  if (!window.__frameCheck) return false;
  const T = await import("/render3d/frame-check/target.ts");
  const t = T.getFrameCheckTarget();
  return !!(t && t.lastDraw());
})()`;

export const CLICK_PLAY_EXPR = `(() => { const b = document.getElementById("play"); if (!b) return false; b.click(); return true; })()`;

/**
 * Installs `window.__scan` and returns { junctions } (ids in ascending order, the den left out).
 * `__scan.run(monster, junction)` places monster 1..4 (Wolfy, Drac, Mummie, Franky) on the junction and runs the real
 * frame check with `actorsOut`. Woody and the other three monsters stand on the junctions farthest from it and from
 * each other (deterministic farthest-point picks, ties to the lower id), so they sit outside the 12 px ring.
 * `blobScale` is a runtime override of BLOB_ACTOR_SCALE_BY_TIER for the tier; the shipped value is not changed.
 */
export function setupExpr(tier: string, blobScale: number | null): string {
  return `(async () => {
  const T = await import("/render3d/frame-check/target.ts");
  const t = T.getFrameCheckTarget();
  const maze = t.handle.index.maze;
  if (${blobScale === null ? "false" : "true"}) {
    const B = await import("/render3d/contact-blobs.ts");
    B.BLOB_ACTOR_SCALE_BY_TIER[${JSON.stringify(tier)}] = ${blobScale ?? 0};
    B.setBlobTier(t.handle.blobs, ${JSON.stringify(tier)});
  }
  const usable = maze.junctions.filter((j) => j.id !== maze.den).sort((a, b) => a.id - b.id);
  const byId = new Map(usable.map((j) => [j.id, j]));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const others = (id) => {
    const picks = [byId.get(id)];
    const out = [];
    while (out.length < 4) {
      let best = null, bestD = -1;
      for (const j of usable) {
        if (picks.includes(j)) continue;
        const d = Math.min(...picks.map((p) => dist(j, p)));
        if (d > bestD) { best = j; bestD = d; }
      }
      picks.push(best); out.push(best.id);
    }
    return out;
  };
  window.__scan = {
    placement(monster, id) {
      if (!byId.has(id)) throw new Error("junction " + id + " is not a usable junction of this maze");
      const far = others(id);
      const junctions = [far[0], 0, 0, 0, 0];
      junctions[monster] = id;
      let k = 1;
      for (let m = 1; m <= 4; m++) if (m !== monster) junctions[m] = far[k++];
      return junctions;
    },
    run(monster, id) {
      const junctions = window.__scan.placement(monster, id);
      const r = window.__frameCheck.run({ actorsOut: true, junctions });
      const a = r.fc5.actors[monster];
      return { ratio: a.ratio, actorMean: a.actorMean, ringMean: a.ringMean, ringP95: a.ringP95, inconclusive: !!a.inconclusive, pixels: a.pixels, phase: r.phase.phase, label: r.phase.label, tick: r.phase.tick };
    },
  };
  return { junctions: usable.map((j) => j.id) };
})()`;
}

/**
 * Dumps the ring of `monster` (1..4) at the sample of the built scenario `name` whose tick is nearest to `tick`
 * (task 15.10). Returns { json, colourPng?, idPng?, tick }. The scenario must have been built with `scenarioInitExpr`.
 */
export function dumpExpr(name: string, tick: number, monster: number, tier: string, png: boolean): string {
  return `(async () => {
  const D = await import("/render3d/frame-check/ring-dump-live.ts");
  const sc = window.__scenarios[${JSON.stringify(name)}];
  const i = D.nearestSample(sc.ticks, ${tick});
  if (i < 0) throw new Error("the scenario has no samples");
  return D.dumpSample(sc, i, ${monster}, ${JSON.stringify(tier)}, ${JSON.stringify(name)}, ${png ? "true" : "false"});
})()`;
}

/** Junction-mode dump (task 6.1): places `monster` on junction `id` exactly as the scan does (needs `setupExpr` first). */
export function dumpJunctionExpr(id: number, monster: number, tier: string, png: boolean): string {
  return `(async () => {
  const D = await import("/render3d/frame-check/ring-dump-live.ts");
  const junctions = window.__scan.placement(${monster}, ${id});
  return D.dumpJunction(junctions, ${monster}, ${JSON.stringify(tier)}, ${id}, ${png ? "true" : "false"});
})()`;
}

/** Runs a batch in the page: one row per (monster, junction) pair, junction order by id. */
export function batchExpr(monsters: readonly number[], ids: readonly number[]): string {
  return `(() => {
  const rows = [];
  for (const id of ${JSON.stringify(ids)}) for (const m of ${JSON.stringify(monsters)}) rows.push({ monster: m, junction: id, ...window.__scan.run(m, id) });
  return rows;
})()`;
}

/**
 * Builds the in-play scenario `name` in the page (task 14.3) and returns its sample count. The `play` scenario records the
 * idle-Woody round with the real sim here (no drawing), so this call can take a few seconds.
 */
export function scenarioInitExpr(name: string): string {
  return `(async () => {
  const S = await import("/render3d/frame-check/scenario.ts");
  window.__scenarios = window.__scenarios || {};
  window.__scenarios[${JSON.stringify(name)}] = S.createScenario(${JSON.stringify(name)});
  return window.__scenarios[${JSON.stringify(name)}].count;
})()`;
}

/** Runs samples [from, to) of a built scenario and returns one row per monster per sample, in sample order. */
export function scenarioRunExpr(name: string, from: number, to: number): string {
  return `(() => {
  const sc = window.__scenarios[${JSON.stringify(name)}];
  const rows = [];
  for (let i = ${from}; i < Math.min(${to}, sc.count); i++) for (const r of sc.run(i)) rows.push(r);
  return rows;
})()`;
}
